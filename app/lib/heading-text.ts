/** Display-only cleanup. Body, stored messages, URLs and code are untouched. */
export function cleanHeadingText(text: string) {
  if (/(?:https?:\/\/|www\.)\S+$/.test(text.trimEnd())) return text;
  return text.replace(/[。.]+(?=\s*$)/u, "");
}
