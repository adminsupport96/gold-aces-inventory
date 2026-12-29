import "server-only";
import { docsDb } from "@/lib/docsbible/review-server";
import { allRows } from "@/lib/supabase/select-all";
import { noLeadMark } from "./ocr/fields";
import { bothNames, cleanWho, CO_COLUMN, coOwnerOf, NAME, PAYEE, soldBy, WHO } from "./seller";

// The sellers, for the Buyers & Sellers page (21 Dec 2026): who sold each car (the registered owner, or the person named
// when the seller is not the owner), and what Buying saved about them (the Seller card,
// Add a car's ID). One row per car, and one more for a co-owner; the car record is the only place these are kept.

export interface SellerRow { plate: string; car: string; year: string; /** make and model */ model: string; /** who sold it; blank: someone other than the owner, not named yet */ name: string; /** the registered owner on the CR */ owner: string; address: string | null; idType: string | null; idNo: string | null; idExpiry: string | null; contact: string | null; email: string | null; arrived: string | null }

const COLS = "plate_no, year_model, make, model_variant, reg_owner_name, reg_owner_address, seller_id_type, seller_id_no, seller_id_expiry, seller_contact, seller_email, arrival_date, seller_is_owner, seller_gets_payment, seller_payee_name, seller_name";

export async function listSellers(): Promise<SellerRow[]> {
  // asked on its own: a database without migration 20261228000200 still lists the sellers
  const pairs = await allRows((from, to) => docsDb().from("docs_units_current").select(["plate_no", ...Object.values(CO_COLUMN)].join(", ")).not("co_owner_name", "is", null).order("id").range(from, to));
  const coOf = new Map(((pairs.data ?? []) as unknown as Record<string, string | null>[]).map((r) => [String(r.plate_no), coOwnerOf(r)]));
  const { data, error } = await allRows((from, to) => docsDb().from("docs_units_current").select(COLS).or("reg_owner_name.not.is.null,seller_payee_name.not.is.null,seller_name.not.is.null").order("id").range(from, to));
  if (error) throw new Error(`The sellers could not be read: ${error.message}`);
  const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  return ((data ?? []) as Record<string, unknown>[])
    .map((r) => ({
      plate: String(r.plate_no), car: [r.year_model, r.make, r.model_variant].map(s).filter(Boolean).join(" "), year: s(r.year_model) ?? "", model: [r.make, r.model_variant].map(s).filter(Boolean).join(" "), name: soldBy(cleanWho({ isOwner: r[WHO.isOwner.column], getsPayment: r[WHO.getsPayment.column], payee: r[PAYEE.column], name: r[NAME.column] }), s(r.reg_owner_name) ?? ""), owner: s(r.reg_owner_name) ?? "", address: s(noLeadMark(s(r.reg_owner_address) ?? "")),
      idType: s(r.seller_id_type), idNo: s(r.seller_id_no), idExpiry: s(r.seller_id_expiry), contact: s(r.seller_contact), email: s(r.seller_email), arrived: s(r.arrival_date),
    }))
    .sort((a, b) => (b.arrived ?? "").localeCompare(a.arrived ?? "") || a.name.localeCompare(b.name))
    .flatMap((r) => {
      const co = coOf.get(r.plate);
      if (!co) return [r];
      const owner = bothNames(r.owner, co.name), sold = r.name === r.owner; // someone else sold it: named once, with both owners beside
      return sold ? [{ ...r, owner }, { ...r, name: co.name, owner, address: s(co.address), idType: s(co.idType), idNo: s(co.idNo), idExpiry: s(co.idExpiry), contact: s(co.contact), email: s(co.email) }] : [{ ...r, owner }];
    });
}
