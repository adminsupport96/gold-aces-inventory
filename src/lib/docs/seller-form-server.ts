import "server-only";
import { refreshClientsSheet } from "@/lib/clients/sheet";
import type { Car } from "./car";
import { checkAnswers, checkCo, cleanAbout, cleanWho, CO_KEYS, needsName, needsPayee, ownersOnCr, SELLER_KEYS, type AboutAnswers, type CoAnswers, type CoKey, type SellerKey, type WhoAnswers } from "./seller";
import { loadAbout, loadSeller, saveSeller, saveSellerAnswers } from "./seller-server";

// The seller's form: opened by the seller through their link (`src/app/f/[token]`), or filled in by Buying on the last step of Add a car (28 Dec 2026).

export type SendResult = { ok: true } | { ok: false; message: string; errors?: Partial<Record<SellerKey | "payee" | "name", string>>; coErrors?: Partial<Record<CoKey, string>> };
/** What the form starts with. */
export interface SellerFormStart { owner: string; asked: SellerKey[]; start: Partial<Record<SellerKey, string>>; about: AboutAnswers; who: WhoAnswers; co: CoAnswers | null; /** saved already: only Buying removes them */ coKnown: boolean }

/** The form for a car, or null when the car has no record to save it on. */
export async function sellerFormOf(car: Car): Promise<{ form: SellerFormStart; carLine: string } | null> {
  const [view, about] = await Promise.all([loadSeller(car), loadAbout(car.folder.plate_no)]);
  if (!view.hasRecord) return null;
  const second = ownersOnCr(view.start.name)[1]; // the CR names two owners: the second is offered
  return { // a company's representative is not asked for an address: theirs would replace the company's
    carLine: [view.car.make_type, view.car.plate_no].filter(Boolean).join(" · "),
    form: {
      owner: view.start.name, asked: SELLER_KEYS.filter((k) => k !== "address" || view.rep === null), who: view.who, co: view.co ?? (second ? { name: second } : null), coKnown: !!view.co, start: { ...view.start, ...(view.answers ?? {}) },
      about: { ...about, note: "", ...(view.answers?.about ?? {}) }, // the staff's own note is never shown to the seller
    },
  };
}

/** The answers, checked and kept on the car. `actor`: who of Gold Aces typed them; null: the seller, through the link. Null when the car has no record. */
export async function takeSellerAnswers(plate: string, input: unknown, actor: string | null): Promise<SendResult | null> {
  const about = cleanAbout((input as { about?: unknown } | null)?.about);
  const who = cleanWho((input as { who?: unknown } | null)?.who);
  // the second owner, when the seller says there is one: their name is needed, a box left blank changes nothing
  const rawCo = (input as { co?: unknown } | null)?.co;
  const co = rawCo && typeof rawCo === "object" ? checkCo({ name: "", ...Object.fromEntries(CO_KEYS.map((k) => [k, (rawCo as Record<string, unknown>)[k]]).filter(([, v]) => typeof v === "string" && v.trim())) }) : null;
  const checked = checkAnswers(SELLER_KEYS, input, !co && !Object.keys(about).length && !Object.keys(who).length);
  const payeeMissing = needsPayee(who) && !who.payee, nameMissing = needsName(who) && !who.name;
  if (!checked.ok || payeeMissing || nameMissing || (co && !co.ok)) return { ok: false, message: "Some boxes need a look.", ...(co && !co.ok ? { coErrors: co.errors } : {}), errors: { ...(checked.ok ? {} : checked.errors), ...(payeeMissing ? { payee: "Type the full name of the person receiving the payment." } : {}), ...(nameMissing ? { name: "Type your full name." } : {}) } };
  const kept = await saveSellerAnswers(plate, { ...checked.value, ...(Object.keys(about).length ? { about } : {}), ...(Object.keys(who).length ? { who } : {}), ...(co?.ok ? { co: co.value as CoAnswers } : {}) }, undefined, actor);
  if (!kept) return null;
  // kept above: when this fails, the Seller card saves them the next time it is opened
  const r = await saveSeller(plate, {}, actor).catch((e) => ({ ok: false as const, message: e instanceof Error ? e.message : "unknown" }));
  if (r.ok) { refreshClientsSheet(); return { ok: true }; }
  console.error(`[seller form] not saved: ${r.message}`);
  return actor ? { ok: false, message: `Not saved: ${r.message}` } : { ok: true };
}
