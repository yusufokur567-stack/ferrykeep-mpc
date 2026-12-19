const PREFIX = "project:";
const START = "FERRYKEEP_PROJECT_UPDATE";
const END = "END_FERRYKEEP_PROJECT_UPDATE";

export const projectFields = [
  ["title", "Proje adı", 120],
  ["goal", "Amaç", 1000],
  ["constraints", "Kısıtlar", 2000],
  ["decisions", "Güncel kararlar", 6000],
  ["nextStep", "Sıradaki adım", 1000],
];

export function normalizeProject(input) {
  return Object.fromEntries(projectFields.map(([key, label, limit]) => {
    const value = (key === "goal" || key === "constraints") ? input[key] ?? "" : input[key];
    if (typeof value !== "string" || value.length > limit || (key === "title" && !value.trim())) {
      throw new Error(`${label} alanını kontrol et. Karakter sınırı ${limit}.`);
    }
    return [key, value.trim()];
  }));
}

export function projectChanges(current, proposed) {
  return projectFields.flatMap(([key, label]) => {
    const before = current?.[key]?.trim() ?? "";
    const after = (proposed[key] ?? "").trim();
    return before === after ? [] : [{ label, before, after }];
  });
}

export async function listProjects(storage) {
  const records = await storage.get(null);
  return Object.entries(records)
    .filter(([key]) => key.startsWith(PREFIX))
    .map(([, project]) => project)
    .sort((a, b) => a.title.localeCompare(b.title, "tr"));
}

export async function saveProject(storage, locks, current, input) {
  const fields = normalizeProject(input);
  const id = current?.id ?? crypto.randomUUID();
  const key = PREFIX + id;

  return locks.request(key, async () => {
    const { [key]: saved } = await storage.get(key);
    if (saved?.revision !== current?.revision) {
      throw new Error("Proje başka bir pencerede güncellendi. Güncel kaydı açmak için eklentiyi yeniden aç.");
    }
    const project = { ...fields, id, revision: (saved?.revision ?? 0) + 1 };
    await storage.set({ [key]: project });
    return project;
  });
}

export function formatProject(project) {
  return [
    `Onaylı proje bağlamı · ${project.title} · Sürüm ${project.revision}`,
    ...(project.goal ? [`Amaç\n${project.goal}`] : []),
    ...(project.constraints ? [`Kısıtlar\n${project.constraints}`] : []),
    `Güncel kararlar\n${project.decisions || "Henüz kayıt yok."}`,
    `Sıradaki adım\n${project.nextStep || "Henüz kayıt yok."}`,
    "Sonraki isteğime bu güncel proje durumunu esas alarak yanıt ver.",
  ].join("\n\n");
}

export function proposalPrompt(project) {
  return [
    "Bu sohbette benim açıkça belirttiğim proje amacını, kısıtlarını, kararlarını ve sıradaki adımı belirle. Aşağıdaki kayıtla birleştir.",
    "Bir karar açıkça değiştiyse eski değerinin yerine güncelini yaz. Değişmeyen kararları koru. Öneriyi onaylanmış karar sayma. Birbiriyle çelişen ve çözümlenmemiş kararları değiştirme.",
    "Yalnızca tek bir Markdown kod bloğuyla yanıt ver. Blokta aşağıdaki iki işaret ve aralarında geçerli JSON olsun. Düz ASCII çift tırnak kullan. id, revision ve title alanlarını aynen koru. Kararları satır sonlarıyla ayır. Sıradaki adımı tek bir görev olarak yaz.",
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
    throw new Error("Son model yanıtında proje önerisi bulunamadı. Yanıt tamamlanınca eklentiyi yeniden aç.");
  }
  let proposal;
  try {
    proposal = JSON.parse(matches[0][1]);
  } catch {
    throw new Error("Öneri okunamadı. Modelden proje isteğini aynı biçimde yeniden yanıtlamasını iste.");
  }
  if (proposal?.id !== current.id || proposal.revision !== current.revision) {
    throw new Error("Öneri bu projenin güncel sürümüne ait değil. Yeni bir öneri iste.");
  }
  return normalizeProject({ ...current, ...proposal, title: current.title });
}
