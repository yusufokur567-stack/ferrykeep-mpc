// Chrome serializes this function and runs it in the active tab.
export function readConversation(provider) {
  if (!provider.origins.includes(globalThis.location.origin)) return null;

  const selector = [provider.user, provider.assistant].join(", ");
  const messages = [];
  for (const node of document.querySelectorAll(selector)) {
    // Some layouts mark both the outer bubble and its inner text container.
    if (node.parentElement?.closest(selector)) continue;

    const isUser = node.matches(provider.user);
    const contentSelector = isUser ? provider.userContent : provider.assistantContent;
    const content = node.matches(contentSelector) ? node : node.querySelector(contentSelector) ?? node;
    const text = content.innerText?.trim();
    if (text) messages.push({ role: isUser ? "user" : "assistant", text });
  }
  return { title: document.title, messages };
}
