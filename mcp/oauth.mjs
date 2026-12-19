import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const scope = "memory:read";
const hash = (text) => createHash("sha256").update(text).digest("base64url");
const opaque = () => randomBytes(32).toString("base64url");
const same = (a, b) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));

function json(res, status, body) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function allowedRedirect(value) {
  try {
    const uri = new URL(value);
    if (uri.username || uri.password || uri.hash) return false;
    if (/^https:\/\/oauth-redirect(?:-sandbox|-test)?\.googleusercontent\.com$/.test(uri.origin)) {
      return /^\/(r|a)\/.+/.test(uri.pathname);
    }
    if (uri.origin === "https://chatgpt.com") {
      return !uri.search && (uri.pathname === "/connector_platform_oauth_redirect" ||
        /^\/connector\/oauth\/[A-Za-z0-9_-]+$/.test(uri.pathname));
    }
    return uri.href === "https://claude.ai/api/mcp/auth_callback";
  } catch {
    return false;
  }
}

function expiringStore(limit) {
  const entries = new Map();
  return {
    add(value, ttl) {
      for (const [key, entry] of entries) if (entry.until <= Date.now()) entries.delete(key);
      if (entries.size >= limit) return null;
      const key = opaque();
      entries.set(hash(key), { value, until: Date.now() + ttl * 1000 });
      return key;
    },
    get(key) {
      const entry = entries.get(hash(key ?? ""));
      return entry?.until > Date.now() ? entry.value : undefined;
    },
    delete(key) {
      entries.delete(hash(key ?? ""));
    },
  };
}

export function createOAuth(origin, approvalKey, makeStore = (name, limit) => expiringStore(limit), projectForApproval) {
  if (!origin && !approvalKey) return null;
  if (!origin || new URL(origin).origin !== origin || !origin.startsWith("https://") || approvalKey?.length < 32 || !approvalKey) {
    throw new Error("OAuth requires a canonical HTTPS public origin and an independent 32+ character approval key.");
  }

  const resource = origin + "/mcp";
  const metadataPath = "/.well-known/oauth-protected-resource";
  const clients = makeStore("clients", 1000);
  const requests = makeStore("requests", 500);
  const codes = makeStore("codes", 500);
  const tokens = makeStore("tokens", 2000);
  const authMetadata = {
    issuer: origin, authorization_endpoint: origin + "/oauth/authorize",
    token_endpoint: origin + "/oauth/token", registration_endpoint: origin + "/oauth/register",
    response_types_supported: ["code"], grant_types_supported: ["authorization_code"],
    code_challenge_methods_supported: ["S256"], scopes_supported: [scope],
    token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
  };
  const resourceMetadata = { resource, authorization_servers: [origin], scopes_supported: [scope], bearer_methods_supported: ["header"] };

  function checkRequest(params) {
    const data = Object.fromEntries(params);
    const client = clients.get(data.client_id);
    if (!client?.redirect_uris.includes(data.redirect_uri) || data.response_type !== "code" ||
        data.code_challenge_method !== "S256" || !/^[\w-]{43}$/.test(data.code_challenge ?? "") ||
        (data.resource && data.resource !== resource) || (data.scope && data.scope !== scope)) return null;
    return data;
  }

  return {
    challenge: `Bearer resource_metadata="${origin + metadataPath}/mcp", scope="${scope}"`,
    grant(header) {
      if (!header.startsWith("Bearer ")) return null;
      const value = tokens.get(header.slice(7));
      return value === resource ? { id: "legacy" } : value?.resource === resource ? value.project : null;
    },
    accepts(header) {
      return Boolean(this.grant(header));
    },
    async handle(req, res, readBody) {
      const url = new URL(req.url, origin);
      const { pathname } = url;
      if (req.method === "GET" && [metadataPath, metadataPath + "/mcp"].includes(pathname)) {
        json(res, 200, resourceMetadata);
        return true;
      }
      if (req.method === "GET" && ["/.well-known/oauth-authorization-server", "/.well-known/oauth-authorization-server/mcp"].includes(pathname)) {
        json(res, 200, authMetadata);
        return true;
      }
      if (req.method === "GET" && pathname === "/oauth/authorize") {
        const data = checkRequest(url.searchParams);
        const request = data && requests.add(data, 300);
        if (!request) json(res, 400, { error: "invalid_request" });
        else {
          res.writeHead(200, {
            "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store",
            "Referrer-Policy": "same-origin", "Content-Security-Policy": "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
          });
          res.end(`<!doctype html><html lang="tr"><meta charset="utf-8"><title>Ferrykeep proje erişimi</title>
<h1>Ferrykeep proje erişimi</h1><p>Seçtiğin projenin bağlayıcı onay anahtarını gir. Bu izin salt okunurdur.</p>
<form method="post" action="/oauth/authorize"><input type="hidden" name="request" value="${request}">
<label>Ferrykeep onay anahtarı <input type="password" name="approval" maxlength="256" autocomplete="off" required></label>
<button type="submit">Okuma erişimine izin ver</button></form></html>`);
        }
        return true;
      }
      if (req.method !== "POST" || !["/oauth/register", "/oauth/authorize", "/oauth/token"].includes(pathname)) return false;

      const body = await readBody(req, 16 * 1024);
      if (body === null) {
        res.setHeader("Connection", "close");
        json(res, 413, { error: "invalid_request" });
        return true;
      }
      if (pathname === "/oauth/register") {
        let data;
        try { data = JSON.parse(body); } catch {}
        const method = data?.token_endpoint_auth_method ?? "client_secret_basic";
        if (!Array.isArray(data?.redirect_uris) || data.redirect_uris.length < 1 || data.redirect_uris.length > 6 ||
            !data.redirect_uris.every(allowedRedirect) || !authMetadata.token_endpoint_auth_methods_supported.includes(method)) {
          json(res, 400, { error: "invalid_client_metadata" });
          return true;
        }
        const secret = method === "none" ? undefined : opaque();
        const client = { redirect_uris: data.redirect_uris, token_endpoint_auth_method: method };
        const id = clients.add({ ...client, secret: secret && hash(secret) }, 86400);
        if (!id) json(res, 429, { error: "temporarily_unavailable" });
        else json(res, 201, { ...client, client_id: id, client_secret: secret, ...(secret ? { client_secret_expires_at: Math.floor(Date.now() / 1000) + 86400 } : {}), grant_types: ["authorization_code"], response_types: ["code"] });
        return true;
      }

      if (req.headers["content-type"]?.split(";")[0] !== "application/x-www-form-urlencoded") {
        json(res, 415, { error: "invalid_request" });
        return true;
      }
      const f = new URLSearchParams(body);
      if (pathname === "/oauth/authorize") {
        const key = f.get("request");
        const data = requests.get(key);
        requests.delete(key);
        const sameOrigin = req.headers.origin === origin ||
          (req.headers.origin === "null" && req.headers["sec-fetch-site"] === "same-origin" &&
           req.headers["sec-fetch-mode"] === "navigate" && req.headers["sec-fetch-dest"] === "document");
        const keyValue = f.get("approval")?.trim() ?? "";
        const project = data && sameOrigin && (same(keyValue, approvalKey)
          ? { id: "legacy" } : projectForApproval?.(keyValue));
        if (!project) {
          json(res, 403, { error: "access_denied" });
          return true;
        }
        const code = codes.add({ ...data, project }, 90);
        if (!code) json(res, 429, { error: "temporarily_unavailable" });
        else {
          const redirect = new URL(data.redirect_uri);
          redirect.searchParams.set("code", code);
          if (data.state !== undefined) redirect.searchParams.set("state", data.state);
          const href = redirect.href.replaceAll("&", "&amp;").replaceAll('"', "&quot;")
            .replaceAll("<", "&lt;").replaceAll(">", "&gt;");
          res.writeHead(200, {
            "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store",
            "Referrer-Policy": "no-referrer",
            "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
          });
          res.end(`<!doctype html><html lang="tr"><meta charset="utf-8"><title>Ferrykeep erişimi onaylandı</title>
<h1>Okuma erişimi onaylandı</h1><p><a rel="noreferrer" href="${href}">Bağlayıcıya dön</a></p></html>`);
        }
        return true;
      }

      let clientId = f.get("client_id");
      let secret = f.get("client_secret");
      let method = secret === null ? "none" : "client_secret_post";
      if (req.headers.authorization?.startsWith("Basic ")) {
        method = "client_secret_basic";
        const parts = Buffer.from(req.headers.authorization.slice(6), "base64").toString("utf8").split(":");
        try {
          [clientId, secret] = parts.map((part) => decodeURIComponent(part));
        } catch {
          clientId = null;
        }
      }
      const client = clients.get(clientId);
      if (!client || client.token_endpoint_auth_method !== method || (method !== "none" && hash(secret ?? "") !== client.secret)) {
        json(res, 401, { error: "invalid_client" });
        return true;
      }
      const key = f.get("code");
      const code = codes.get(key);
      const verifier = f.get("code_verifier") ?? "";
      if (f.get("grant_type") !== "authorization_code" || !code || code.client_id !== clientId ||
          code.redirect_uri !== f.get("redirect_uri") || (f.has("resource") && f.get("resource") !== resource) ||
          !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) || hash(verifier) !== code.code_challenge) {
        json(res, 400, { error: "invalid_grant" });
        return true;
      }
      codes.delete(key);
      const access = tokens.add({ resource, project: code.project ?? { id: "legacy" } }, 3600);
      if (!access) json(res, 429, { error: "temporarily_unavailable" });
      else json(res, 200, { access_token: access, token_type: "Bearer", expires_in: 3600, scope });
      return true;
    },
  };
}
