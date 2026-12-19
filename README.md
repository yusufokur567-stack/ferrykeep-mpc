# Ferrykeep MPC

Carry the latest messages from ChatGPT, Claude, or Gemini into a draft in another assistant. Keep project decisions, next steps, chats, and files in the browser, or publish a project for read-only access over MCP.

**Installation** · [English](#quick-start) · [简体中文](docs/installation.zh-CN.md) · [हिन्दी](docs/installation.hi.md) · [Español](docs/installation.es.md) · [العربية](docs/installation.ar.md)

## Quick start

1. Download the repository from **Code → Download ZIP** and extract it, or clone it with Git.
2. In Chrome, open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select the extracted `extension` folder.
4. Open a conversation, click **Ferrykeep MPC**, and choose a destination. Review the draft and click **Insert draft in the destination conversation**. If the browser blocks insertion, paste the copied draft into the destination.

Local use requires no account or server. The extension follows the browser language in English, Chinese, Hindi, Spanish, Arabic, and Turkish, with English as the fallback.

## Optional shared project memory

For MCP access from the web assistants, deploy the server to an HTTPS address. The example uses a SQLite-backed Durable Object on Cloudflare Workers Free.

1. Install Node.js 22 or newer and run `npm ci`.
2. Copy `wrangler.example.toml` to `wrangler.toml`. Set the Worker name and replace `FERRYKEEP_PUBLIC_ORIGIN` with your exact public HTTPS origin, with no trailing slash.
3. In a private JSON file, set the three deployment secrets below to distinct random values of at least 32 characters. Then deploy the Worker.

   - `FERRYKEEP_MCP_READ_TOKEN`
   - `FERRYKEEP_MCP_PUBLISH_TOKEN`
   - `FERRYKEEP_OAUTH_APPROVAL_KEY`

   ```sh
   npx wrangler login
   npx wrangler deploy --strict --secrets-file /path/to/private/secrets.json
   ```

4. Open `https://YOUR-HOST/account`, create an account, and save the sign-in key. Create a project to get its publishing and connector approval keys.
5. In the extension, select the local project and open **Project memory → Shared MCP memory**. Publish with your server's HTTPS origin and the project's publishing key.
6. Add `https://YOUR-HOST/mcp` as a custom OAuth connector in ChatGPT, Claude, or Gemini. Choose dynamic registration if prompted, then enter the project's approval key on the Ferrykeep consent page.

Each connector grant reads one project. To switch projects, reconnect with the other project's approval key. Rotating a project's keys revokes its existing grants. Custom connector availability depends on the assistant and account. Use the ZIP export to retrieve original attachments.

## License

[MIT](LICENSE)
