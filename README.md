# Ferrykeep MPC

Move a conversation between ChatGPT, Claude, and Gemini. The browser extension prepares a draft in the destination and lets you review it before sending. Save project decisions, next steps, conversations, and plain-text files locally, or share a project with your assistants through a private, read-only MCP connection.

**Installation** · [English](#quick-start) · [简体中文](docs/installation.zh-CN.md) · [हिन्दी](docs/installation.hi.md) · [Español](docs/installation.es.md) · [العربية](docs/installation.ar.md)

## Quick start

1. Download the repository from **Code → Download ZIP** and extract it, or clone it with Git.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the extracted `extension` folder.
4. Open a conversation in ChatGPT, Claude, or Gemini. Click **Ferrykeep MPC**, choose a destination, and review the draft before sending.

You can use the extension locally without an account or a server. The extension currently displays Turkish labels. **Proje kaydı** opens project records, **Proje hafızası** opens project memory, and **Ortak MCP hafızası** opens publishing.

## Optional shared project memory

The browser extension and server are included here. To give an assistant access to shared memory, use an HTTPS server you control.

1. Install Node.js 22 or newer and run `npm ci`.
2. Copy `wrangler.example.toml` to `wrangler.toml`. Set the Worker name and replace `FERRYKEEP_PUBLIC_ORIGIN` with your exact public HTTPS origin, with no trailing slash.
3. Create a JSON file outside this repository with these three keys. Each value must be a separate random secret of at least 32 characters. Then sign in to Cloudflare and deploy the Worker.

   - `FERRYKEEP_MCP_READ_TOKEN`
   - `FERRYKEEP_MCP_PUBLISH_TOKEN`
   - `FERRYKEEP_OAUTH_APPROVAL_KEY`

   ```sh
   npx wrangler login
   npx wrangler deploy --strict --secrets-file /path/to/private/secrets.json
   ```

4. Open `https://YOUR-HOST/account`, create your account, and save the sign-in key shown at registration. Create a project and save its publishing and connector approval keys.
5. In the Chrome extension, choose a local project and open **Proje hafızası → Ortak MCP hafızası**. Enter your HTTPS origin and that project's publishing key, then publish.
6. Add `https://YOUR-HOST/mcp` as an OAuth custom connector in ChatGPT, Claude, or Gemini. Use dynamic registration if prompted. Enter the project's approval key on the Ferrykeep consent page. Use a new conversation to ask the assistant for the current decision or a saved file.

The public server code uses SQLite-backed Durable Objects, available on Workers Free. Custom connector availability depends on the assistant and account. A grant reads one project. To change projects, reauthorize the connector with the other project's key. Rotating a project's keys revokes existing connector tokens for that project. MCP returns saved text and file names. The ZIP export contains original attachment bytes.

## License

[MIT](LICENSE)
