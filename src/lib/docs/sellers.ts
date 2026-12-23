import "server-only";
import { docsDb } from "@/lib/docsbible/review-server";
import { allRows } from "@/lib/supabase/select-all";
import { noLeadMark } from "./ocr/fields";

// The sellers, for the Buyers & Sellers page (21 Dec 2026): each car's registered owner and what Buying saved about them (the Seller card,
// Add a car's ID). One row per car; the car record is the only place these are kept.

export interface SellerRow { plate: string; car: string; name: string; address: string | null; idType: string | null; idNo: string | null; idExpiry: string | null; contact: string | null; email: string | null; arrived: string | null }

const COLS = "plate_no, year_model, make, model_variant, reg_owner_name, reg_owner_address, seller_id_type, seller_id_no, seller_id_expiry, seller_contact, seller_email, arrival_date";

export async function listSellers(): Promise<SellerRow[]> {
  const { data, error } = await allRows((from, to) => docsDb().from("docs_units_current").select(COLS).not("reg_owner_name", "is", null).order("id").range(from, to));
  if (error) throw new Error(`The sellers could not be read: ${error.message}`);
  const s = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  return ((data ?? []) as Record<string, unknown>[])
    .map((r) => ({
      plate: String(r.plate_no), car: [r.year_model, r.make, r.model_variant].map(s).filter(Boolean).join(" "), name: s(r.reg_owner_name) ?? "", address: s(noLeadMark(s(r.reg_owner_address) ?? "")),
      idType: s(r.seller_id_type), idNo: s(r.seller_id_no), idExpiry: s(r.seller_id_expiry), contact: s(r.seller_contact), email: s(r.seller_email), arrived: s(r.arrival_date),
    }))
    .sort((a, b) => (b.arrived ?? "").localeCompare(a.arrived ?? "") || a.name.localeCompare(b.name));
}
