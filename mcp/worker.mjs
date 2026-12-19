import { DurableObject } from "cloudflare:workers";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/server";
import { Accounts, ACCOUNT_PATH, PROJECT_MAX_BYTES } from "./accounts.mjs";
import { createOAuth } from "./oauth.mjs";
import { bundleSchema, MAX_BUNDLE_BYTES } from "./snapshot.mjs";
import { createMemoryServer } from "./tools.mjs";

const chunkSize = 512 * 1024;
const hash = (value) => createHash("sha256").update(value).digest();
const originPattern = /^(chrome-extension|moz-extension):\/\/[a-z0-9-]+$/i;
const publicPath = /^\/(?:mcp|memory|oauth\/(?:authorize|register|token)|\.well-known\/oauth-(?:protected-resource|authorization-server)(?:\/mcp)?)$/;

function reply(status, message, headers) {
  return Response.json({ message }, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

async function readBody(request, limit) {
  if (!request.body) return "";
  const chunks = [];
  let total = 0;
  for await (const chunk of request.body) {
    total += chunk.byteLength;
    if (total > limit) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, total).toString("utf8");
}

function oauthStore(sql, name, limit) {
  return {
    add(value, ttl) {
      const now = Date.now();
      sql.exec("DELETE FROM oauth_entries WHERE bucket = ? AND expires <= ?", name, now);
      if (sql.exec("SELECT count(*) AS size FROM oauth_entries WHERE bucket = ?", name).one().size >= limit) return null;
      const key = randomBytes(32).toString("base64url");
      sql.exec("INSERT INTO oauth_entries VALUES (?, ?, ?, ?)", name, hash(key).toString("hex"), JSON.stringify(value), now + ttl * 1000);
      return key;
    },
    get(key) {
      const row = sql.exec("SELECT value FROM oauth_entries WHERE bucket = ? AND key = ? AND expires > ?",
        name, hash(key ?? "").toString("hex"), Date.now()).toArray()[0];
      return row && JSON.parse(row.value);
    },
    delete(key) {
      sql.exec("DELETE FROM oauth_entries WHERE bucket = ? AND key = ?", name, hash(key ?? "").toString("hex"));
    },
  };
}

export class ProjectMemory extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const { FERRYKEEP_MCP_READ_TOKEN: read, FERRYKEEP_MCP_PUBLISH_TOKEN: publish,
      FERRYKEEP_OAUTH_APPROVAL_KEY: approval, FERRYKEEP_PUBLIC_ORIGIN: origin } = env;
    if ([read, publish, approval].some((secret) => typeof secret !== "string" || secret.length < 32) ||
        new Set([read, publish, approval]).size !== 3) throw new Error("Set three independent Ferrykeep secrets.");
    const sql = ctx.storage.sql;
    sql.exec("CREATE TABLE IF NOT EXISTS oauth_entries (bucket TEXT, key TEXT, value TEXT, expires INTEGER, PRIMARY KEY (bucket, key))");
    sql.exec("CREATE INDEX IF NOT EXISTS oauth_expiration ON oauth_entries (bucket, expires)");
    this.accounts = new Accounts(sql, origin);
    this.oauth = createOAuth(origin, approval, (name, limit) => oauthStore(sql, name, limit), (key) => {
      const project = this.accounts.projectForApproval(key);
      return project && { id: project.id, version: project.grant_version };
    });
    this.readDigest = hash("Bearer " + read);
    this.publishDigest = hash("Bearer " + publish);
  }

  async publish(namespace, bundle, grant) {
    const bytes = Buffer.from(JSON.stringify(bundle));
    const { id, revision } = bundle.project;
    const prefix = namespace === "legacy" ? "" : namespace + ":";
    return this.ctx.storage.transaction(async (txn) => {
      const previous = await txn.get(prefix + "snapshot");
      if (grant && !this.accounts.currentGrant(grant)) return 401;
      if (previous && (previous.id !== id || previous.revision > revision)) return 409;
      const entries = {};
      const count = Math.ceil(bytes.length / chunkSize);
      for (let index = 0; index < count; index++) {
        entries[prefix + "chunk:" + index] = Uint8Array.from(bytes.subarray(index * chunkSize, (index + 1) * chunkSize));
      }
      entries[prefix + "snapshot"] = { id, revision, count };
      await txn.put(entries);
      if (previous?.count > count) {
        await txn.delete(Array.from({ length: previous.count - count }, (_, index) => prefix + "chunk:" + (index + count)));
      }
      return 200;
    });
  }

  async loadSnapshot(namespace) {
    const prefix = namespace === "legacy" ? "" : namespace + ":";
    return this.ctx.storage.transaction(async (txn) => {
      const meta = await txn.get(prefix + "snapshot");
      if (!meta) throw new Error("No project published");
      const keys = Array.from({ length: meta.count }, (_, index) => prefix + "chunk:" + index);
      const chunks = await txn.get(keys);
      return JSON.parse(Buffer.concat(keys.map((key) => chunks.get(key))).toString("utf8"));
    });
  }

  async fetch(request) {
    const url = new URL(request.url);
    const headers = Object.fromEntries(request.headers);
    try {
      if (ACCOUNT_PATH.test(url.pathname)) return await this.accounts.handle(request, readBody);
      let oauthResponse;
      let oauthStatus;
      let oauthHeaders;
      if (await this.oauth.handle({ method: request.method, url: url.pathname + url.search, headers }, {
        setHeader(name, value) { oauthHeaders = { ...oauthHeaders, [name]: value }; },
        writeHead(status, values) { oauthStatus = status; oauthHeaders = { ...oauthHeaders, ...values }; },
        end(body) { oauthResponse = new Response(body, { status: oauthStatus, headers: oauthHeaders }); },
      }, (_req, limit) => readBody(request, limit))) return oauthResponse;

      const isPublish = url.pathname === "/memory" && request.method === "PUT";
      if (!isPublish && url.pathname !== "/mcp") return reply(404, "Not found");
      if (headers.origin && !(isPublish && originPattern.test(headers.origin))) return reply(403, "Origin not allowed");
      const authorization = headers.authorization || "";
      const key = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
      let namespace;
      let publishGrant;
      if (timingSafeEqual(hash(authorization), isPublish ? this.publishDigest : this.readDigest)) {
        namespace = "legacy";
      } else if (isPublish) {
        const project = this.accounts.projectForPublish(key);
        if (project) {
          namespace = project.id;
          publishGrant = { id: project.id, version: project.grant_version };
        }
      } else {
        const grant = this.oauth.grant(authorization);
        if (grant) namespace = grant.id === "legacy" ? "legacy" : this.accounts.currentGrant(grant);
      }
      if (!namespace) {
        return reply(401, "Unauthorized", { "WWW-Authenticate": isPublish ? "Bearer" : this.oauth.challenge });
      }
      if (isPublish) {
        if (headers["content-type"]?.split(";")[0].trim() !== "application/json") return reply(415, "Expected application/json");
        const body = await readBody(request, namespace === "legacy" ? MAX_BUNDLE_BYTES : PROJECT_MAX_BYTES);
        if (body === null) return reply(413, "Snapshot too large");
        let raw;
        try { raw = JSON.parse(body); } catch { return reply(400, "Invalid JSON"); }
        const bundle = bundleSchema.safeParse(raw);
        if (!bundle.success) return reply(400, "Invalid project snapshot");
        const status = await this.publish(namespace, bundle.data, publishGrant);
        if (status === 401) return reply(401, "Unauthorized", { "WWW-Authenticate": "Bearer" });
        return status === 200 ? reply(200, "Published") : reply(409, "Different project or older revision");
      }

      const body = request.method === "POST" ? await readBody(request, MAX_BUNDLE_BYTES) : undefined;
      if (body === null) return reply(413, "Request too large");
      const server = createMemoryServer(undefined, () => this.loadSnapshot(namespace));
      const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
      await server.connect(transport);
      try {
        return await transport.handleRequest(new Request(request.url, { method: request.method, headers, body }));
      } finally {
        await server.close();
      }
    } catch {
      return reply(500, "Could not process request");
    }
  }
}

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (!publicPath.test(pathname) && !ACCOUNT_PATH.test(pathname)) return reply(404, "Not found");
    return env.PROJECT.getByName("shared-project").fetch(request);
  },
};
