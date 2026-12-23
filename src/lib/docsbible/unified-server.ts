import "server-only";
import { cacheLife } from "next/cache";
import { carDataVersion } from "@/lib/cars/read";
import { listCarRows } from "@/lib/docs/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { docsDb } from "./review-server";
import { loadGrid } from "./grid-server";
import type { GridRow } from "./grid";
import { manilaToday } from "@/lib/dates";
import { orStatus } from "./or-expiry";
import { paperProgress, stageOf, type StageFacts, type UnifiedRow } from "./unified";
import { handoffMap, type HandoffInfo } from "@/lib/transfers/handoff";
import { normalizePlate } from "@/lib/rules/plate";
import { allRows } from "@/lib/supabase/select-all";

const FOLDER_KEY: Record<string, StageFacts["folderStatus"]> = { unlinked: "unlinked", unread: "unread", review: "review", missing: "missing", complete: "complete" };

/** The register (400 cars) joined, by plate, with the folders, scans and workflow. Both lists the page needs come from one read. Read again only when something it shows changed. */
export async function loadUnified(): Promise<{ rows: UnifiedRow[]; grid: GridRow[] }> {
  const version = await unifiedVersion();
  return version ? unifiedAt(version) : readUnified();
}
async function unifiedAt(version: string): Promise<{ rows: UnifiedRow[]; grid: GridRow[] }> {
  "use cache";
  cacheLife("max"); // the key changes whenever the data does
  void version; // the cache key
  return readUnified();
}

/**
 * Where everything the list shows stands, in a few one-row reads: the cars' change count (their record, folder, photos, workflow, sale), plus what that
 * count does not follow: the deals and receipts (buyer, receipt made) and the data check (open decisions), and today (the OR status counts days). Null: no cache.
 */
async function unifiedVersion(): Promise<string | null> {
  const db = docsDb();
  const latest = (t: string, c: string) => db.from(t).select(c).order(c, { ascending: false, nullsFirst: false }).limit(1).then((r) => (r.error ? null : String((r.data?.[0] as unknown as Record<string, unknown> | undefined)?.[c] ?? "-")));
  const count = (t: string) => db.from(t).select("id", { count: "exact", head: true }).then((r) => (r.error ? null : r.count ?? 0));
  const parts = await Promise.all([carDataVersion(), count("deals"), latest("deals", "updated_at"), count("receipts"), latest("receipts", "submitted_at"), latest("receipts", "reviewed_at"), latest("receipts", "voided_at"),
    count("docs_review_items"), latest("docs_review_items", "resolved_at")]).catch(() => [null]);
  return parts.some((x) => x === null) ? null : [...parts, manilaToday()].join("|");
}

async function readUnified(): Promise<{ rows: UnifiedRow[]; grid: GridRow[] }> {
  const admin = createAdminClient();
  const [grid, folders, flows, hand] = await Promise.all([
    loadGrid(),
    listCarRows(),
    allRows((from, to) => admin.from("unit_workflow").select("plate_no, docs_approved_at").order("plate_no").range(from, to)),
    handoffMap().catch(() => new Map<string, HandoffInfo>()), // the handoff is kept on the car's sale/transfer record
  ]);
  const flow = new Map((flows.data ?? []).map((f) => [f.plate_no, f]));
  const folder = new Map(folders.map((f) => [f.plate, f]));
  const out: UnifiedRow[] = [];
  const today = manilaToday();
  const seen = new Set<string>();
  const make = (plate: string, g: GridRow | null): UnifiedRow => {
    const f = folder.get(plate) ?? null, w = flow.get(plate) ?? null;
    const v = g?.values ?? {};
    const car = [v.year_model, v.make, v.model_variant, v.color].filter(Boolean).join(" ") || f?.name || (g?.values.plate_display ?? plate);
    const stage = stageOf({ hasFolder: !!f && (f.match !== "none" || f.files > 0), linked: f?.match === "linked", files: f?.files ?? 0, location: f?.location ?? null, folderStatus: f ? FOLDER_KEY[f.status.key] ?? null : null, approved: !!w?.docs_approved_at, handoffAt: hand.get(plate)?.handedOffAt ?? null, returnedAt: hand.get(plate)?.backAt ?? null });
    const caseLabel = v.classification && v.classification !== "Not classified (legacy)" ? v.classification : f?.caseLabel ?? "Not classified";
    return {
      unitId: g?.id ?? null, plate, plateDisplay: (v.plate_display as string | null) ?? f?.plateDisplay ?? plate, car, body: String(v.body_type ?? ""), caseLabel, stage, papers: g ? paperProgress(v) : null,
      flagged: f?.status.key === "review", decisions: g?.decisions ?? 0, files: f?.files ?? 0, location: f?.location ?? null, folder: f && f.match === "linked" ? f.location : "none",
      or: v.stock_state === "Sold" ? { state: "unknown", days: null } : orStatus(v.or_expiry ? String(v.or_expiry).slice(0, 10) : null, today), buyer: f?.buyer ?? null, payment: f?.payment ?? null, complete: g?.complete ?? null,
      year: /^\d{4}/.test(String(v.arrival_date ?? "")) ? String(v.arrival_date).slice(0, 4) : null,
      searchText: `${(v.plate_display as string | null) ?? plate} ${car} ${v.reg_owner_name ?? ""} ${f?.buyer ?? ""} ${f?.deal?.dealNo ?? ""}`.toLowerCase(),
    };
  };
  for (const g of grid) { const plate = normalizePlate(g.values.plate_display); if (!plate || seen.has(plate)) continue; seen.add(plate); out.push(make(plate, g)); }
  for (const f of folders) if (!seen.has(f.plate)) { seen.add(f.plate); out.push(make(f.plate, null)); }
  return { rows: out, grid };
}
