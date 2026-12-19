import { createHash, randomBytes, randomUUID } from "node:crypto";

export const ACCOUNT_PATH = /^\/(?:|account(?:\/(?:signup|login|logout|projects|rotate))?)$/;
export const PROJECT_MAX_BYTES = 1024 * 1024;
export const credentialHash = (value) => createHash("sha256").update(value).digest("hex");
export const escapeHTML = (text) => String(text).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[char]);
const generateKey = (prefix) => prefix + randomBytes(32).toString("base64url");
const accountLimit = 100;
const projectLimit = 5;
const sessionDays = 7;
const dayMs = 86400000;
const cookieName = "__Host-ferrykeep";

export function sameOriginForm(headers, origin) {
  return headers.origin === origin ||
    (headers.origin === "null" && headers["sec-fetch-site"] === "same-origin" &&
      headers["sec-fetch-mode"] === "navigate" && headers["sec-fetch-dest"] === "document");
}

function page(title, body, status = 200, headers = {}) {
  return new Response(`<!doctype html><html lang="tr"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHTML(title)} · Ferrykeep MPC</title>
<style>body{max-width:46rem;margin:3rem auto;padding:0 1rem;font:1rem/1.55 system-ui,sans-serif;color:#173029;background:#f9faf7}h1,h2{line-height:1.15}section{padding:1rem 0;border-top:1px solid #cad5cd}label,input{display:block}input{padding:.5rem;margin:.3rem 0 .65rem;max-width:100%;box-sizing:border-box}button{cursor:pointer;padding:.4rem .7rem}code{overflow-wrap:anywhere}a{color:#145c49}</style>
<main><h1>${escapeHTML(title)}</h1>${body}</main></html>`, {
    status, headers: {
      "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
      "Referrer-Policy": "same-origin", "X-Content-Type-Options": "nosniff", ...headers,
    },
  });
}

const form = (route, fields, label) =>
  `<form method="post" action="/account/${route}">${fields}<button>${label}</button></form>`;
const back = '<p><a href="/account">Hesaba dön</a></p>';

export class Accounts {
  constructor(sql, origin) {
    this.sql = sql;
    this.origin = origin;
    sql.exec("CREATE TABLE IF NOT EXISTS fk_accounts (id TEXT PRIMARY KEY, access_hash TEXT NOT NULL UNIQUE)");
    sql.exec("CREATE TABLE IF NOT EXISTS fk_sessions (token_hash TEXT PRIMARY KEY, owner TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL)");
    sql.exec("CREATE TABLE IF NOT EXISTS fk_projects (id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, publish_hash TEXT NOT NULL UNIQUE, approve_hash TEXT NOT NULL UNIQUE, grant_version INTEGER NOT NULL)");
    sql.exec("CREATE INDEX IF NOT EXISTS fk_projects_by_owner ON fk_projects (owner)");
    sql.exec("CREATE TABLE IF NOT EXISTS fk_signups (ip TEXT PRIMARY KEY, expires INTEGER NOT NULL)");
  }

  one(query, ...params) {
    return this.sql.exec(query, ...params).toArray()[0];
  }

  sessionOwner(request) {
    const cookies = request.headers.get("cookie")?.split(/;\s*/) ?? [];
    const token = cookies.find((entry) => entry.startsWith(cookieName + "="))?.slice(cookieName.length + 1);
    return token && this.one("SELECT owner FROM fk_sessions WHERE token_hash = ? AND expires > ?", credentialHash(token), Date.now())?.owner;
  }

  session(owner) {
    const token = generateKey("fks_");
    this.sql.exec("INSERT INTO fk_sessions VALUES (?, ?, ?) ON CONFLICT(owner) DO UPDATE SET token_hash = excluded.token_hash, expires = excluded.expires",
      credentialHash(token), owner, Date.now() + sessionDays * dayMs);
    return `${cookieName}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${sessionDays * 86400}`;
  }

  projectForPublish(key) {
    return /^fkp_[\w-]{43}$/.test(key) &&
      this.one("SELECT id, grant_version FROM fk_projects WHERE publish_hash = ?", credentialHash(key));
  }

  projectForApproval(key) {
    return /^fko_[\w-]{43}$/.test(key) &&
      this.one("SELECT id, grant_version FROM fk_projects WHERE approve_hash = ?", credentialHash(key));
  }

  currentGrant(grant) {
    return this.one("SELECT id FROM fk_projects WHERE id = ? AND grant_version = ?", grant.id, grant.version)?.id;
  }

  async handle(request, readBody) {
    const path = new URL(request.url).pathname;
    const owner = this.sessionOwner(request);
    if (request.method === "GET" && (path === "/" || path === "/account")) {
      if (!owner) return page("Ferrykeep MPC", `<p>Proje hafızanı ChatGPT, Claude ve Gemini’ye bağla.</p>
        <section><h2>Hesap oluştur</h2>${form("signup", "", "Hesap oluştur")}</section>
        <section><h2>Giriş yap</h2>${form("login", '<label>Hesap anahtarı<input name="key" type="password" required maxlength="47" autocomplete="current-password"></label>', "Giriş yap")}</section>`);
      const list = this.sql.exec("SELECT id, name FROM fk_projects WHERE owner = ? ORDER BY name", owner).toArray();
      return page("Projelerim", `<p>MCP adresi <code>${escapeHTML(this.origin)}/mcp</code></p>
        <p>Her proje için Chrome yayınlama anahtarı ve bağlayıcı onay anahtarı ayrıdır.</p>
        ${list.map(({ id, name }) => `<section><h2>${escapeHTML(name)}</h2>
          <p>Anahtarları yenilersen mevcut bağlayıcı izinleri sona erer.</p>
          ${form("rotate", `<input type="hidden" name="id" value="${id}">`, "Anahtarları yenile")}</section>`).join("")}
        <section><h2>Yeni proje</h2>${form("projects", '<label>Proje adı<input name="name" required maxlength="120"></label>', "Projeyi oluştur")}</section>
        ${form("logout", "", "Çıkış yap")}`);
    }
    if (request.method !== "POST") return page("Sayfa bulunamadı", back, 404);
    if (!sameOriginForm(Object.fromEntries(request.headers), this.origin)) return page("İstek reddedildi", back, 403);
    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/x-www-form-urlencoded") {
      return page("Geçersiz form", back, 415);
    }
    const body = await readBody(request, 2048);
    if (body === null) return page("Form çok büyük", back, 413);
    const fields = new URLSearchParams(body);
    if (path === "/account/signup") {
      if (owner) return page("Zaten giriş yaptın", back, 409);
      if (this.one("SELECT count(*) AS count FROM fk_accounts").count >= accountLimit) {
        return page("Deneme kontenjanı doldu", back, 429);
      }
      const now = Date.now();
      const ip = credentialHash(request.headers.get("cf-connecting-ip") || "local");
      this.sql.exec("DELETE FROM fk_signups WHERE expires <= ?", now);
      if (this.one("SELECT ip FROM fk_signups WHERE ip = ?", ip)) {
        return page("Bu bağlantıdan yeni hesap açmak için bekle", back, 429);
      }
      const key = generateKey("fka_");
      const id = randomUUID();
      this.sql.exec("INSERT INTO fk_signups VALUES (?, ?)", ip, now + 15 * 60 * 1000);
      this.sql.exec("INSERT INTO fk_accounts VALUES (?, ?)", id, credentialHash(key));
      return page("Hesap oluşturuldu", `<p>Bu giriş anahtarı yalnızca şimdi gösterilir. Parola yöneticine kaydet.</p>
        <p><code>${key}</code></p>${back}`, 201, { "Set-Cookie": this.session(id) });
    }
    if (path === "/account/login") {
      const key = fields.get("key")?.trim();
      const account = /^fka_[\w-]{43}$/.test(key) &&
        this.one("SELECT id FROM fk_accounts WHERE access_hash = ?", credentialHash(key));
      return account ? new Response(null, { status: 303, headers: { Location: "/account", "Set-Cookie": this.session(account.id) } }) :
        page("Giriş anahtarı geçersiz", back, 401);
    }
    if (!owner) return page("Önce giriş yap", back, 401);
    if (path === "/account/logout") {
      this.sql.exec("DELETE FROM fk_sessions WHERE owner = ?", owner);
      return new Response(null, { status: 303, headers: {
        Location: "/account", "Set-Cookie": `${cookieName}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
      } });
    }
    if (path !== "/account/projects" && path !== "/account/rotate") return page("Sayfa bulunamadı", back, 404);
    const rotate = path === "/account/rotate";
    const previous = rotate && this.one("SELECT id, name FROM fk_projects WHERE owner = ? AND id = ?", owner, fields.get("id") ?? "");
    if (rotate && !previous) return page("Proje bulunamadı", back, 404);
    const name = previous?.name ?? fields.get("name")?.trim();
    if (!name || name.length > 120) return page("Geçerli bir proje adı gir", back, 400);
    if (!rotate && this.one("SELECT count(*) AS count FROM fk_projects WHERE owner = ?", owner).count >= projectLimit) {
      return page("Proje sınırına ulaştın", back, 429);
    }
    const publish = generateKey("fkp_");
    const approve = generateKey("fko_");
    if (rotate) {
      this.sql.exec("UPDATE fk_projects SET publish_hash = ?, approve_hash = ?, grant_version = grant_version + 1 WHERE id = ? AND owner = ?",
        credentialHash(publish), credentialHash(approve), previous.id, owner);
    } else {
      this.sql.exec("INSERT INTO fk_projects VALUES (?, ?, ?, ?, ?, 1)",
        randomUUID(), owner, name, credentialHash(publish), credentialHash(approve));
    }
    return page(name, `<p>Bu iki anahtar yalnızca şimdi gösterilir.</p>
      <dl><dt>Chrome yayınlama anahtarı</dt><dd><code>${publish}</code></dd>
      <dt>Bağlayıcı onay anahtarı</dt><dd><code>${approve}</code></dd></dl>
      <p>Chrome eklentisindeki HTTPS sunucusu alanına <code>${escapeHTML(this.origin)}</code> yaz.
      ChatGPT, Claude veya Gemini’ye özel MCP bağlayıcısı eklerken <code>${escapeHTML(this.origin)}/mcp</code> kullan.
      Onay anahtarını yalnızca Ferrykeep izin ekranına gir.</p>${back}`, rotate ? 200 : 201);
  }
}
