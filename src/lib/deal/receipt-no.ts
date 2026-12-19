// The receipt number is given by the app (the owner, 19 Dec 2026): the next number after the highest one used, never below the Admin's starting number.
/** The next receipt number: one more than the highest plain number among `used`, at least `start`. Numbers with letters are ignored. */
export function nextReceiptNo(used: string[], start: number): string {
  const top = used.reduce((m, n) => (/^\d+$/.test(n.trim()) ? Math.max(m, Number(n.trim())) : m), 0);
  return String(Math.max(top + 1, start));
}
