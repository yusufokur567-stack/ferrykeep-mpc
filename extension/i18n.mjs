function browserI18n() {
  return (globalThis.browser ?? globalThis.chrome)?.i18n;
}

// Pure extension helpers also run in Node-based tests without a browser API.
const standaloneMessages = browserI18n() ? null :
  (await import("./_locales/tr/messages.json", { with: { type: "json" } })).default;

export function message(key, ...values) {
  const substitutions = values.map(String);
  return browserI18n()?.getMessage(key, substitutions) ||
    standaloneMessages?.[key]?.message.replace(/\$arg(\d)\$/g, (_, index) => substitutions[index - 1] ?? "") || key;
}

export class LocalizedError extends Error {
  constructor(key, ...substitutions) {
    super(message(key, ...substitutions));
  }
}

export function localizePopup(document) {
  const language = message("ui_language");
  document.documentElement.lang = language;
  document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  for (const element of document.querySelectorAll("[data-i18n]")) {
    element.textContent = message(element.dataset.i18n);
  }
  for (const element of document.querySelectorAll("[data-i18n-label]")) {
    element.setAttribute("aria-label", message(element.dataset.i18nLabel));
  }
}
