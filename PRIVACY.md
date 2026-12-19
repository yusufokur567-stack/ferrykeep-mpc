# Ferrykeep MPC Privacy Policy

Ferrykeep MPC transfers selected conversation context between ChatGPT, Claude, and Gemini and lets users preserve project context. This policy describes the Chrome extension and the optional Ferrykeep-hosted project memory.

## Browser extension

When you open Ferrykeep on a supported chat page, it reads the text of the loaded conversation and its title so it can prepare a preview. If you choose a destination, the extension inserts your draft into that site's text box when permitted. It may copy the draft to your clipboard so you can paste it yourself. You decide whether to send the draft. Once sent, it is subject to the destination provider's privacy policy.

Project records, saved conversation text, and files you add are stored in your browser profile. Exporting writes a copy to your device. You can delete saved memory items in the extension or clear its local storage by uninstalling it.

## Optional shared memory

When you choose to publish a project, the extension sends the project record, saved chat text, file names, and available file text to the HTTPS server you enter. Original attachment bytes stay in local storage and can be included in your local exports. The extension sends the publishing key to that server to authenticate the request. It does not save the publishing key in extension storage.

The Ferrykeep-hosted service stores project snapshots, account and project identifiers, and hashed credentials. It uses a hash of the signup IP address to rate-limit registrations. The service keeps the latest published snapshot until it is replaced or removed. When you approve an MCP connector, it can read the project you authorized. Rotating the project keys revokes the issued grants for that project. If you choose a separately operated server, its operator's privacy policy applies to data sent there.

## Use and contact

Ferrykeep uses this data to provide and secure the requested features. It does not sell user data or use it for advertising. Its use of information received from Chrome APIs follows the Chrome Web Store User Data Policy, including the Limited Use requirements.

For a question or a deletion request concerning a Ferrykeep-hosted project or account, contact the maintainer through the [Ferrykeep MPC repository](https://github.com/yusufokur567-stack/ferrykeep-mpc). Keep personal conversation content and private keys out of public issues.
