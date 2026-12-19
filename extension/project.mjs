import { LocalizedError, message } from "./i18n.mjs";
const PREFIX = "project:";
const START = "FERRYKEEP_PROJECT_UPDATE";
const END = "END_FERRYKEEP_PROJECT_UPDATE";

export const projectFields = [
  ["title", "project_title", 120],
  ["goal", "goal", 1000],
  ["constraints", "constraints", 2000],
  ["decisions", "decisions", 6000],
  ["nextStep", "next_step", 1000],
];

export function normalizeProject(input) {
  return Object.fromEntries(projectFields.map(([key, label, limit]) => {
    const value = (key === "goal" || key === "constraints") ? input[key] ?? "" : input[key];
    if (typeof value !== "string" || value.length > limit || (key === "title" && !value.trim())) {
      throw new LocalizedError("field_error", message(label), limit);
    }
    return [key, value.trim()];
  }));
}

export function projectChanges(current, proposed) {
  return projectFields.flatMap(([key, label]) => {
    const before = current?.[key]?.trim() ?? "";
    const after = (proposed[key] ?? "").trim();
    return before === after ? [] : [{ label: message(label), before, after }];
  });
}

export async function listProjects(storage) {
  const records = await storage.get(null);
  return Object.entries(records)
    .filter(([key]) => key.startsWith(PREFIX))
    .map(([, project]) => project)
    .sort((a, b) => a.title.localeCompare(b.title, message("ui_language")));
}

export async function saveProject(storage, locks, current, input) {
  const fields = normalizeProject(input);
  const id = current?.id ?? crypto.randomUUID();
  const key = PREFIX + id;

  return locks.request(key, async () => {
    const { [key]: saved } = await storage.get(key);
    if (saved?.revision !== current?.revision) {
      throw new LocalizedError("project_changed_elsewhere");
    }
    const project = { ...fields, id, revision: (saved?.revision ?? 0) + 1 };
    await storage.set({ [key]: project });
    return project;
  });
}

export function formatProject(project) {
  return [
    message("project_context_title", project.title, project.revision),
    ...(project.goal ? [`${message("goal")}\n${project.goal}`] : []),
    ...(project.constraints ? [`${message("constraints")}\n${project.constraints}`] : []),
    `${message("decisions")}\n${project.decisions || message("no_record")}`,
    `${message("next_step")}\n${project.nextStep || message("no_record")}`,
    message("use_project_context"),
  ].join("\n\n");
}

export function proposalPrompt(project) {
  return [
    message("proposal_extract"),
    message("proposal_rules"),
    message("proposal_format"),
    "~~~text",
    START,
    JSON.stringify({ goal: "", constraints: "", ...project }),
    END,
    "~~~",
  ].join("\n");
}

export function readProposal(messages, current) {
  const response = messages.findLast(({ role }) => role === "assistant");
  const matches = [...(response?.text ?? "").matchAll(/^\s*FERRYKEEP_PROJECT_UPDATE\s*\r?\n([\s\S]*?)\r?\n\s*END_FERRYKEEP_PROJECT_UPDATE\s*$/gm)];
  if (matches.length !== 1) {
    throw new LocalizedError("proposal_missing");
  }
  let proposal;
  try {
    proposal = JSON.parse(matches[0][1]);
  } catch {
    throw new LocalizedError("proposal_invalid");
  }
  if (proposal?.id !== current.id || proposal.revision !== current.revision) {
    throw new LocalizedError("proposal_outdated");
  }
  return normalizeProject({ ...current, ...proposal, title: current.title });
}
