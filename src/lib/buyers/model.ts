// A buyer of Gold Aces, registered once from New receipt (19 Dec 2026). Pure: the form and the server run the same checks.

export const BUYER_ID_TYPES = ["Driver's license", "Passport", "UMID", "PhilSys National ID", "SSS ID", "Postal ID", "Voter's ID", "PRC ID", "TIN ID", "Other"] as const;

export interface BuyerInput { fullName: string; mobile: string; email: string; address: string; birthday: string; idType: string; idNo: string; privacyOk: boolean; promoOk: boolean }
export type BuyerKey = keyof BuyerInput;
export interface Buyer { id: string; fullName: string; mobile: string; email: string; address: string; birthday: string | null; idType: string | null; idNo: string | null; promoOk: boolean; createdAt: string; createdBy: string | null }

export const emptyBuyer = (): BuyerInput => ({ fullName: "", mobile: "", email: "", address: "", birthday: "", idType: "", idNo: "", privacyOk: false, promoOk: false });

/** A Philippine mobile number as stored: 09171234567 (from "0917 123 4567", "+63 917 123 4567", "639171234567"). Null when it is not one. */
export function mobileOf(text: string): string | null {
  let d = text.replace(/\D/g, "");
  if (d.startsWith("63") && d.length === 12) d = "0" + d.slice(2);
  else if (d.startsWith("9") && d.length === 10) d = "0" + d;
  return /^09\d{9}$/.test(d) ? d : null;
}
export const showMobile = (m: string) => (m.length === 11 ? `${m.slice(0, 4)} ${m.slice(4, 7)} ${m.slice(7)}` : m);

const one = (s: string) => s.replace(/\s+/g, " ").trim();

/** The form's checks: the clean value, or a message for each box that needs a look. */
export function checkBuyer(input: BuyerInput, today: string): { ok: true; value: BuyerInput } | { ok: false; errors: Partial<Record<BuyerKey, string>> } {
  const v: BuyerInput = { ...input, fullName: one(input.fullName).toUpperCase(), email: one(input.email).toLowerCase(), address: one(input.address), idType: one(input.idType), idNo: one(input.idNo).toUpperCase(), birthday: input.birthday.trim() };
  const e: Partial<Record<BuyerKey, string>> = {};
  if (v.fullName.split(" ").length < 2 || v.fullName.length > 120) e.fullName = "Your first and last name.";
  const m = mobileOf(input.mobile);
  if (!m) e.mobile = "A mobile number: 11 digits starting with 09."; else v.mobile = m;
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email) || v.email.length > 160) e.email = "An email address, like juan@gmail.com.";
  if (v.address.length < 10 || v.address.length > 300) e.address = "Your complete address: street, barangay, city, province.";
  if (v.birthday && (!/^\d{4}-\d{2}-\d{2}$/.test(v.birthday) || v.birthday >= today || v.birthday < "1900-01-01")) e.birthday = "Your birthday, or leave it blank.";
  if (v.idNo && !v.idType) e.idType = "Which ID is it?";
  if (v.idType && !v.idNo) e.idNo = "The ID's number.";
  if (v.idType.length > 60) e.idType = "Shorter, please.";
  if (v.idNo.length > 60) e.idNo = "Shorter, please.";
  if (!input.privacyOk) e.privacyOk = "Needed to make your receipt.";
  return Object.keys(e).length ? { ok: false, errors: e } : { ok: true, value: v };
}

/** The ID as the deed writes it: "DRIVER'S LICENSE No. G01-12-345678". */
export const buyerIdLine = (b: Pick<Buyer, "idType" | "idNo">) => (b.idType && b.idNo ? `${b.idType.toUpperCase()} No. ${b.idNo}` : "");
