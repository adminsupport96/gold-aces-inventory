// A new car enters the Docs Bible through the "Add a car" form: its details, then its document photos. Pure rules: what the form asks for
// and how what was typed becomes the register row. The same words and formats the old sheet used (2-digit year, AT/MT, DO/BANK...).
import { checkBody, checkBuyingSource, checkFuel, checkMileage, checkSpareKey, checkTrans } from "@/lib/cars/standards";
import { isBuyingPayment } from "@/lib/cars/buying-payment";
import { parseMoney } from "@/lib/cars/model";
import { isCompanyCase } from "@/lib/docs/types";
import { dateOf, text } from "./normalize";

/** A phone number as the seller gives it (0917 123 4567, +63 917 ...). */
export const contactOk = (v: string) => v.replace(/\D/g, "").length >= 7 && v.length <= 60 && /^[\d\s()+\-/]+$/.test(v);
export const CONTACT_ERROR = "Type a phone number, like 0917 123 4567.";
/** An email, loosely: something@something, 120 at most. */
export const emailOk = (v: string) => v.length <= 120 && /^[^\s@]+@[^\s@]+$/.test(v);

/** What the Add a car form must have besides the details (the DocsBot upload does not ask these): how the car is held, which owner sells it and what
 *  the seller was paid (every role that adds cars sees the buying price: addsCars, seesBuyingPrice).
 *  The seller's contact and email are the seller's to give, on the seller's form (19 Dec 2026): Buying does not know them. */
export function askedOnAddACar(boughtAs: string | undefined, fields: Pick<UnitDetailsInput, "owner_no" | "buying_payment" | "company_rep_name">): Record<string, string> {
  return {
    ...(boughtAs ? {} : { bought_as: "Choose how the car is held: Regular, Encumbered, Company, or Company + financed." }),
    ...(fields.owner_no?.trim() ? {} : { owner_no: "Choose the owner: first, second, third or later." }),
    ...(fields.buying_payment ? {} : { buying_payment: "Choose what the seller was paid: Fully paid, Initial payment or Reserved." }),
    ...(!isCompanyCase(boughtAs) || fields.company_rep_name?.trim() ? {} : { company_rep_name: "Type the full name of who signs for the company." }),
  };
}

export interface UnitDetailsInput {
  make: string; model_variant: string; year_model: string; color: string;
  body_type?: string; trans?: string; fuel?: string; mileage?: string; category?: string; reg_owner_name?: string; buying_source?: string;
  spare_key?: string; cs_no?: string; mo_file?: string; awarded_to?: string; encumbrance?: string; arrival_date?: string;
  /** the seller's contact number; the OR's renewal date (or_expiry, YYYY-MM-DD); the owner number (1 first owner, 2 second...) */
  seller_contact?: string; or_expiry?: string; owner_no?: string;
  /** the seller's email (Add a car asks for it, 16 Dec 2026) */
  seller_email?: string;
  /** the seller's ID (Add a car, 21 Dec 2026): a primary ID of seller-id.ts or one typed under Others, its number, its expiry (YYYY-MM-DD) */
  seller_id_type?: string; seller_id_no?: string; seller_id_expiry?: string;
  /** the owner's address read from the seller's ID (21 Dec 2026): sent only when no checked CR gave one, as the CR's fills only an empty box */
  reg_owner_address?: string;
  /** the second registered owner (28 Dec 2026): undefined when the car has one owner; once added, the name is needed */
  co_owner_name?: string; co_owner_address?: string; co_owner_id_type?: string; co_owner_id_no?: string; co_owner_id_expiry?: string;
  /** who signs for the company that owns the car (28 Dec 2026): sent only when it is under a company */
  company_rep_name?: string;
  /** the buying side's prices, whole pesos: never the selling prices (the caller drops them for a role that may not see them) */
  buying_price?: string; buying_below_price?: string;
  /** whether the seller is fully paid or the car only reserved (buying-payment.ts), kept to the same roles as the prices */
  buying_payment?: string;
}

export const REQUIRED_DETAILS: { key: keyof UnitDetailsInput; label: string }[] = [
  { key: "make", label: "Brand" }, { key: "model_variant", label: "Make" }, { key: "year_model", label: "Model (year)" }, { key: "color", label: "Color" },
  // the PRICELIST section the car goes in (22 Dec 2026); the DocsBot keeps its own list (BOT_REQUIRED)
  { key: "body_type", label: "Body type" },
];
export { BODY_TYPES, BUYING_SOURCES, FUELS, SPARE_KEYS, TRANSMISSIONS } from "@/lib/cars/standards";

const upper = (v: string | undefined, max = 120) => { const t = text(v); return t === null ? null : t.toUpperCase().slice(0, max); };

/** "2019" and "19" both become "19", the way the sheet keeps the year. */
export function yearModel(raw: string): string | null {
  const d = raw.replace(/\D/g, "");
  if (d.length === 2) return d;
  if (d.length === 4 && /^(19|20)\d\d$/.test(d)) return d.slice(2);
  return null;
}

export type CheckedUnit = { ok: true; fields: Record<string, string | null>; prices: { buying_price: number | null; buying_below_price: number | null; buying_payment: string | null } } | { ok: false; errors: Record<string, string> };

/**
 * What the form typed becomes the register row's columns, or the list of what is missing or wrong. Today is the arrival date unless one is typed.
 * `required` is the form's list (plate is checked by the caller). The DocsBot upload asks for the transmission and not the color; the form does not.
 */
export function checkNewUnit(input: UnitDetailsInput, today: string, required: readonly { key: keyof UnitDetailsInput; label: string }[] = REQUIRED_DETAILS): CheckedUnit {
  const errors: Record<string, string> = {};
  for (const r of required) if (text(input[r.key]) === null) errors[r.key] = `Type the ${r.label.toLowerCase()}.`;
  const year = yearModel(input.year_model ?? "");
  if (text(input.year_model) !== null && year === null) errors.year_model = "Type the model year like 2019.";
  const arrival = text(input.arrival_date) === null ? { value: today } : dateOf(input.arrival_date);
  if (!arrival.value) errors.arrival_date = "Type a real date, like 2026-11-18.";
  const body = checkBody(input.body_type), trans = checkTrans(input.trans), fuel = checkFuel(input.fuel), mileage = checkMileage(input.mileage), source = checkBuyingSource(input.buying_source), spare = checkSpareKey(input.spare_key);
  for (const [k, c] of [["body_type", body], ["trans", trans], ["fuel", fuel], ["mileage", mileage], ["buying_source", source], ["spare_key", spare]] as const) if (!c.ok) errors[k] = c.error;
  const contact = text(input.seller_contact);
  if (contact !== null && !contactOk(contact)) errors.seller_contact = CONTACT_ERROR;
  const email = text(input.seller_email)?.toLowerCase() ?? null;
  if (email !== null && !emailOk(email)) errors.seller_email = "Type an email, like juan@gmail.com.";
  const renewal = text(input.or_expiry) === null ? { value: null } : dateOf(input.or_expiry);
  if (text(input.or_expiry) !== null && !renewal.value) errors.or_expiry = "Type a real date, like 2027-05-31.";
  const idExpiry = text(input.seller_id_expiry) === null ? { value: null } : dateOf(input.seller_id_expiry);
  if (text(input.seller_id_expiry) !== null && !idExpiry.value) errors.seller_id_expiry = "Type a real date, like 2031-03-14.";
  const hasCo = input.co_owner_name !== undefined, coName = upper(input.co_owner_name, 160);
  if (hasCo && !coName) errors.co_owner_name = "Type the co-owner's full name, or remove them.";
  const coExpiry = !hasCo || text(input.co_owner_id_expiry) === null ? { value: null } : dateOf(input.co_owner_id_expiry);
  if (hasCo && text(input.co_owner_id_expiry) !== null && !coExpiry.value) errors.co_owner_id_expiry = "Type a real date, like 2031-03-14.";
  const owner = text(input.owner_no);
  if (owner !== null && !/^[1-9]$/.test(owner)) errors.owner_no = "Choose the owner: first, second, third or later.";
  const pesos: Record<string, number | null> = {};
  for (const k of ["buying_price", "buying_below_price"] as const) {
    const typed = text(input[k]);
    pesos[k] = typed === null ? null : parseMoney(typed.replace(/^PHP/i, ""));
    if (typed !== null && (pesos[k] === null || pesos[k]! > 99_999_999)) errors[k] = "Type the amount in whole pesos, like 450,000.";
  }
  const payment = text(input.buying_payment);
  if (payment !== null && !isBuyingPayment(payment)) errors.buying_payment = "Choose Fully paid, Initial payment or Reserved.";
  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    fields: {
      make: upper(input.make), model_variant: upper(input.model_variant, 160), year_model: year, color: upper(input.color), body_type: body.ok ? body.value : null, trans: trans.ok ? trans.value : null, fuel: fuel.ok ? fuel.value : null,
      mileage: mileage.ok ? mileage.value : null, category: upper(input.category) ?? "NORMAL", reg_owner_name: upper(input.reg_owner_name, 160), buying_source: source.ok ? source.value : null,
      spare_key: spare.ok ? spare.value : null, cs_no: upper(input.cs_no, 40), mo_file: upper(input.mo_file), awarded_to: upper(input.awarded_to), encumbrance: upper(input.encumbrance),
      arrival_date: arrival.value, seller_contact: contact, seller_email: email, or_expiry: renewal.value ?? null, owner_no: owner,
      ...(text(input.reg_owner_address) !== null ? { reg_owner_address: upper(input.reg_owner_address, 300) } : {}),
      ...(text(input.seller_id_type) !== null || text(input.seller_id_no) !== null ? { seller_id_type: text(input.seller_id_type)?.slice(0, 60) ?? null, seller_id_no: upper(input.seller_id_no, 60), seller_id_expiry: idExpiry.value ?? null } : {}),
      ...(hasCo ? { co_owner_name: coName, co_owner_address: upper(input.co_owner_address, 300), co_owner_id_type: text(input.co_owner_id_type)?.slice(0, 60) ?? null, co_owner_id_no: upper(input.co_owner_id_no, 60), co_owner_id_expiry: coExpiry.value ?? null } : {}),
      ...(text(input.company_rep_name) !== null ? { company_rep_name: upper(input.company_rep_name, 160) } : {}),
    },
    prices: { buying_price: pesos.buying_price, buying_below_price: pesos.buying_below_price, buying_payment: payment },
  };
}
