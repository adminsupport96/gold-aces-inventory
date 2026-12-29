import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "@/lib/supabase/admin";
import { allRows } from "@/lib/supabase/select-all";
import { checkBuyer, mobileOf, type Buyer, type BuyerInput, type BuyerKey } from "./model";

// The buyers table (migration 20261219000200): written and read with the service key only. Not in the generated types.
const db = () => createAdminClient() as unknown as SupabaseClient;
const COLS = "id, full_name, mobile, email, address, birthday, id_type, id_no, promo_ok, created_at, created_by";
const NOT_READY = "The buyers list is not in the database yet (migration 20261219000200).";
type Row = { id: string; full_name: string; mobile: string; email: string; address: string; birthday: string | null; id_type: string | null; id_no: string | null; promo_ok: boolean; created_at: string; created_by: string | null };
const buyerOf = (r: Row): Buyer => ({ id: r.id, fullName: r.full_name, mobile: r.mobile, email: r.email, address: r.address, birthday: r.birthday, idType: r.id_type, idNo: r.id_no, promoOk: r.promo_ok, createdAt: r.created_at, createdBy: r.created_by });
const friendly = (m: string) => (/buyers/.test(m) && /exist|schema cache|relation/i.test(m) ? NOT_READY : m);

/** New receipt's search: by mobile when digits are typed, else by name. At most 10. */
export async function searchBuyers(q: string): Promise<Buyer[]> {
  const text = q.trim(), digits = text.replace(/\D/g, "");
  if (text.length < 2) return [];
  let query = db().from("buyers").select(COLS).order("full_name").limit(10);
  query = digits.length >= 4 && digits.length === text.replace(/[\s+-]/g, "").length
    ? query.like("mobile", `%${digits.replace(/^63/, "").replace(/^0/, "")}%`)
    : query.ilike("full_name", `%${text.replace(/[%_,()]/g, " ").trim()}%`);
  const { data, error } = await query;
  if (error) throw new Error(friendly(error.message));
  return ((data ?? []) as Row[]).map(buyerOf);
}

export async function buyerByMobile(mobile: string): Promise<Buyer | null> {
  const m = mobileOf(mobile);
  if (!m) return null;
  const { data } = await db().from("buyers").select(COLS).eq("mobile", m).maybeSingle();
  return data ? buyerOf(data as Row) : null;
}

/** The registered buyer with exactly this name (the deed of sale takes their address and ID when the sale has none). */
export async function buyerByName(name: string): Promise<Buyer | null> {
  const n = name.replace(/\s+/g, " ").trim();
  if (!n) return null;
  const { data } = await db().from("buyers").select(COLS).ilike("full_name", n.replace(/[%_]/g, "")).limit(2);
  return data?.length === 1 ? buyerOf(data[0] as Row) : null;
}

export type CreateBuyerResult = { ok: true; buyer: Buyer } | { ok: false; error: string; errors?: Partial<Record<BuyerKey, string>>; existing?: Buyer };

/** Registers a buyer. A mobile number already registered gives that buyer back instead of a second one. */
export async function createBuyer(input: BuyerInput, actorId: string, today: string): Promise<CreateBuyerResult> {
  const c = checkBuyer(input, today);
  if (!c.ok) return { ok: false, error: "Some boxes need a look.", errors: c.errors };
  const v = c.value;
  const had = await buyerByMobile(v.mobile).catch(() => null);
  if (had) return { ok: false, error: `${v.mobile} is already registered to ${had.fullName}.`, existing: had };
  const { data, error } = await db().from("buyers").insert({
    full_name: v.fullName, mobile: v.mobile, email: v.email, address: v.address, birthday: v.birthday || null, id_type: v.idType || null, id_no: v.idNo || null,
    privacy_ok_at: new Date().toISOString(), promo_ok: v.promoOk, created_by: actorId,
  }).select(COLS).single();
  if (error?.code === "23505") { const now = await buyerByMobile(v.mobile); if (now) return { ok: false, error: `${v.mobile} is already registered to ${now.fullName}.`, existing: now }; }
  if (error || !data) return { ok: false, error: error ? friendly(error.message) : "The buyer could not be saved." };
  return { ok: true, buyer: buyerOf(data as Row) };
}

interface DealRow { id: string; deal_no: string; buyer_contact: string | null; created_at: string; status: string; deal_units: { plate_no: string; plate_display: string; make_type: string }[] }
export type BuyerRow = Buyer & { createdByName: string | null; deals: { id: string; dealNo: string; on: string }[]; /** the newest sale that is not cancelled, with its cars */ sold: { on: string; cars: { plate: string; year: string; model: string }[] } | null };

/** The Buyers page: every buyer, newest first, with who registered them and the deals whose contact is their mobile. */
export async function listBuyers(): Promise<BuyerRow[]> {
  const { data, error } = await allRows<Row>((from, to) => db().from("buyers").select(COLS).order("created_at", { ascending: false }).range(from, to));
  if (error) throw new Error(friendly(error.message));
  const buyers = (data ?? []).map(buyerOf);
  const ids = [...new Set(buyers.flatMap((b) => (b.createdBy ? [b.createdBy] : [])))];
  const [{ data: people }, { data: deals }] = await Promise.all([
    ids.length ? db().from("profiles").select("id, full_name").in("id", ids) : Promise.resolve({ data: [] as { id: string; full_name: string | null }[] }),
    allRows<DealRow>((from, to) => db().from("deals").select("id, deal_no, buyer_contact, created_at, status, deal_units(plate_no, plate_display, make_type)").not("buyer_contact", "is", null).order("id").range(from, to)),
  ]);
  const name = new Map((people ?? []).map((p) => [p.id as string, (p.full_name as string | null) ?? null]));
  const years = new Map<string, string>(), sales = (deals ?? []).filter((d) => d.status !== "cancelled" && buyers.some((b) => b.mobile === mobileOf(d.buyer_contact ?? "")));
  const plates = [...new Set(sales.flatMap((d) => d.deal_units.map((u) => u.plate_no)))];
  if (plates.length) for (const u of (await allRows<{ plate_no: string; year_model: string | null }>((from, to) => db().from("docs_units_current").select("plate_no, year_model").in("plate_no", plates).order("id").range(from, to))).data ?? []) years.set(u.plate_no, u.year_model ?? "");
  const soldTo = (mobile: string) => {
    const d = sales.filter((x) => mobileOf(x.buyer_contact ?? "") === mobile).sort((x, y) => y.created_at.localeCompare(x.created_at))[0];
    return d ? { on: d.created_at.slice(0, 10), cars: d.deal_units.map((u) => ({ plate: u.plate_display, year: years.get(u.plate_no) ?? "", model: u.make_type })) } : null;
  };
  const byMobile = new Map<string, { id: string; dealNo: string; on: string }[]>();
  for (const d of deals ?? []) { const m = mobileOf(d.buyer_contact ?? ""); if (m) (byMobile.get(m) ?? byMobile.set(m, []).get(m)!).push({ id: d.id, dealNo: d.deal_no, on: d.created_at.slice(0, 10) }); }
  return buyers.map((b) => ({ ...b, createdByName: b.createdBy ? name.get(b.createdBy) ?? null : null, deals: (byMobile.get(b.mobile) ?? []).sort((x, y) => y.on.localeCompare(x.on)), sold: soldTo(b.mobile) }));
}

/** Is this contact a registered buyer's mobile? Null when it cannot be told (the table is not in the database yet): the receipt is not stopped then. */
export async function isRegisteredBuyer(contact: string): Promise<boolean | null> {
  const m = mobileOf(contact);
  if (!m) return false;
  const { data, error } = await db().from("buyers").select("id").eq("mobile", m).maybeSingle();
  return error ? null : !!data;
}
