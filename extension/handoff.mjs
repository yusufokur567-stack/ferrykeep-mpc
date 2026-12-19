import { message } from "./i18n.mjs";
import { providers } from "./providers.mjs";

const MAX_MESSAGES = 12;
const MAX_CHARACTERS = 24_000;

export function createHandoff(title, messages, provider = "chatgpt") {
  const recent = [];
  let remaining = MAX_CHARACTERS;

  for (const turn of messages.slice(-MAX_MESSAGES).reverse()) {
    const text = turn.text.trim();
    if (!text || !["user", "assistant"].includes(turn.role)) continue;

    if (text.length > remaining) {
      if (recent.length === 0) {
        const marker = message("message_tail") + "\n";
        const ending = text.slice(-(remaining - marker.length)).replace(/^[\uDC00-\uDFFF]/u, "");
        recent.push({ role: turn.role, text: marker + ending });
      }
      break;
    }

    recent.push({ role: turn.role, text });
    remaining -= text.length;
  }

  return {
    version: 1,
    source: { provider, title: title.trim() || message("conversation_title", providers[provider]?.name ?? provider) },
    messages: recent.reverse(),
  };
}

export function formatHandoff(handoff) {
  const assistantName = providers[handoff.source.provider]?.name ?? handoff.source.provider;
  const transcript = handoff.messages.map(({ role, text }) => {
    const speaker = role === "user" ? message("user_speaker") : assistantName;
    return `${speaker}\n${text}`;
  }).join("\n\n");

  return [
    message("handoff_notice"),
    message("source_conversation", assistantName, handoff.source.title),
    transcript,
  ].join("\n\n");
}
