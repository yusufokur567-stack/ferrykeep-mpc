import { LocalizedError, localizePopup, message } from "./i18n.mjs";
import { conversationMarkdown, download } from "./export.mjs";
import { initMemory } from "./memory-panel.mjs";
import { initProjects } from "./project-panel.mjs";
import { readConversation } from "./capture.mjs";
import { createHandoff, formatHandoff } from "./handoff.mjs";

import { providerForOrigin, providers } from "./providers.mjs";

localizePopup(document);

const status = document.getElementById("status");
const transfer = document.getElementById("transfer");
const draft = document.getElementById("draft");
const continueButton = document.getElementById("continue");
const destination = document.getElementById("destination");
let navigating = false;
let projectPending = false;

const unsupportedTab = message("unsupported_tab");

async function loadProjects(tab, provider, fullChat, transcript) {
  const selectMemory = initMemory({
    handoff: fullChat,
    appendContext(item) {
      const excerpt = item.text.slice(0, 12000);
      if (draft.value.length + excerpt.length + item.title.length > 98000) {
        throw new LocalizedError("draft_too_long");
      }
      draft.value += `\n\n${message("archive_context", item.title)}\n${excerpt}`;
    },
  });
  await initProjects({
    sourceTab: tab,
    provider,
    messages: fullChat?.messages ?? [],
    onChange(change) {
      if ("text" in change) {
        draft.value = change.text ?? (fullChat ? transcript : "");
        selectMemory(change.project).catch(() => {
          status.textContent = message("memory_open_error");
        });
      }
      if ("pending" in change) {
        projectPending = change.pending;
        continueButton.disabled = navigating || projectPending;
      }
    },
  });
}

async function loadConversation() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const source = tab?.url && providerForOrigin(new URL(tab.url).origin);
    if (tab?.id == null || !source) {
      status.textContent = unsupportedTab;
      await loadProjects();
      return;
    }

    const [capture] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: readConversation,
      args: [providers[source]],
    });
    if (!capture?.result) {
      status.textContent = unsupportedTab;
      await loadProjects();
      return;
    }
    const handoff = createHandoff(capture.result.title, capture.result.messages, source);
    if (!handoff.messages.length) {
      status.textContent = message("no_messages");
      await loadProjects();
      return;
    }

    for (const [id, provider] of Object.entries(providers)) {
      if (id === source) continue;
      const option = document.createElement("option");
      option.value = id;
      option.textContent = provider.name;
      destination.append(option);
    }
    const transcript = formatHandoff(handoff);
    draft.value = transcript;
    transfer.hidden = false;
    status.textContent = message("messages_ready", providers[source].name, handoff.messages.length);
    const fullChat = { source: handoff.source, messages: capture.result.messages };
    document.getElementById("export-markdown").addEventListener("click", () => {
      download("ferrykeep-sohbet.md", new Blob([conversationMarkdown(fullChat)], { type: "text/markdown;charset=utf-8" }));
    });
    await loadProjects(tab, providers[source], fullChat, transcript);
  } catch {
    status.textContent = message("chat_read_error");
  }
}

continueButton.addEventListener("click", async () => {
  if (!draft.value.trim()) {
    status.textContent = message("draft_required");
    draft.focus();
    return;
  }

  if (projectPending || navigating) return;
  const target = providers[destination.value];
  const text = draft.value;
  let fallbackTab;
  navigating = true;
  continueButton.disabled = true;
  try {
    const origins = [new URL(target.newChat).origin + "/*"];
    if (chrome.permissions && await chrome.permissions.request({ origins })) {
      status.textContent = message("preparing_destination");
      const result = await chrome.runtime.sendMessage({
        type: "open-draft", target: destination.value, text,
      });
      if (result?.inserted) {
        navigating = false;
        continueButton.disabled = projectPending;
        return;
      }
      fallbackTab = result?.tabId;
    }
  } catch {
    // Fall back to clipboard transfer if the browser or site denies injection.
  }

  try {
    await navigator.clipboard.writeText(text);
  } catch {
    status.textContent = message("clipboard_error");
    draft.select();
    navigating = false;
    continueButton.disabled = projectPending;
    return;
  }

  try {
    status.textContent = message("clipboard_ready");
    if (fallbackTab != null) await chrome.tabs.update(fallbackTab, { active: true });
    else await chrome.tabs.create({ url: target.newChat });
  } catch {
    status.textContent = message("open_target_manually", target.name);
  } finally {
    navigating = false;
    continueButton.disabled = projectPending;
  }
});

await loadConversation();
