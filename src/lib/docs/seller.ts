// The seller on the deed to the buyer and on the seller's sheet: the registered owner named on the CR (the owner, 16 Dec 2026), with the ID of that
// owner (a company's representative's), and the contact and email of the person Buying deals with. Pure: the page loads, this decides.
import { contactOk, CONTACT_ERROR, emailOk } from "@/lib/docsbible/add-unit";
import type { CaseType, Detection } from "./types";
import { noLeadMark } from "./ocr/fields";
import { cleanDetails, type UnitDetails } from "./details";

export interface Seller { name: string; address: string; idType: string; idNo: string; idExpiry: string; contact: string; email: string }
/** The car record's columns the Seller card saves (the name comes from the checked CR only). */
export const SELLER_COLUMN = { address: "reg_owner_address", idType: "seller_id_type", idNo: "seller_id_no", idExpiry: "seller_id_expiry", contact: "seller_contact", email: "seller_email" } as const;
export type SellerKey = keyof typeof SELLER_COLUMN;

const s = (v: string | null | undefined) => (v ?? "").trim();
const isCompany = (c: CaseType) => c === "company" || c === "company_encumbered";

/** Saved columns win; a blank one takes the papers' reading: the address from the CR, else the owner's ID; the ID line from that ID. */
export function sellerOf(unit: Record<string, string | null | undefined>, ids: { type: string; detection: Detection }[], caseType: CaseType): Seller {
  const whose = isCompany(caseType) ? "representative_id" : "owner_id";
  const id = ids.find((i) => i.type === whose && s(i.detection.documentNumber))?.detection ?? ids.find((i) => i.type === whose)?.detection;
  const col = (k: SellerKey) => s(unit[SELLER_COLUMN[k]]);
  return {
    name: s(unit.reg_owner_name),
    address: noLeadMark(col("address") || s(id?.address)),
    idType: col("idType") || s(id?.idType).toUpperCase(),
    idNo: col("idNo") || s(id?.documentNumber).toUpperCase(),
    idExpiry: col("idExpiry").slice(0, 10) || s(id?.idExpiry),
    contact: col("contact"),
    email: col("email"),
  };
}

/** `saved`: what a person saved (and the CR's checked address): the PDF prints only this. `start`: what the card shows,
 *  the ID's reading offered (unsaved) until the owner's ID is saved once; after that only the saved values, so a cleared box stays cleared. */
export function sellerStart(unit: Record<string, string | null | undefined>, ids: { type: string; detection: Detection }[], caseType: CaseType): { saved: Seller; start: Seller } {
  const saved = sellerOf(unit, [], caseType);
  return { saved, start: saved.idNo ? saved : sellerOf(unit, ids, caseType) };
}

/** What the Seller card's boxes show: what the seller sent (when it is not saved yet) over the saved details or the papers' reading. The deed and
 *  the warnings use it too, so nothing the seller already gave is asked again (19 Dec 2026). */
export function withAnswers(start: Seller, answers: Partial<Record<SellerKey, string>> | null): Seller {
  return { ...start, ...Object.fromEntries(SELLER_KEYS.filter((k) => answers?.[k]).map((k) => [k, answers![k]!])) };
}

/** Who is selling (22 Dec 2026): asked on the seller's form, yes or no; kept on the car record when Buying saves. */
export const WHO = {
  isOwner: { column: "seller_is_owner", question: "Are you the owner of the car?", label: "Seller is the owner", no: "The seller is not the owner of the car." },
  getsPayment: { column: "seller_gets_payment", question: "Are you the one receiving the payment?", label: "Seller receives the payment", no: "Someone else receives the payment." },
} as const;
export type WhoKey = keyof typeof WHO;
export type WhoAnswers = Partial<Record<WhoKey, "yes" | "no">> & { /** who receives the payment, in capitals: asked when `needsPayee` */ payee?: string; /** the seller's own name, in capitals: asked when `needsName` */ name?: string };
export const PAYEE = { column: "seller_payee_name", question: "Full name of the person receiving the payment", label: "Receives the payment", max: 160 } as const;
/** The seller is neither the owner nor the one paid: their own name is asked, no other answer has it (23 Dec 2026). */
export const NAME = { column: "seller_name", question: "Your full name", label: "Name of the seller", max: 160 } as const;
export const needsName = (who: WhoAnswers): boolean => WHO_KEYS.every((k) => who[k] === "no");
/** The seller is not the owner, or someone else is paid: the form asks for the name of who receives the money. */
export const needsPayee = (who: WhoAnswers): boolean => WHO_KEYS.some((k) => who[k] === "no");
export const WHO_KEYS = Object.keys(WHO) as WhoKey[];
/** Whose name the seller's agreement and acknowledgment receipt carry: who receives the money (the owner's rule, 23 Dec 2026), when it is not the registered owner. Null: the owner. */
export function payeeOf(who: WhoAnswers, owner: string): string | null {
  const same = (x: string) => x.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return needsPayee(who) && who.payee && same(who.payee) !== same(owner) ? who.payee : null;
}
/** Who sold the car, for the list of sellers: the owner on the CR, or the person who sold it for them (a son selling his mother's car). Blank: someone else sold it, not named yet. */
export const soldBy = (who: WhoAnswers, owner: string): string => (who.isOwner !== "no" ? owner : (needsName(who) ? who.name : who.payee) ?? "");
export function cleanWho(raw: unknown): WhoAnswers {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const who = Object.fromEntries(WHO_KEYS.filter((k) => r[k] === "yes" || r[k] === "no").map((k) => [k, r[k]])) as WhoAnswers;
  const named = (v: unknown) => (typeof v === "string" ? s(v).replace(/\s+/g, " ").toUpperCase().slice(0, PAYEE.max) : "");
  const payee = named(r.payee), name = named(r.name);
  return { ...who, ...(payee && needsPayee(who) ? { payee } : {}), ...(name && needsName(who) ? { name } : {}) };
}

export function sellerWarnings(seller: Seller, today: string, who: WhoAnswers = {}): string[] {
  return [
    ...WHO_KEYS.filter((k) => who[k] === "no").map((k) => WHO[k].no),
    ...(!needsPayee(who) ? [] : [who.payee ? `The payment goes to ${who.payee}.` : "No name yet for the person receiving the payment."]),
    ...(seller.idExpiry && seller.idExpiry < today ? [`The owner's ID expired on ${seller.idExpiry}.`] : []),
    ...(seller.contact ? [] : ["No contact number for the seller yet."]),
    ...(seller.email ? [] : ["No email for the seller yet."]),
  ];
}

const MAX: Record<SellerKey, number> = { address: 300, idType: 60, idNo: 60, idExpiry: 10, contact: 60, email: 120 };
/** What a person typed on the Seller card, in the form the car record keeps it, or what is wrong with each box. */
export function checkSeller(input: Partial<Record<SellerKey, string>>): { ok: true; value: Record<SellerKey, string | null> } | { ok: false; errors: Partial<Record<SellerKey, string>> } {
  const value = {} as Record<SellerKey, string | null>, errors: Partial<Record<SellerKey, string>> = {};
  for (const k of Object.keys(SELLER_COLUMN) as SellerKey[]) {
    const raw = s(input[k]).replace(/\s+/g, " ");
    const v = !raw ? null : k === "email" ? raw.toLowerCase() : k === "contact" || k === "idExpiry" ? raw : raw.toUpperCase();
    value[k] = v;
    if (v === null) continue;
    if (v.length > MAX[k]) errors[k] = `${MAX[k]} characters at most.`;
    else if (k === "email" && !emailOk(v)) errors.email = "Type an email, like juan@gmail.com.";
    else if (k === "contact" && !contactOk(v)) errors.contact = CONTACT_ERROR;
    else if (k === "idExpiry" && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v)))) errors.idExpiry = "A date like 2028-05-10.";
  }
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

/** Every box the seller's form shows (18 Dec 2026): the seller checks what is known and fills the rest, on Buying's phone or tablet. Never the name
 *  (it comes from the checked CR). */
export const SELLER_KEYS = Object.keys(SELLER_COLUMN) as SellerKey[];

/** The About-the-car answers the seller gives on the seller's form (18 Dec 2026): what only the owner knows. */
export const ABOUT_KEYS = ["casaMaintained", "casaWhen", "casaWhere", "boughtFrom", "note"] as const; // no electric-car questions since 21 Dec 2026
export type AboutKey = (typeof ABOUT_KEYS)[number];
export type AboutAnswers = Partial<Pick<UnitDetails, AboutKey>>;
/** The seller's About-the-car answers, cleaned as the About card cleans them; only what they filled in. */
export function cleanAbout(raw: unknown): AboutAnswers {
  const d = cleanDetails(raw);
  return Object.fromEntries(ABOUT_KEYS.filter((k) => d[k] !== "").map((k) => [k, d[k]])) as AboutAnswers;
}
/** The car's About-the-car answers with the seller's put in (saved with the seller's details). The seller's note is added to the staff's
 *  note, never in its place (the staff's note is never shown on the seller's form). */
export function withAbout(current: UnitDetails, about: AboutAnswers): UnitDetails {
  const note = about.note ? [current.note, `Seller: ${about.note}`].filter(Boolean).join(" | ") : current.note;
  return cleanDetails({ ...current, ...about, note });
}

/** What the seller sent: only the boxes asked, checked as the Seller card checks them; at least one filled unless `needOne` is false. */
export function checkAnswers(asked: SellerKey[], input: unknown, needOne = true): { ok: true; value: Partial<Record<SellerKey, string>> } | { ok: false; errors: Partial<Record<SellerKey, string>> } {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const picked = Object.fromEntries(asked.map((k) => [k, typeof raw[k] === "string" ? raw[k] : ""])) as Partial<Record<SellerKey, string>>;
  const checked = checkSeller(picked);
  if (!checked.ok) return checked;
  const value = Object.fromEntries(asked.filter((k) => checked.value[k]).map((k) => [k, checked.value[k] as string])) as Partial<Record<SellerKey, string>>;
  return Object.keys(value).length || !needOne ? { ok: true, value } : { ok: false, errors: { [asked[0] ?? "email"]: "Fill in at least one box." } };
}
