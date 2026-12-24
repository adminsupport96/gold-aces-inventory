// The receipt number is given by the app (the owner, 19 Dec 2026): the next number after the highest one used, never below the Admin's starting number.
/** The next receipt number: one more than the highest plain number among `used`, at least `start`. Numbers with letters are ignored. */
export function nextReceiptNo(used: string[], start: number): string {
  const top = used.reduce((m, n) => (/^\d+$/.test(n.trim()) ? Math.max(m, Number(n.trim())) : m), 0);
  return String(Math.max(top + 1, start));
}

/** Saves under `first`; when someone else took that number a moment before (the database refuses it and keeps nothing), again under the next one, five
 *  times at most (24 Dec 2026). Any other refusal comes back at once. */
export async function saveNumbered<R extends { error: { message: string } | null }>(first: string, next: () => Promise<string>, save: (receiptNo: string) => PromiseLike<R>): Promise<R> {
  let r = await save(first);
  for (let tries = 1; tries < 5 && r.error?.message.includes("receipt_no_taken"); tries++) r = await save(await next());
  return r;
}
