import { getCurrentUser } from "@/lib/auth";
import { hiddenFields } from "@/lib/cars/model";
import { orcrPapers, type OrcrFile } from "@/lib/docs/orcr";
import { docsDb } from "@/lib/docsbible/review-server";
import { fullYear } from "@/lib/inventory/year";
import { normalizePlate } from "@/lib/rules/plate";
import { searchTerm } from "@/lib/search";

/** The sidebar's plate search: the cars that match (at most 8) and, when it is one car, the photos of its OR and CR. */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || !user.modules.includes("register")) return new Response("Not allowed", { status: 403 });
  const q = searchTerm(new URL(request.url).searchParams.get("q")), plate = normalizePlate(q);
  if (plate.length < 2) return Response.json({ cars: [], papers: null });
  const db = docsDb();
  const find = (by: "plate" | "words") => {
    let r = db.from("docs_units_current").select("plate_no, plate_display, year_model, make, model_variant, color, body_type, or_expiry");
    if (by === "plate") r = r.ilike("plate_no", `%${plate}%`);
    else for (const w of q.split(" ")) r = r.or(`make.ilike.*${w}*,model_variant.ilike.*${w}*`);
    return r.order("in_stock", { ascending: false }).order("plate_no").limit(8);
  };
  let { data, error } = await find("plate");
  if (!error && !data?.length) ({ data, error } = await find("words")); // no such plate: the car's name
  if (error) return new Response("Could not search", { status: 502 });
  const rows = (data ?? []) as unknown as { plate_no: string; plate_display: string | null; year_model: string | null; make: string | null; model_variant: string | null; color: string | null; body_type: string | null; or_expiry: string | null }[];
  const cars = rows.map((c) => ({ plate: c.plate_no, plateDisplay: c.plate_display ?? c.plate_no, name: [c.year_model ? fullYear(c.year_model) : "", c.make, c.model_variant].filter(Boolean).join(" "), color: c.color ?? "", body: c.body_type ?? "" }));
  const one = rows.length === 1 ? rows[0] : rows.find((c) => c.plate_no === plate);
  if (!one) return Response.json({ cars, papers: null });
  const files = await db.from("folder_files").select("id, stage, archive, doc_types, duplicate_of, copy_chosen, details, created_at").eq("plate_no", one.plate_no);
  if (files.error) return new Response("Could not search", { status: 502 });
  return Response.json({ cars, papers: { plate: one.plate_no, orExpiry: hiddenFields(user.role).has("orExp") ? null : one.or_expiry, files: orcrPapers(files.data as unknown as OrcrFile[]) } }, { headers: { "Cache-Control": "no-store" } });
}
