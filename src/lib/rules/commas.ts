/** A number as people read it, also half typed: "1250000.5" → "1,250,000.5", "1250." → "1,250.". Text with letters in it ("45K", "to follow") is left as it is. */
export function commas(text: string, decimals = 2): string {
  if (/[^\d.,\s₱]/.test(text)) return text;
  const [whole, ...rest] = text.replace(/[^\d.]/g, "").split(".");
  const grouped = whole.replace(/^0+(?=\d)/, "").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return rest.length && decimals ? `${grouped || "0"}.${rest.join("").slice(0, decimals)}` : grouped;
}

/** The box's text with commas while it is typed; the cursor stays after the same digit. `words`: the box may also hold text. Else only digits stay. */
export function typedNumber(el: HTMLInputElement, { decimals = 2, words = false } = {}): string {
  const shown = commas(words ? el.value : el.value.replace(/[^\d.,]/g, ""), decimals);
  const before = el.value.slice(0, el.selectionStart ?? el.value.length);
  if (shown === el.value) return shown;
  const count = before.replace(/[^\d.]/g, "").length;
  requestAnimationFrame(() => { let i = 0; for (let n = 0; i < shown.length && n < count; i++) if (/[\d.]/.test(shown[i])) n++; if (el.value === shown) el.setSelectionRange(i, i); });
  return shown;
}
