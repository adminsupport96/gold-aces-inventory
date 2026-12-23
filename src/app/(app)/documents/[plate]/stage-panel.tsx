"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck, Camera, FolderInput, FolderOutput, Loader2, ScanText } from "lucide-react";
import { toast } from "sonner";
import { AskDialog } from "@/components/shared/ask-dialog";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { Pill } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Rule } from "@/lib/docs/stage";
import { paperOfType } from "@/lib/docs/transfer-papers";
import { approveOutAction, approveTransferAction, clearOutAction, scanStageAction, setFileTypesAction, setStageFileTypeAction, withdrawStageAction } from "../actions";
import { CardIcon } from "./card-icon";
import { AdminFixButton } from "./admin-fix";
import { PaperList, PaperRow } from "./paper-list";
import { PaperViewer } from "./paper-viewer";
import type { FileView } from "./types";
import { useStep } from "./use-step";

export interface StageItem { key: string; label: string; present: boolean; optional?: boolean; files: FileView[]; /** a status beside the line (the deed: notarized or not) */ tag?: { label: string; tone: "emerald" | "amber" | "zinc" };
  /** a paper whose original is wanted (the deed to the buyer): the original is in, or only a photocopy */ copy?: "original" | "photocopy" }

const stamp = (iso: string) => new Date(iso).toLocaleString("en-PH", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Manila" });

export interface StagePanelProps {
  stage: "out" | "transfer";
  title: string;
  plate: string;
  items: StageItem[];
  /** photos that are on no line of the list yet (waiting for the bot, or it could not tell what they are) */
  loose: FileView[];
  pending: number; failed: number; scanning: boolean; botName: string;
  /** OR and CR photos whose reading was cut off: "Read again" puts them back in line */
  stuck: number;
  approval: { at: string; byName: string | null } | null;
  rule: Rule;
  /** the person adds, scans and corrects photos */
  canEdit: boolean;
  /** the person approves (Sales for OUT, Documentation for the transfer; the Admins both) */
  canApprove: boolean;
  isAdmin: boolean;
  /** OUT: the car can be moved to Sold with the approval (its IN documents are approved and it is not in Sold yet) */
  canMoveToSold?: boolean;
  /** OUT: the car is for sale again (neither reserved nor sold), so what is here is an old buyer's */
  notSold?: boolean;
  /** the uploader of this stage (the box where photos are dropped), made by the page; it opens from the Upload documents button, like on the IN documents */
  uploader: React.ReactNode;
  uploadTitle: string; uploadDescription: string;
}

/**
 * The same panel for the OUT documents and for the papers back from the transfer, built like the IN documents: upload, scan by the stage's own bot, a checklist
 * the uploader names, a person who reviews each paper in the same viewer (the photo, the new OR/CR details to check, what can be changed), and one approval.
 */
export function StagePanel(p: StagePanelProps) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const { busy: stepBusy, step, dialog } = useStep();
  const [open, setOpen] = useState<string | null>(null); // an item's key, or "file:<id>"
  const [uploadOpen, setUploadOpen] = useState(false), [clearing, setClearing] = useState(false);
  const have = p.items.filter((i) => i.present && !i.optional).length, needed = p.items.filter((i) => !i.optional).length;
  const unchecked = p.scanning || p.pending > 0;
  const label = `Read ${p.failed + p.stuck} again`; // only a new OR or CR is read (by OCR, then checked by a person)
  const total = p.items.reduce((n, i) => n + i.files.length, 0) + p.loose.length;
  const locked = !!p.approval && !p.isAdmin; // an approved stage is changed by an Admin only
  const readOnly = !p.canEdit || locked;
  const runNow = (fn: () => Promise<{ ok: boolean; message: string }>) => start(async () => { const r = await fn(); if (r.ok) toast.success(r.message); else toast.error(r.message); router.refresh(); });
  const scan = () => runNow(() => scanStageAction(p.plate, p.stage));
  const approve = (moveToo: boolean) => step(moveToo ? "Approve and move to Sold with things still open?" : "Approve with things still open?", (c) => (p.stage === "out" ? approveOutAction(p.plate, c, moveToo) : approveTransferAction(p.plate, c)));

  const byId = new Map([...p.items.flatMap((i) => i.files), ...p.loose].map((f) => [f.id, f]));
  const selectedItem = open && !open.startsWith("file:") ? p.items.find((i) => i.key === open) ?? null : null;
  const selectedFiles = selectedItem ? selectedItem.files : open?.startsWith("file:") ? [byId.get(open.slice(5))].filter((f): f is FileView => !!f) : [];
  // the viewer's "what is this" choice: for OUT it is the document type itself; for the transfer it is the paper (OR, CR, PNP clearance, macro-etching)
  const setTypes = (id: string, types: string[] | null) => runNow(() => {
    if (p.stage === "out") return setFileTypesAction(id, types);
    const paper = types?.map((t) => paperOfType(t)).find(Boolean) ?? "Other";
    return setStageFileTypeAction(id, "transfer", paper);
  });

  return (
    <Card id={`stage-${p.stage}`}>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-3"><CardIcon tint="bg-teal-700"><FolderOutput /></CardIcon>{p.title}
          <span className="text-sm font-normal text-muted-foreground">{unchecked ? "Not final until every photo is read" : `${have} of ${needed} in`}</span>
          {p.approval ? <Pill tone="emerald">Approved</Pill> : <Pill tone="zinc">Not approved yet</Pill>}
          <span className="ml-auto flex flex-wrap gap-2 max-lg:grid max-lg:w-full max-lg:grid-cols-2 max-lg:*:px-2">
            {p.canEdit && !locked && <Button size="sm" className="max-lg:order-first max-lg:col-span-2 max-lg:h-11 max-lg:text-base" onClick={() => setUploadOpen(true)}><Camera /> Upload documents</Button>}
            {p.canEdit && !locked && p.failed + p.stuck > 0 && <Button size="sm" disabled={busy} onClick={scan}>{busy ? <Loader2 className="animate-spin" /> : <ScanText />}{label}</Button>}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {p.notSold && total > 0 && !readOnly && (
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-amber-50 p-3 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
            <p className="min-w-0 flex-1">This car is not reserved or sold. Are these an old buyer&apos;s papers?</p>
            <Button size="sm" variant="outline" onClick={() => setClearing(true)}>Clear them</Button>
            <AskDialog open={clearing} onOpenChange={setClearing} title="Clear the OUT documents?" description="All of them go to the Drive trash for 30 days. The IN documents stay." fields={[]} confirm="Clear them" danger
              onConfirm={async () => { const r = await clearOutAction(p.plate); router.refresh(); if (!r.ok) return r.message; toast.success(r.message); }} />
          </div>
        )}
        {p.approval && <p className="font-medium">Approved by {p.approval.byName ?? "someone"} on {stamp(p.approval.at)} (Manila time).</p>}
        {p.scanning && <p className="rounded-lg bg-muted p-3 text-muted-foreground" role="status">{p.botName} is reading the photos. You don&apos;t need to wait.</p>}
        <PaperList title={p.title} unchecked={unchecked} onOpen={setOpen} items={p.items.map((i) => ({ ...i, state: i.present ? "In" : unchecked ? "Not checked yet" : i.optional ? "Optional" : "Still needed" }))} />
        {p.loose.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Other photos</p>
            <ul className="divide-y rounded-lg ring-1 ring-foreground/10">{p.loose.map((f) => <PaperRow key={f.id} onOpen={setOpen} paper={{ key: `file:${f.id}`, label: f.name, present: null, files: [f], state: f.readStatus === "pending" ? "Not read yet" : f.readStatus === "failed" ? "Could not read" : f.readStatus === "unreadable" ? "Too unclear" : "Say what it is" }} />)}</ul>
          </div>
        )}
        {!p.approval && p.canApprove && total > 0 && (
          <div className="space-y-2 border-t pt-3">
            <div className="flex flex-wrap gap-2">
              {p.canMoveToSold && <Button disabled={stepBusy || !p.rule.allowed} onClick={() => approve(true)}>{stepBusy ? <Loader2 className="animate-spin" /> : <FolderInput />} Approve and move to Sold</Button>}
              <Button variant={p.canMoveToSold ? "outline" : "default"} disabled={stepBusy || (!p.rule.allowed && !(p.rule.adminOverride && p.isAdmin))} onClick={() => approve(false)}>{stepBusy ? <Loader2 className="animate-spin" /> : <BadgeCheck />} {p.canMoveToSold ? "Approve only" : "Approve: all in order"}</Button>
            </div>
            {!p.rule.allowed && p.rule.reason && <p className="text-xs text-muted-foreground">{p.rule.reason}{p.rule.adminOverride && !p.isAdmin ? " Only an Admin can approve before then." : ""}</p>}
            {p.canMoveToSold && p.rule.allowed && <p className="text-xs text-muted-foreground">All papers are in. Approve and move the car to Sold in one go.</p>}
          </div>
        )}
        {p.approval && p.isAdmin && <AdminFixButton plate={p.plate} fix={{ kind: "approval" }} label="Withdraw the approval (Admin)" title="Withdraw the approval?" warning="Goes back to Not approved, so a mistake can be fixed." confirmLabel="Yes, withdraw it" run={() => withdrawStageAction(p.plate, p.stage)} />}
        {dialog}
      </CardContent>
      {p.canEdit && !locked && <ResponsiveDialog open={uploadOpen} onOpenChange={setUploadOpen} size="lg" title={p.uploadTitle} description={p.uploadDescription}>{p.uploader}</ResponsiveDialog>}
      <PaperViewer
        open={open !== null && (selectedItem !== null || selectedFiles.length > 0)} onOpenChange={(o) => !o && setOpen(null)}
        title={selectedItem ? selectedItem.label : selectedFiles[0]?.name ?? ""}
        description={selectedItem ? (selectedItem.present ? "The photo, what was read, and what you can change." : "This paper is not in the list yet.") : "The photo and what was read."}
        files={selectedFiles} busy={busy || p.scanning} readOnly={readOnly} run={runNow} runNow={runNow} onSetTypes={setTypes} replace={p.canEdit && p.stage === "out" ? { plate: p.plate, screen: "out" } : undefined}
        intro={selectedItem && !selectedItem.present && !readOnly ? <div className="space-y-3"><Button size="sm" onClick={() => { setOpen(null); setUploadOpen(true); }}><Camera /> Upload documents</Button>{p.loose.length > 0 && <p className="text-sm text-muted-foreground">Already in the list? Change its type in <b>Other photos</b>.</p>}</div> : undefined}
      />
    </Card>
  );
}
