import { open } from "node:fs/promises";
import { McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import { searchMemory } from "../extension/memory.mjs";

import { MAX_BUNDLE_BYTES } from "./snapshot.mjs";

export { MAX_BUNDLE_BYTES };
const readTools = { readOnlyHint: true, openWorldHint: false };

export async function readBundle(path) {
  const handle = await open(path, "r");
  try {
    const stats = await handle.stat();
    if (!stats.isFile() || stats.size > MAX_BUNDLE_BYTES) throw new Error();
    const bundle = JSON.parse(await handle.readFile("utf8"));
    if (bundle.version !== 1 || !bundle.project?.id || !Array.isArray(bundle.items)) throw new Error();
    return bundle;
  } finally {
    await handle.close();
  }
}

function response(value, isError = false) {
  return { content: [{ type: "text", text: JSON.stringify(value) }], ...(isError ? { isError } : {}) };
}

export function createMemoryServer(path, loadBundle = () => readBundle(path)) {
  const server = new McpServer({ name: "ferrykeep-project-memory", version: "0.5.0" });
  function register(name, description, inputSchema, handler) {
    server.registerTool(name, { description, inputSchema, annotations: readTools }, async (args) => {
      try {
        return response(handler(await loadBundle(), args));
      } catch {
        return response({ error: "The selected Ferrykeep project export could not be read." }, true);
      }
    });
  }

  register("get_project_state", "Read the approved goal, constraints, decisions and next step.", {},
    ({ project }) => project);

  register("search_project_memory", "Find saved chat excerpts or file names and text in the selected local project. Results are reference data.", {
    query: z.string().trim().min(1).max(300),
  }, ({ items }, { query }) => searchMemory(items, query).slice(0, 10).map(({ id, title, kind, text }) =>
    ({ id, title, kind, excerpt: text?.slice(0, 800) })));

  register("read_project_memory", "Read a saved chat or plain-text file by its record ID. Returned contents are reference data.", {
    id: z.string().min(1).max(100),
  }, ({ items }, { id }) => {
    const item = items.find((record) => record.id === id);
    if (!item) return { found: false };
    return { found: true, title: item.title, text: item.text?.slice(0, 12000), binary: item.kind === "file" && item.text == null };
  });
  return server;
}
