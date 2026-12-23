import { formatPeso, fromCentavos, MAX_CENTAVOS, toCentavos } from "@/lib/rules/money";
import type { MethodRow } from "./types";

// One way the buyer paid: how it is named, described and, for foreign money, turned into pesos. The peso amount is always the real one.

export const CARD = "Card", FOREIGN_CASH = "Foreign cash";

/** Code, name, and roughly how many pesos one is worth. shortcut: rough 2026 values, only used to catch a slipped decimal; correct one if its warning shows on good rates. */
export const CURRENCIES: [code: string, name: string, about: number][] = [
  ["USD", "US dollar", 58], ["JPY", "Japanese yen", 0.38], ["KRW", "Korean won", 0.041], ["CNY", "Chinese yuan", 8.1], ["EUR", "Euro", 66], ["GBP", "British pound", 77],
  ["AUD", "Australian dollar", 38], ["CAD", "Canadian dollar", 42], ["NZD", "New Zealand dollar", 34], ["SGD", "Singapore dollar", 45], ["HKD", "Hong Kong dollar", 7.5], ["TWD", "Taiwan dollar", 1.85],
  ["CHF", "Swiss franc", 71], ["AED", "UAE dirham", 15.8], ["SAR", "Saudi riyal", 15.5], ["QAR", "Qatari riyal", 16],
];

const RATE = /^(\d{1,6}\.?|\d{0,6}\.\d{1,6})$/; // "58", "58.", "58.25" and ".38"
const plain = (t: string | undefined) => (t ?? "").replace(/[\s,]/g, "");

/** Foreign money at a rate (pesos for one) → centavos, to the nearest whole peso so a price can be settled exactly. Null when either is not a good number. */
export function pesosFor(foreign: string | undefined, rate: string | undefined): number | null {
  const cents = toCentavos(plain(foreign)), r = plain(rate);
  if (!cents || !RATE.test(r) || !Number(r)) return null;
  const [whole, dec = ""] = r.split(".");
  // whole numbers all the way: hundredths of the money times millionths of the rate
  const pesos = Number((BigInt(cents) * BigInt(whole + dec.padEnd(6, "0")) + BigInt(50_000_000)) / BigInt(100_000_000));
  return pesos > 0 && pesos * 100 <= MAX_CENTAVOS ? pesos * 100 : null;
}

/** The row with its peso amount worked out again when it was paid in foreign money. */
export function withPesos<T extends MethodRow>(m: T): T {
  if (!m.currency) return m;
  const c = pesosFor(m.foreign, m.rate);
  return { ...m, amount: c === null ? "" : fromCentavos(c) };
}

/** "USD 5,000 at 58.00", or nothing for pesos. */
export function foreignText(m: MethodRow): string {
  if (!m.currency || !toCentavos(plain(m.foreign))) return "";
  const [w, d = ""] = plain(m.rate).split(".");
  return `${m.currency} ${formatPeso(toCentavos(plain(m.foreign))!).replace("₱", "")} at ${w || "0"}.${d.padEnd(2, "0")}`;
}

export const methodLabel = (m: MethodRow) => (m.type === "check" ? "Check" : m.name.trim() || "Other");
export const methodDetail = (m: MethodRow) => (m.type === "check" ? [m.checkNo && `No. ${m.checkNo}`, m.bank, m.branch && `Br. ${m.branch}`] : [foreignText(m), m.bank, m.ref]).filter(Boolean).join(" · ");

/** The rate is less than half or more than double what that money is usually worth: likely a slipped decimal. */
export function rateLooksWrong(m: MethodRow): boolean {
  const about = CURRENCIES.find(([c]) => c === m.currency)?.[2], r = Number(plain(m.rate));
  return !!about && r > 0 && (r < about / 2 || r > about * 2);
}
/** The payments of saved receipts as the form types them, for the new AR of a changed unit: the cash together, every other payment as it was. */
export function paymentsAgain(receipts: { amount: number; snapshot: { cash?: string; methods?: MethodRow[] }; payments: { method: string; label: string; amount: number; reference: string | null; checkNo: string | null; bank: string | null; branch: string | null }[] }[]): { cash: string; methods: MethodRow[] } {
  let cash = 0; const methods: MethodRow[] = [];
  for (const r of receipts) {
    const typed = r.snapshot.methods ?? [], typedCash = toCentavos(r.snapshot.cash ?? "") ?? 0;
    // what was typed keeps the currency and the rate; a receipt corrected afterwards (or with no form) goes by its saved payments
    if (typedCash + typed.reduce((n, m) => n + (toCentavos(m.amount) ?? 0), 0) === r.amount) { cash += typedCash; methods.push(...typed.filter((m) => toCentavos(m.amount))); continue; }
    for (const p of r.payments) {
      if (p.method === "cash") cash += p.amount;
      else methods.push({ type: p.method === "check" ? "check" : "wallet", name: p.method === "check" ? "" : p.label, amount: fromCentavos(p.amount), ref: p.reference ?? "", checkNo: p.checkNo ?? "", bank: p.bank ?? "", branch: p.branch ?? "" });
    }
  }
  return { cash: cash ? fromCentavos(cash) : "", methods };
}
/** A payment saved in foreign money carries it in its label: its pesos come from the rate, so they are not typed over. */
export const isForeignLabel = (label: string) => /\([A-Z]{3} [\d,.]+ at [\d.]+\)$/.test(label);
