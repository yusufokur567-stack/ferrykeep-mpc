// This function is also run in the website's isolated extension world.
export function insertDraft(expectedOrigin, selectors, text) {
  if (location.origin !== expectedOrigin) return "wrong-site";
  const editor = [...document.querySelectorAll(selectors)].find((element) =>
    element.getClientRects().length && !element.closest("[inert], [aria-hidden=true]"));
  if (!editor) return "waiting";
  if ((editor.value ?? editor.innerText ?? "").trim()) return "occupied";
  editor.focus();
  if (!document.execCommand("insertText", false, text)) return "failed";
  const actual = editor.value ?? editor.innerText ?? "";
  const comparable = (value) => value.trim().replace(/\s+/gu, " ");
  return comparable(actual) === comparable(text) ? "inserted" : "failed";
}
