import { LocalizedError, message } from "./i18n.mjs";
import { conversationMarkdown, download, projectZip } from "./export.mjs";
import { forgetMemory, projectMemory, readProjectFile, searchMemory, storeMemory } from "./memory.mjs";

export function initMemory({ handoff, appendContext }) {
  const get = (id) => document.getElementById(id);
  const panel = get("memory");
  const list = get("memory-results");
  const search = get("memory-query");
  const feedback = get("project-status");
  const storage = (globalThis.browser ?? chrome).storage.local;
  let current;
  let items = [];

  function button(label, action) {
    const control = document.createElement("button");
    control.type = "button";
    control.className = "secondary";
    control.textContent = label;
    control.addEventListener("click", () => {
      Promise.resolve().then(action).catch((error) => { feedback.textContent = error instanceof LocalizedError ? error.message : message("memory_action_error"); });
    });
    return control;
  }

  function render() {
    list.replaceChildren();
    const matches = searchMemory(items, search.value);
    for (const item of matches.slice(0, 10)) {
      const row = document.createElement("li");
      const title = document.createElement("bdi");
      title.textContent = item.title;
      row.append(title);
      if (handoff && item.text) row.append(button(message("append_memory"), () => appendContext(item)));
      row.append(button(message("download"), () => download(item.kind === "file" ? item.title : item.title + ".txt",
        item.kind === "file"
          ? new Blob([Uint8Array.from(atob(item.data), (character) => character.charCodeAt(0))])
          : new Blob([item.text], { type: "text/plain" }))));
      row.append(button(message("delete_memory"), async () => {
        if (!confirm(message("confirm_delete_memory", item.title))) return;
        await forgetMemory(storage, current.id, item.id);
        await select(current);
      }));
      list.append(row);
    }
    get("memory-count").textContent = message(matches.length > 10 ? "record_count_limited" : "record_count", matches.length);
  }

  async function select(project) {
    current = project;
    panel.hidden = !project;
    if (!project) return;
    items = [];
    render();
    const found = await projectMemory(storage, project.id);
    if (current?.id !== project.id) return;
    items = found;
    render();
  }

  async function save(itemPromise) {
    if (!current) return;
    const project = current;
    await storeMemory(storage, project.id, await itemPromise);
    if (current?.id === project.id) await select(project);
    feedback.textContent = message("memory_saved");
  }

  search.addEventListener("input", render);
  get("save-chat").hidden = !handoff;
  get("save-chat").addEventListener("click", () => {
    save({
      kind: "chat",
      title: handoff.source.title,
      provider: handoff.source.provider,
      text: conversationMarkdown(handoff),
    }).catch((error) => { feedback.textContent = error instanceof LocalizedError ? error.message : message("memory_action_error"); });
  });
  get("project-file").addEventListener("change", (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (file) save(readProjectFile(file, () => new LocalizedError("file_too_large"))).catch((error) => { feedback.textContent = error instanceof LocalizedError ? error.message : message("memory_action_error"); });
  });
  get("export-project").addEventListener("click", () => {
    if (!current) return;
    const bundle = { version: 1, project: current, items };
    download("ferrykeep-project.json", new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" }));
  });
  get("export-project-zip").addEventListener("click", async () => {
    const project = current;
    if (!project) return;
    try {
      download("ferrykeep-project.zip", projectZip(project, await projectMemory(storage, project.id)));
    } catch (error) {
      feedback.textContent = error instanceof LocalizedError ? error.message : message("memory_action_error");
    }
  });
  const publish = get("publish-memory");
  publish.addEventListener("click", async () => {
    const project = current;
    if (!project) return;
    const token = get("memory-token");
    publish.disabled = true;
    try {
      const address = get("memory-url").value.trim();
      if (!URL.canParse(address)) throw new LocalizedError("publish_fields_required");
      const url = new URL(address);
      if (url.protocol !== "https:" || url.username || url.password || !token.value.trim()) {
        throw new LocalizedError("publish_fields_required");
      }
      const api = globalThis.browser ?? chrome;
      const granted = await api.permissions.request({ origins: [url.origin + "/*"] });
      if (!granted) throw new LocalizedError("publish_permission_denied");
      const records = await projectMemory(storage, project.id);
      const shared = records.map(({ id, kind, title, text, savedAt }) => ({ id, kind, title, text, savedAt }));
      const response = await fetch(new URL("/memory", url), {
        method: "PUT",
        redirect: "error",
        headers: { Authorization: `Bearer ${token.value.trim()}`, "Content-Type": "application/json" },
        body: JSON.stringify({ version: 1, project, items: shared }),
      });
      if (!response.ok) throw new LocalizedError("publish_http_error", response.status);
      feedback.textContent = message("publish_success");
      token.value = "";
    } catch (error) {
      feedback.textContent = error instanceof LocalizedError ? error.message : message("publish_error");
    } finally {
      publish.disabled = false;
    }
  });
  return select;
}
