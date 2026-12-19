import { insertDraft } from "./composer.mjs";
import { providers } from "./providers.mjs";

const api = globalThis.browser ?? chrome;

async function openDraft(target, text) {
  const { newChat, composer } = target;
  const origin = new URL(newChat).origin;
  // Keep the destination in the background until its textbox is ready.
  const tab = await api.tabs.create({ url: newChat, active: false });
  for (let attempt = 0; attempt < 24; attempt += 1) {
    let result;
    try {
      [{ result }] = await api.scripting.executeScript({
        target: { tabId: tab.id },
        func: insertDraft,
        args: [origin, composer, text],
      });
    } catch {
      // Loading pages have no injectable document yet.
    }

    if (result === "inserted") {
      await api.tabs.update(tab.id, { active: true });
      return { inserted: true };
    }
    if (result === "occupied" || result === "failed") break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return { inserted: false, tabId: tab.id };
}

api.runtime.onMessage.addListener((message, sender, respond) => {
  const target = providers[message?.target];
  if (sender.url !== api.runtime.getURL("popup.html") || message.type !== "open-draft" ||
      !Object.hasOwn(providers, message.target) || typeof message.text !== "string" ||
      !message.text.trim() || message.text.length > 100_000) return false;

  openDraft(target, message.text).then(respond, () => respond({ inserted: false }));
  return true;
});
