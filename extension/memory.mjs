const prefix = (id) => `memory:${id}:`;
const MAX_FILE = 1024 * 1024;

export async function projectMemory(storage, id) {
  const records = await storage.get(null);
  return Object.entries(records)
    .filter(([key]) => key.startsWith(prefix(id)))
    .map(([, item]) => item)
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function searchMemory(records, query) {
  const clean = (value) => value.normalize("NFKC").toLocaleLowerCase("tr");
  const terms = clean(query).trim().split(/\s+/u).filter(Boolean);
  return records.filter(({ title, text }) => {
    const haystack = clean(`${title}\n${text ?? ""}`);
    return terms.every((term) => haystack.includes(term));
  });
}

export async function storeMemory(storage, projectId, item) {
  const id = item.id ?? crypto.randomUUID();
  await storage.set({
    [prefix(projectId) + id]: { ...item, id, savedAt: new Date().toISOString() },
  });
}

export async function forgetMemory(storage, projectId, itemId) {
  await storage.remove(prefix(projectId) + itemId);
}

export async function readProjectFile(file, sizeError = () => new Error("Dosya başına sınır 1 MB.")) {
  if (file.size > MAX_FILE) throw sizeError();
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  const readable = file.type.startsWith("text/") || /\.(txt|md|csv|json|log|yaml|yml)$/i.test(file.name);
  return {
    kind: "file",
    title: file.name,
    data: btoa(binary),
    ...(readable ? { text: new TextDecoder().decode(bytes) } : {}),
  };
}
