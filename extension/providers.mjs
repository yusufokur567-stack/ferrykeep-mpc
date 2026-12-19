export const providers = {
  chatgpt: {
    name: "ChatGPT",
    newChat: "https://chatgpt.com/",
    composer: "#prompt-textarea, [contenteditable=true][data-composer-markdown], [contenteditable=true][data-testid=\"composer-input\"]",
    origins: ["https://chatgpt.com", "https://chat.openai.com"],
    user: '[data-message-author-role="user"], [data-user-message-bubble="true"]',
    assistant: '[data-message-author-role="assistant"], [data-chatgpt-assistant-response]',
    userContent: ".whitespace-pre-wrap",
    assistantContent: ".markdown, [data-response-body]",
  },
  claude: {
    name: "Claude",
    newChat: "https://claude.ai/new",
    composer: ".tiptap[contenteditable=true], .ProseMirror[contenteditable=true]",
    origins: ["https://claude.ai"],
    user: '[data-testid="user-message"], [data-testid="collapsible-user-message-content"]',
    assistant: '[data-testid="assistant-message"], .font-claude-response',
    userContent: '[data-testid="collapsible-user-message-content"], .whitespace-pre-wrap',
    assistantContent: ".font-claude-response, .prose",
  },
  gemini: {
    name: "Gemini",
    newChat: "https://gemini.google.com/app",
    composer: "rich-textarea [contenteditable=true], [contenteditable=true][role=textbox], .ql-editor[contenteditable=true]",
    origins: ["https://gemini.google.com"],
    user: 'user-query, [data-test-id="user-query"]',
    assistant: 'model-response, [data-test-id="model-response"]',
    userContent: ".query-text",
    assistantContent: ".markdown-main-panel, .model-response-text, message-content, [data-model-response-turn-id]",
  },
};

export function providerForOrigin(origin) {
  return Object.keys(providers).find((id) => providers[id].origins.includes(origin));
}
