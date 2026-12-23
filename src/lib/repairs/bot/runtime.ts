import "server-only";
import { randomBytes } from "node:crypto";
import { manilaToday } from "@/lib/dates";
import { docsDb } from "@/lib/docsbible/review-server";
import { isOpen, isOverdue } from "@/lib/repairs/model";
import { loadRepairs, reportRepairs, updateRepair } from "@/lib/repairs/server";
import { createFlow } from "./flow";
import { readWithModel } from "./llm";
import type { Ports } from "./ports";
import { dbStore } from "./store";
import { sttReady, transcribeAudio } from "./elevenlabs";
import { downloadVoice, repairsGroupId, telegram } from "./telegram";
import type { CarLite } from "./understand";
import { isLang } from "./texts";
import { allRows } from "@/lib/supabase/select-all";

// The real bot: Telegram, the database and the reading model plugged into the flow.

let carCache: { at: number; cars: CarLite[] } | null = null;
async function cars(): Promise<CarLite[]> {
  if (carCache && Date.now() - carCache.at < 60_000) return carCache.cars;
  const { data } = await allRows((from, to) => docsDb().from("docs_units").select("plate_no, plate_display, make, model_variant, year_model, stock_state, in_stock").is("archived_at", null).order("arrival_date", { ascending: false, nullsFirst: false }).order("id").range(from, to));
  const seen = new Set<string>(), out: CarLite[] = [];
  for (const u of data ?? []) {
    const plate = u.plate_no as string;
    if (seen.has(plate)) continue;
    seen.add(plate);
    out.push({ plate, display: ((u.plate_display as string | null) || plate).toUpperCase(), label: [u.make, u.model_variant].filter(Boolean).join(" "), state: (u.stock_state as string | null) ?? null, inStock: u.in_stock === true });
  }
  carCache = { at: Date.now(), cars: out };
  return out;
}

export function realPorts(): Ports {
  const envLang = process.env.REPAIRS_DEFAULT_LANGUAGE;
  return {
    tg: telegram, store: dbStore(), groupChatId: repairsGroupId(), defaultLang: isLang(envLang) ? envLang : "en",
    today: () => manilaToday(),
    newId: () => randomBytes(4).toString("hex"),
    caps: { jobs: Number(process.env.REPAIRS_DAILY_JOB_CAP) || 400, voice: Number(process.env.REPAIRS_DAILY_VOICE_CAP) || 200 },
    read: readWithModel,
    ...(sttReady() ? { transcribe: async (fileId: string) => transcribeAudio(await downloadVoice(fileId)) } : {}),
    cars,
    async vocabulary() {
      const { data } = await docsDb().from("car_repairs").select("supplier, company").not("supplier", "is", null).limit(500);
      const uniq = (k: "supplier" | "company") => [...new Set((data ?? []).map((r) => String(r[k] ?? "").trim()).filter((x) => x && !/^(n\/a|tbc|mad)$/i.test(x)))];
      return { suppliers: uniq("supplier"), companies: uniq("company") };
    },
    async saveReport(d) {
      if (!d.data) return { ok: false, error: "The report is empty." };
      const r = await reportRepairs({
        plate: d.data.plate, vehicle: d.data.vehicle, ym: d.data.year_model, reportId: `R${d.id}`, reportedBy: d.ownerName, reportedTg: d.ownerId, source: "bot", draftId: d.id,
        canDisplay: d.data.display === "yes" ? true : d.data.display === "no" ? false : null,
        items: d.data.items.map((it) => ({ problem: it.problem, reportedOn: it.reported_on, solution: it.solution, supplier: it.supplier, company: it.company, estTimeline: it.est_timeline })),
      }, { name: d.ownerName });
      return r.ok ? { ok: true } : r;
    },
    async openJobs(plate) {
      const today = manilaToday();
      return (await loadRepairs(plate)).filter(isOpen).slice(0, 200).map((r) => ({ jobId: r.id, key: r.key, plate: r.plate, car: [r.ym, r.vehicle ?? r.brand].filter(Boolean).join(" "), problem: r.problem ?? "", supplier: r.supplier ?? "", due: r.dueOn ?? "", overdue: isOverdue(r, today) }));
    },
    async applyUpdates(d, by) {
      const failed = new Map<string, string | null>();
      for (const u of d.update?.updates ?? []) {
        const r = await updateRepair(u.jobId, { status: u.status_change === "done" ? "DONE" : undefined, estTimeline: u.est_timeline || undefined, supplier: u.supplier || undefined, company: u.company || undefined, note: u.note || undefined }, by);
        if (!r.ok) failed.set(u.jobId, r.error);
      }
      return failed;
    },
    async markDone(jobId, by) { return updateRepair(jobId, { status: "DONE" }, by); },
  };
}

export const realFlow = () => createFlow(realPorts());
