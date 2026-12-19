import { LocalizedError, message } from "./i18n.mjs";
import { insertDraft } from "./composer.mjs";
import { formatProject, listProjects, projectChanges, projectFields, proposalPrompt, readProposal, saveProject } from "./project.mjs";

export async function initProjects({ messages, sourceTab, provider, onChange }) {
  const get = (id) => document.getElementById(id);
  const panel = get("projects");
  const picker = get("project");
  const form = get("project-form");
  const approve = get("approve-project");
  const reset = get("reset-project");
  const ask = get("copy-proposal");
  const read = get("read-proposal");
  const review = get("project-review");
  const feedback = get("project-status");
  const fields = projectFields.map(([key]) => [key, get(key)]);
  const storage = chrome.storage.local;
  const projectButtons = sourceTab ? null : document.createElement("div");
  if (projectButtons) picker.after(projectButtons);
  let current;
  let records;
  let saving = false;

  function refresh() {
    const changes = projectChanges(current, readFields());
    review.textContent = changes.map(({ label, before, after }) =>
      `${label}\n${message("before", before || "—")}\n${message("after", after || "—")}`
    ).join("\n\n");
    review.hidden = changes.length === 0;
    approve.disabled = saving || (current && changes.length === 0);
    reset.disabled = saving || changes.length === 0;
    const pending = changes.length > 0;
    picker.disabled = saving || pending;
    for (const [, control] of fields) control.readOnly = saving;
    ask.disabled = saving || pending;
    read.disabled = saving || pending;
    onChange({ pending });
  }

  function readFields() {
    return Object.fromEntries(fields.map(([key, control]) => [key, control.value]));
  }

  function renderPicker(selected) {
    while (picker.options.length > 2) picker.remove(2);
    for (const project of records) {
      const option = document.createElement("option");
      option.value = project.id;
      option.textContent = project.title;
      picker.append(option);
    }
    picker.value = selected;
    if (projectButtons) {
      projectButtons.replaceChildren();
      for (const project of records) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "secondary";
        button.textContent = project.title;
        button.addEventListener("click", () => {
          if (picker.disabled) return;
          picker.value = project.id;
          feedback.textContent = "";
          renderProject();
        });
        projectButtons.append(button);
      }
    }
  }

  function renderProject() {
    current = records.find(({ id }) => id === picker.value);
    form.hidden = picker.value === "";
    ask.hidden = read.hidden = !current || !sourceTab;
    for (const [key, control] of fields) control.value = current?.[key] ?? "";
    onChange({ project: current, text: current ? formatProject(current) : null });
    refresh();
  }

  try {
    records = await listProjects(storage);
  } catch {
    feedback.textContent = message("projects_open_error");
    return;
  }

  renderPicker("");
  panel.hidden = false;
  picker.addEventListener("change", () => {
    feedback.textContent = "";
    renderProject();
  });
  form.addEventListener("input", refresh);
  reset.addEventListener("click", () => {
    feedback.textContent = message("draft_reset");
    renderProject();
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (saving || approve.disabled) return;
    saving = true;
    refresh();
    try {
      const saved = await saveProject(storage, navigator.locks, current, readFields());
      records = [...records.filter(({ id }) => id !== saved.id), saved];
      records.sort((a, b) => a.title.localeCompare(b.title, message("ui_language")));
      renderPicker(saved.id);
      renderProject();
      feedback.textContent = message("revision_saved", saved.revision);
    } catch (error) {
      feedback.textContent = error instanceof LocalizedError ? error.message : message("project_action_error");
    } finally {
      saving = false;
      refresh();
    }
  });

  ask.addEventListener("click", async () => {
    try {
      const request = proposalPrompt(current);
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: sourceTab.id },
        func: insertDraft,
        args: [new URL(sourceTab.url).origin, provider.composer, request],
      });
      if (result === "inserted") {
        feedback.textContent = message("proposal_inserted");
        return;
      }
      await navigator.clipboard.writeText(request);
      feedback.textContent = message("proposal_copied");
    } catch {
      feedback.textContent = message("proposal_copy_error");
    }
  });

  read.addEventListener("click", () => {
    try {
      const proposed = readProposal(messages, current);
      for (const [key, control] of fields) control.value = proposed[key];
      refresh();
      feedback.textContent = review.hidden ? message("proposal_unchanged") : message("proposal_review");
    } catch (error) {
      feedback.textContent = error instanceof LocalizedError ? error.message : message("project_action_error");
    }
  });
}
