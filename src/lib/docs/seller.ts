// The seller on the deed to the buyer and on the seller's sheet: the registered owner named on the CR (the owner, 16 Dec 2026), with the ID of that
// owner (a company's representative's), and the contact and email of the person Buying deals with. Pure: the page loads, this decides.
import { contactOk, CONTACT_ERROR, emailOk } from "@/lib/docsbible/add-unit";
import { isCompanyCase, type CaseType, type Detection } from "./types";
import { noLeadMark } from "./ocr/fields";
import { cleanDetails, type UnitDetails } from "./details";
import { looksLikeCompany, sameName } from "./names";
import { nameOnCard } from "./seller-id";

export interface Seller { name: string; address: string; idType: string; idNo: string; idExpiry: string; contact: string; email: string }
/** The car record's columns the Seller card saves (the name comes from the checked CR only). */
export const SELLER_COLUMN = { address: "reg_owner_address", idType: "seller_id_type", idNo: "seller_id_no", idExpiry: "seller_id_expiry", contact: "seller_contact", email: "seller_email" } as const;
export type SellerKey = keyof typeof SELLER_COLUMN;

const s = (v: string | null | undefined) => (v ?? "").trim();

/** Saved columns win; a blank one takes the papers' reading: the address from the CR, else the owner's ID; the ID line from that ID. */
export function sellerOf(unit: Record<string, string | null | undefined>, ids: { type: string; detection: Detection }[], caseType: CaseType): Seller {
  const whose = isCompanyCase(caseType) ? "representative_id" : "owner_id";
  const id = ids.find((i) => i.type === whose && s(i.detection.documentNumber))?.detection ?? ids.find((i) => i.type === whose)?.detection;
  const col = (k: SellerKey) => s(unit[SELLER_COLUMN[k]]);
  return {
    name: s(unit.reg_owner_name),
    address: noLeadMark(col("address") || (isCompanyCase(caseType) ? "" : s(id?.address))), // a representative's home is not the company's address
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
export function payeeOf(who: WhoAnswers, owner: string, /** who signs for the company that owns it: paid as the company */ rep = ""): string | null {
  const same = (x: string) => x.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return needsPayee(who) && who.payee && same(who.payee) !== same(owner) && !sameName(who.payee, rep) ? who.payee : null;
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

// ---------------- a company's representative (28 Dec 2026) ----------------

/** Who signs for the company: the CR's owner stays exactly as printed, and this name goes beside it on the papers. */
export const REP = { column: "company_rep_name", label: "Representative's full name", max: 160 } as const;
export const cleanRep = (v: string) => s(v).replace(/\s+/g, " ").toUpperCase().slice(0, REP.max);
/** "ABC TRADING CORP., REPRESENTED BY JUAN CRUZ"; the owner alone when nobody is named. */
export const represented = (owner: string, rep: string | null | undefined) => (s(rep) ? [owner, `REPRESENTED BY ${s(rep)}`].filter(Boolean).join(", ") : owner);

// ---------------- the co-owner (28 Dec 2026): a car with two registered owners ----------------

/** The co-owner's columns: the owner's details once more, their name typed (the CR is read as one name). */
export const CO_COLUMN = { name: "co_owner_name", address: "co_owner_address", idType: "co_owner_id_type", idNo: "co_owner_id_no", idExpiry: "co_owner_id_expiry", contact: "co_owner_contact", email: "co_owner_email" } as const;
export type CoKey = keyof typeof CO_COLUMN;
export const CO_KEYS = Object.keys(CO_COLUMN) as CoKey[];
export type CoAnswers = Partial<Record<CoKey, string>>;

/** The car's co-owner, what the seller sent (not saved yet) over the saved details. Null: one owner. */
export function coOwnerOf(unit: Record<string, string | null | undefined>, sent?: CoAnswers | null): Seller | null {
  const co = Object.fromEntries(CO_KEYS.map((k) => [k, s(sent?.[k]) || s(unit[CO_COLUMN[k]])])) as unknown as Seller;
  return co.name ? { ...co, idExpiry: co.idExpiry.slice(0, 10) } : null;
}

/** The co-owner's boxes that were given, as the car record keeps them. The name can be changed, never blanked: the co-owner is removed instead. */
export function checkCo(input: CoAnswers): { ok: true; value: Partial<Record<CoKey, string | null>> } | { ok: false; errors: Partial<Record<CoKey, string>> } {
  const { name, ...rest } = input;
  const checked = checkSeller(rest), typed = s(name).replace(/\s+/g, " ").toUpperCase();
  const wrong = name === undefined ? null : !typed ? "Type the co-owner's full name." : typed.length > NAME.max ? `${NAME.max} characters at most.` : null;
  if (!checked.ok || wrong) return { ok: false, errors: { ...(checked.ok ? {} : checked.errors), ...(wrong ? { name: wrong } : {}) } };
  return { ok: true, value: { ...(name === undefined ? {} : { name: typed }), ...Object.fromEntries(SELLER_KEYS.filter((k) => rest[k] !== undefined).map((k) => [k, checked.value[k]])) } };
}

/** The two owners a CR names on one line ("JUAN CRUZ AND/OR MARIA CRUZ"); the second is blank when it names one, or a company. */
export function ownersOnCr(name: string): [string, string] {
  const parts = looksLikeCompany(name) ? [] : name.split(/\s+(?:AND\s*\/\s*OR|AND|OR)\s+|\s*&\s*/i).map(s);
  return parts.length === 2 && parts.every((p) => p.split(" ").length >= 2) ? [parts[0], parts[1]] : [s(name), ""];
}

/** The names the papers print, the owner then the co-owner (blank: one line holds them all). A CR line that already names both is never printed with the co-owner twice. */
export function vendorNames(owner: string, co: string | null | undefined): [string, string] {
  if (!s(co)) return [owner, ""];
  if (!s(owner)) return [s(co), ""];
  const [a, b] = ownersOnCr(owner);
  if (b) return [nameOnCard(a, co!) ? b : a, s(co)];
  return nameOnCard(owner, co!) ? [owner, ""] : [owner, s(co)];
}
export const bothNames = (owner: string, co: string | null | undefined) => vendorNames(owner, co).filter(Boolean).join(" AND ");
/** One address when they live together (or only one is known). */
export const bothAddresses = (a: string, b: string | null | undefined) => [...new Set([a, s(b)].filter(Boolean))].join(" AND ");

export function sellerWarnings(seller: Seller, today: string, who: WhoAnswers = {}, co: Seller | null = null, /** the company's representative; null: not a company's car */ rep: string | null = null): string[] {
  return [
    ...(rep === "" ? ["No name yet for who signs for the company."] : []),
    ...WHO_KEYS.filter((k) => who[k] === "no").map((k) => WHO[k].no),
    ...(!needsPayee(who) ? [] : [who.payee ? `The payment goes to ${who.payee}.` : "No name yet for the person receiving the payment."]),
    ...(seller.idExpiry && seller.idExpiry < today ? [`The owner's ID expired on ${seller.idExpiry}.`] : []),
    ...(seller.contact ? [] : ["No contact number for the seller yet."]),
    ...(seller.email ? [] : ["No email for the seller yet."]),
    ...(!co ? (ownersOnCr(seller.name)[1] ? ["The CR names two owners: add the co-owner."] : []) : [
      ...(co.idExpiry && co.idExpiry < today ? [`The co-owner's ID expired on ${co.idExpiry}.`] : []),
      ...(co.contact ? [] : ["No contact number for the co-owner yet."]),
      ...(co.email ? [] : ["No email for the co-owner yet."]),
    ]),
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
