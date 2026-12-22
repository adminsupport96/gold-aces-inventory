"use client";

import { TYPE_COLUMN } from "@/lib/docsbible/marks";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronRight, Download, FolderCheck, Loader2, Minus, RefreshCw, ScanText, ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Pill } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import type { Rules } from "@/lib/docs/stage";
import { CASE_LABELS, CHOOSABLE_CASES } from "@/lib/docs/types";
import { saveCellAction } from "../../docs-bible/actions";
import { PaperViewer, typeLabel } from "./paper-viewer";
import { UploadButton } from "./upload-button";
import { useEditConfirm } from "./edit-confirm";
import { readNextAction, rescanAction, setCaseAction, setFileTypesAction, updateRegisterAction } from "../actions";
import { CardIcon } from "./card-icon";
import type { CarViewData, FileView } from "./types";


const SLOT_COLUMN = TYPE_COLUMN;
const REG_CHOICES = ["Yes", "No", "To follow", "N/A"] as const;
const REG_CHIP: Record<string, string> = { "Yes": "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200", "No": "bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200", "To follow": "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200", "N/A": "bg-zinc-100 text-zinc-600 dark:bg-zinc-500/20 dark:text-zinc-300" };

/**
 * The one part that answers "what papers does this car have?": each paper the case needs, whether it is in the folder, a small picture, and a
 * warning if something needs a look. Click a paper to see its photos large, what the bot read, and to correct it. What a person corrects shows
 * here at once, and Car documents says the same thing (or says it differs and offers to update it).
 */
export function PapersCard({ approved = false, data, rules, readOnly = false, confirmEdits = false, register, canEditRegister, differs }: { approved?: boolean; confirmEdits?: boolean; data: CarViewData; rules: Rules; readOnly?: boolean; register: { id: string; values: Record<string, string | null> } | null; canEditRegister: boolean; differs: number | null }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [reading, setReading] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null); // a paper's key, or "file:<id>"
  const { confirm, dialog: confirmDialog } = useEditConfirm(confirmEdits);
  const runNow = (fn: () => Promise<{ ok: boolean; message: string }>) => start(async () => { const r = await fn(); if (r.ok) toast.success(r.message); else toast.error(r.message); router.refresh(); });
  /** A change to a car that is already in Sold asks an Admin first; the buttons that ask on their own use runNow. */
  const run = (fn: () => Promise<{ ok: boolean; message: string }>) => confirm(() => runNow(fn));

  /** Puts the OR and CR that could not be read back in the OCR queue (nothing else is read). */
  async function scan(retryFailed: boolean) {
    setReading("Starting…");
    const r = await readNextAction(data.plate, retryFailed);
    setReading(null);
    if (r.error) toast.error(r.error); else toast.success(r.remaining ? "The OR and CR are being read. You'll check them next." : "Nothing is waiting to be read.");
    router.refresh();
  }

  const chosen = data.caseSource === "manual";
  const choose = (value: string) => run(() => setCaseAction(data.plate, value));
  const byId = new Map(data.files.map((f) => [f.id, f]));
  const used = new Set(data.items.flatMap((i) => i.fileIds));
  const others = data.files.filter((f) => !used.has(f.id));
  const inFolder = data.items.filter((i) => i.stage === "available" && !i.optional && i.present).length, needed = data.items.filter((i) => i.stage === "available" && !i.optional).length;
  const unchecked = !data.scanned || data.pending > 0 || data.scanning;
  const label = reading ?? `Read ${data.failed + data.stuck} again`;
  // the OR and CR waiting for a person to check what was read, and the photos nobody has said anything about yet
  const toCheck = data.files.filter((f) => f.readStatus === "to_check");
  const unnamed = data.files.filter((f) => f.readStatus === "pending" && !f.manual);
  const flagCount = (ids: string[]) => ids.reduce((n, id) => n + (byId.get(id)?.flags.length ?? 0), 0);
  // the IN documents only: the after-sale papers are on the OUT documents tab (one with a warning still shows here, so Buying can settle it)
  const outWarned = data.items.filter((i) => i.stage === "sold" && flagCount(i.fileIds) > 0);
  const groups = [["Papers the car came with", data.items.filter((i) => i.stage === "available")], ...(outWarned.length ? [["OUT documents with a warning", outWarned] as const] : [])] as const;
  const selectedItem = open && !open.startsWith("file:") ? data.items.find((i) => i.key === open) ?? null : null;
  const selectedFiles = selectedItem ? selectedItem.fileIds.map((id) => byId.get(id)).filter((f): f is FileView => !!f) : open?.startsWith("file:") ? [byId.get(open.slice(5))].filter((f): f is FileView => !!f) : [];
  const col = selectedItem ? SLOT_COLUMN[selectedItem.key] : undefined;
  const regValue = col && register ? register.values[col] ?? null : null;

  const row = (key: string, title: string, present: boolean | null, fileIds: string[], state: string) => {
    const warn = flagCount(fileIds);
    return (
      <li key={key}>
        <button type="button" onClick={() => setOpen(key)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5 text-left text-sm hover:bg-muted/50 focus-visible:bg-muted/50">
          <span className={present === null ? "text-muted-foreground" : present ? "text-emerald-700" : unchecked ? "text-muted-foreground" : "text-amber-700"} aria-hidden>{present ? <Check className="size-4" /> : unchecked && !present ? <Minus className="size-4" /> : <X className="size-4" />}</span>
          <span className="min-w-[9rem] flex-1 break-words">{title}</span>
          {warn > 0 && <Pill tone="amber">{warn} to check</Pill>}
          <span className="hidden gap-1 sm:flex">{fileIds.slice(0, 2).map((id) => (
            <span key={id} className="grid size-7 place-items-center overflow-hidden rounded border bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/docs/file/${id}?size=thumb`} alt="" loading="lazy" className="max-h-7 max-w-7 object-contain" style={byId.get(id)?.rotation ? { transform: `rotate(${byId.get(id)!.rotation}deg)` } : undefined} />
            </span>
          ))}</span>
          <span className={present === null ? "text-muted-foreground" : present ? "text-emerald-800 dark:text-emerald-300" : unchecked ? "text-muted-foreground" : "text-amber-800 dark:text-amber-300"}>{state}</span>
          <ChevronRight className="hidden size-4 text-muted-foreground sm:block" aria-hidden />
        </button>
      </li>
    );
  };

  return (
    <Card id="papers">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-3"><CardIcon tint="max-lg:bg-blue-600" phoneOnly><FolderCheck /></CardIcon>IN documents
          <span className="text-sm font-normal text-muted-foreground">{!data.scanned ? "Looking at the folder…" : unchecked ? "Not final until every photo is scanned" : `${inFolder} of ${needed} in the folder`}</span>
          {approved ? <Pill tone="emerald">Approved</Pill> : <Pill tone="zinc">Not approved yet</Pill>}
          <span className="ml-auto flex flex-wrap gap-2 max-lg:grid max-lg:w-full max-lg:grid-cols-2 max-lg:*:px-2">
          {data.files.length > 0 && <DownloadAll files={data.files.map((f) => ({ id: f.id }))} />}
          {!readOnly && <>
            <UploadButton plate={data.plate} className="max-lg:order-first max-lg:col-span-2 max-lg:h-11 max-lg:text-base" />
            <Button size="sm" variant="outline" disabled={busy || !!reading || data.scanning} onClick={() => run(() => rescanAction(data.plate))}><RefreshCw /> Look for new files</Button>
            {data.failed + data.stuck > 0 && <Button size="sm" disabled={busy || !!reading || !rules.scan.allowed} onClick={() => scan(true)}>{reading ? <Loader2 className="animate-spin" /> : <ScanText />}{label}</Button>}
          </>}
          </span>
        </CardTitle>
        {data.lastScan && !data.scanning && <p className="text-xs text-muted-foreground" role="status">Last scan: {new Date(data.lastScan.at).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila" })} · {data.lastScan.photos} {data.lastScan.photos === 1 ? "photo" : "photos"} · {data.lastScan.ok ? `finished${data.lastScan.seconds !== null ? ` in ${data.lastScan.seconds >= 60 ? `${Math.floor(data.lastScan.seconds / 60)} min ${data.lastScan.seconds % 60} s` : `${data.lastScan.seconds} s`}` : ""}` : `failed${data.lastScan.error ? `: ${data.lastScan.error}` : ""}`}</p>}
        {!readOnly && !rules.scan.allowed && rules.scan.reason && data.files.length > 0 && <p className="text-xs text-muted-foreground">{rules.scan.reason}</p>}
      </CardHeader>
      <CardContent className="space-y-4">
        {toCheck.length > 0 && (
          <div className="flex flex-col gap-2 rounded-lg border-2 border-primary/30 bg-primary/5 p-3 text-sm sm:flex-row sm:items-center">
            <p className="flex min-w-0 flex-1 items-start gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden /><span><b className="font-medium">{toCheck.length} {toCheck.length === 1 ? "paper is" : "papers are"} waiting to be checked.</b> Check the details against the {toCheck.length === 1 ? "photo" : "photos"}.</span></p>
            {!readOnly && <Button size="sm" onClick={() => setOpen(`file:${toCheck[0].id}`)}>Check now</Button>}
          </div>
        )}
        {unnamed.length > 0 && !readOnly && (
          <div className="flex flex-col gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950 sm:flex-row sm:items-center dark:bg-amber-500/10 dark:text-amber-100">
            <p className="min-w-0 flex-1"><b className="font-medium">{unnamed.length} new {unnamed.length === 1 ? "photo" : "photos"}</b> came in without a type. Say what each one is.</p>
            <Button size="sm" variant="outline" onClick={() => setOpen(`file:${unnamed[0].id}`)}>Say what it is</Button>
          </div>
        )}
        <div className={`flex flex-col gap-3 rounded-lg p-3 text-sm sm:flex-row sm:flex-wrap sm:items-center ${chosen ? "bg-muted" : "bg-amber-50 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100"}`}>
          <label className="flex items-center gap-2 font-medium max-lg:whitespace-nowrap max-sm:flex-col max-sm:items-stretch">Seller type
            <NativeSelect aria-label="Seller type" className="w-full sm:w-44" value={chosen ? data.caseType : ""} disabled={busy || readOnly} onChange={(e) => choose(e.target.value)}>
              {!chosen && <option value="" disabled>Choose…</option>}
              {(chosen && !CHOOSABLE_CASES.includes(data.caseType) ? [data.caseType, ...CHOOSABLE_CASES] : CHOOSABLE_CASES).map((c) => <option key={c} value={c}>{CASE_LABELS[c]}</option>)}
            </NativeSelect></label>
          <p className="min-w-0 text-xs sm:flex-1">{data.scanned && data.pending === 0 ? <>Suggested: <b>{CASE_LABELS[data.suggestedCase]}</b>: {data.caseReason}</> : "One is suggested once the papers are in."}{!chosen && " It decides which papers the car needs."}</p>
          {!readOnly && data.scanned && data.pending === 0 && (!chosen || data.caseType !== data.suggestedCase) && <Button size="sm" variant="outline" disabled={busy} onClick={() => choose(data.suggestedCase)}>Use {CASE_LABELS[data.suggestedCase]}</Button>}
        </div>
        {data.files.length === 0 && data.items.length === 0 ? <p className="text-sm text-muted-foreground">{data.scanned ? <>No photos in this folder yet. Use <b>Add documents</b>.</> : "Looking at the folder…"}</p> : (
          <>
            {groups.map(([title, list]) => {
              // the papers in come first, each as its own card (never folded away); what is still to add is listed under them (21 Dec 2026)
              const state = (i: (typeof list)[number]) => i.toFollow ? "Photocopy: original to follow" : i.present ? "In the folder" : unchecked ? "Not checked yet" : i.key === "stencil" ? "Optional" : i.optional ? "Not yet" : "Missing";
              const have = list.filter((i) => i.present), missing = list.filter((i) => !i.present);
              return list.length > 0 && (
                <div key={title} className="space-y-3">
                  <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</p>
                  {have.length > 0 && (
                    <ul className="grid gap-2 max-lg:gap-0 max-lg:divide-y sm:max-lg:grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" aria-label={`${title}: in the folder`}>{have.map((i) => {
                      const warn = flagCount(i.fileIds), id = i.fileIds[0];
                      return (
                        <li key={i.key}>
                          <button type="button" onClick={() => setOpen(i.key)} className="flex w-full items-center gap-3 rounded-lg p-2.5 text-left text-sm ring-1 ring-emerald-600/25 hover:bg-muted/50 focus-visible:bg-muted/50 max-lg:px-0 max-lg:ring-0 dark:ring-emerald-400/25">
                            <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded border bg-muted">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              {id ? <img src={`/api/docs/file/${id}?size=thumb`} alt="" loading="lazy" className="max-h-12 max-w-12 object-contain" style={byId.get(id)?.rotation ? { transform: `rotate(${byId.get(id)!.rotation}deg)` } : undefined} /> : <Check className="size-5 text-emerald-700" aria-hidden />}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block break-words font-medium">{i.label}</span>
                              <span className={`flex items-center gap-1 text-xs ${i.toFollow ? "text-amber-800 dark:text-amber-300" : "text-emerald-800 dark:text-emerald-300"}`}><Check className="size-3.5" aria-hidden /> {state(i)}</span>
                            </span>
                            <span className="flex shrink-0 flex-col items-end gap-1">
                              {i.copy && <Pill tone={i.copy === "original" ? "emerald" : "amber"}>{i.copy === "original" ? "Original" : "Photocopy"}</Pill>}
                              {warn > 0 && <Pill tone="amber">{warn} to check</Pill>}
                            </span>
                          </button>
                        </li>
                      );
                    })}</ul>
                  )}
                  {missing.length > 0 ? (
                    <div className="space-y-1.5">
                      <p className="text-xs text-muted-foreground">Still to add ({missing.length})</p>
                      <ul className="divide-y rounded-lg ring-1 ring-foreground/10">{missing.map((i) => row(i.key, i.label, i.present, i.fileIds, state(i)))}</ul>
                    </div>
                  ) : <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200">Every paper is in.</p>}
                </div>
              );
            })}
            {others.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Other photos</p>
                <ul className="divide-y rounded-lg ring-1 ring-foreground/10">{others.map((f) => row(`file:${f.id}`, f.name, null, [f.id], f.readStatus === "pending" && !f.manual ? "Say what this is" : f.readStatus === "pending" || f.readStatus === "reading" ? "Being read…" : f.readStatus === "to_check" ? "Waiting to be checked" : f.readStatus === "failed" ? "Could not read" : f.readStatus === "unreadable" ? "Too unclear" : f.types.length === 0 ? "Nothing recognised" : f.types.map(typeLabel).join(", ")))}</ul>
              </div>
            )}
          </>
        )}
        {register && !readOnly && differs !== null && (
          <p className="flex flex-wrap items-center gap-2 border-t pt-3 text-xs text-muted-foreground">
            {differs === 0 ? "The car record says the same as this checklist." : `The car record differs from this checklist for ${differs} ${differs === 1 ? "paper" : "papers"}.`}
            {differs > 0 && <Button size="xs" variant="outline" disabled={busy || !chosen} onClick={() => run(() => updateRegisterAction(data.plate))}>Update the car record</Button>}
            {differs > 0 && !chosen && <span>(choose the seller type first)</span>}
          </p>
        )}
      </CardContent>

      <PaperViewer
        open={open !== null && (selectedItem !== null || selectedFiles.length > 0)} onOpenChange={(o) => !o && setOpen(null)}
        title={selectedItem ? selectedItem.label : selectedFiles[0]?.name ?? ""}
        description={selectedItem ? (selectedItem.present ? "The photo, what was read, and what you can change." : "This paper is not in the folder yet.") : "The photo and what was read."}
        files={selectedFiles} busy={busy || data.scanning} readOnly={readOnly} run={run} runNow={runNow} replace={readOnly ? undefined : { plate: data.plate, screen: "in" }}
        onSetTypes={(id, types) => run(() => setFileTypesAction(id, types))}
        intro={<>
          {selectedItem && !selectedItem.present && !readOnly && <p className="text-sm text-muted-foreground">Add it with <b>Upload documents</b> at the top of the Papers card. Already in the folder? Change its type in <b>Other photos</b>.</p>}
          {register && col && (
            <div className="space-y-2 rounded-lg bg-muted p-3 text-sm">
              <p className="font-medium">Car documents says</p>
              {canEditRegister
                ? <NativeSelect aria-label={`Car record: ${selectedItem?.label}`} value={regValue ?? ""} disabled={busy} onChange={(e) => run(async () => { const r = await saveCellAction(register.id, col, e.target.value, regValue); return { ok: r.ok, message: r.ok ? "Saved." : r.message ?? "Could not save." }; })}><option value="">(empty)</option>{REG_CHOICES.map((c) => <option key={c} value={c}>{c}</option>)}</NativeSelect>
                : <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${regValue ? REG_CHIP[regValue] : ""}`}>{regValue ?? "(empty)"}</span>}
              {canEditRegister && <p className="text-xs text-muted-foreground">Not coming or not needed? Choose To follow or N/A.</p>}
            </div>
          )}
          {selectedFiles.length === 0 && selectedItem?.present && <p className="text-sm text-muted-foreground">No photo is attached to this paper.</p>}
        </>}
      />
      {confirmDialog}
    </Card>
  );
}

/** Saves every photo of the car, one after the other (the browser may ask once to allow several downloads). */
function DownloadAll({ files }: { files: { id: string }[] }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    for (const f of files) {
      const a = document.createElement("a");
      a.href = `/api/docs/file/${f.id}?download=1`; a.download = ""; document.body.appendChild(a); a.click(); a.remove();
      await new Promise((r) => setTimeout(r, 600));
    }
    setBusy(false);
  };
  return <Button size="sm" variant="outline" disabled={busy} onClick={() => void run()}>{busy ? <Loader2 className="animate-spin" /> : <Download />} Download photos ({files.length})</Button>;
}
