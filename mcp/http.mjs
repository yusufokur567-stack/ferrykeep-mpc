import { createHash, timingSafeEqual, randomUUID } from "node:crypto";
import { open, rename, unlink } from "node:fs/promises";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/server";
import { createOAuth } from "./oauth.mjs";
import { bundleSchema, MAX_BUNDLE_BYTES } from "./snapshot.mjs";
import { createMemoryServer, readBundle } from "./tools.mjs";

const [path, port = "8787"] = process.argv.slice(2);
const { FERRYKEEP_MCP_READ_TOKEN: readToken, FERRYKEEP_MCP_PUBLISH_TOKEN: publishToken } = process.env;
if (!path || !/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535 ||
    !readToken || !publishToken || readToken.length < 32 || publishToken.length < 32 || readToken === publishToken) {
  process.stderr.write("Usage: set distinct FERRYKEEP_MCP_READ_TOKEN and FERRYKEEP_MCP_PUBLISH_TOKEN values (32+ characters), then run node mcp/http.mjs FILE [PORT].\n");
  process.exit(1);
}

const { FERRYKEEP_PUBLIC_ORIGIN: publicOrigin, FERRYKEEP_OAUTH_APPROVAL_KEY: approvalKey } = process.env;
if (approvalKey && [readToken, publishToken].includes(approvalKey)) throw new Error("Use a separate OAuth approval key.");
const oauth = createOAuth(publicOrigin, approvalKey);

function digest(value) {
  return createHash("sha256").update(value).digest();
}

const readDigest = digest("Bearer " + readToken);
const publishDigest = digest("Bearer " + publishToken);

function reply(res, status, message) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify({ message }));
}

async function readBody(req, limit = MAX_BUNDLE_BYTES) {
  const chunks = [];
  let size = 0;
  // Retain the socket long enough to send the 413 response on an oversized body.
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

let pending = Promise.resolve();
async function replaceSnapshot(bundle) {
  const previous = await readBundle(path).catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return null;
  });
  if (previous && (previous.project.id !== bundle.project.id ||
                   previous.project.revision > bundle.project.revision)) return false;

  const temporary = path + "." + randomUUID() + ".tmp";
  const handle = await open(temporary, "wx", 0o600);
  try {
    try {
      await handle.writeFile(JSON.stringify(bundle));
    } finally {
      await handle.close();
    }
    await rename(temporary, path);
  } finally {
    await unlink(temporary).catch(() => {});
  }
  return true;
}

const allowedOrigin = /^(chrome-extension|moz-extension):\/\/[a-z0-9-]+$/i;

const http = createServer(async (req, res) => {
  try {
    if (await oauth?.handle(req, res, readBody)) return;
  } catch {
    return reply(res, 400, "Invalid OAuth request");
  }
  const isMemory = req.url === "/memory" && req.method === "PUT";
  if (!isMemory && req.url !== "/mcp") return reply(res, 404, "Not found");
  if (req.headers.origin && !(isMemory && allowedOrigin.test(req.headers.origin))) {
    return reply(res, 403, "Origin not allowed");
  }
  const authorization = typeof req.headers.authorization === "string" ? req.headers.authorization : "";
  if (!timingSafeEqual(digest(authorization), isMemory ? publishDigest : readDigest) && (isMemory || !oauth?.accepts(authorization))) {
    res.setHeader("WWW-Authenticate", (!isMemory && oauth?.challenge) || "Bearer");
    return reply(res, 401, "Unauthorized");
  }
  try {
    if (isMemory) {
      if (req.headers["content-type"]?.split(";")[0].trim() !== "application/json") {
        return reply(res, 415, "Expected application/json");
      }
      const body = await readBody(req);
      if (body == null) {
        res.setHeader("Connection", "close");
        return reply(res, 413, "Snapshot too large");
      }
      let raw;
      try { raw = JSON.parse(body); } catch { return reply(res, 400, "Invalid JSON"); }
      const bundle = bundleSchema.safeParse(raw);
      if (!bundle.success) return reply(res, 400, "Invalid project snapshot");
      const write = pending.then(() => replaceSnapshot(bundle.data));
      pending = write.catch(() => {});
      return await write ? reply(res, 200, "Published") : reply(res, 409, "Different project or older revision");
    }

    let body;
    if (req.method === "POST") {
      body = await readBody(req);
      if (body == null) {
        res.setHeader("Connection", "close");
        return reply(res, 413, "Request too large");
      }
    }
    const server = createMemoryServer(path);
    res.once("close", () => void server.close().catch(() => {}));
    const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
    await server.connect(transport);
    const request = new Request("http://127.0.0.1/mcp", { method: req.method, headers: req.headers, body });
    const result = await transport.handleRequest(request);
    res.writeHead(result.status, Object.fromEntries(result.headers));
    if (result.body === null) res.end();
    else {
      const stream = Readable.fromWeb(result.body);
      res.once("close", () => stream.destroy());
      stream.on("error", () => res.destroy());
      stream.pipe(res);
    }
  } catch {
    if (!res.headersSent) reply(res, 500, "Could not process request");
    else res.end();
  }
});

const bindAddress = process.env.FERRYKEEP_BIND_ADDRESS || "127.0.0.1";
http.listen(Number(port), bindAddress, () => {
  process.stderr.write(`Ferrykeep MCP is listening on ${bindAddress}:${port}. Use an HTTPS reverse proxy for remote clients.\n`);
});
