import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, BadgeCheck, History, SearchX, Wrench } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Pill } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageSkeleton } from "@/components/shared/page-skeleton";
import { requireModule } from "@/lib/auth";
import { archiveTotal, type ArchiveFile } from "@/lib/docs/payments";
import { ActivityList } from "./activity-list";
import { loadCarActivity, loadReplacements } from "@/lib/docs/activity";
import { versionsOf } from "@/lib/docs/versions";
import type { ActivityEntry } from "@/lib/docs/activity-text";
import { approvesOut, isAdmin, movesToSold, reportsSold, seesBuyingPrice, seesSales, type Role } from "@/lib/roles";
import { loadStageApprovals } from "@/lib/docs/stage-approval";
import { hasWarning, stageApprovalRule } from "@/lib/docs/stage";
import { getSettings } from "@/lib/data";
import { normalizePlate } from "@/lib/rules/plate";
import { isScanning } from "@/lib/docs/bot-scan";
import { deedTag } from "@/lib/docs/notarized";
import { readingNotes, reviewedOf, rotationOf, detectionsOf, wasEdited } from "@/lib/docs/car";
import { getCarDetail } from "@/lib/docs/data";
import { cleanDetails, missingDetails } from "@/lib/docs/details";
import { deriveStage } from "@/lib/docs/stage";
import { stageInputOf } from "@/lib/docs/stage-server";
import { loadWorkflow } from "@/lib/docs/workflow";
import { handoffOf } from "@/lib/transfers/handoff";
import { TRANSFER_STEPS_SHOWN } from "@/lib/transfers/steps";
import { workLabel } from "@/lib/grokbot/labels";
import { workForPlate } from "@/lib/grokbot/store";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadRegisterRow } from "@/lib/docsbible/grid-server";
import { registerDiff } from "@/lib/docsbible/sync";
import { sheetDetails } from "@/lib/pricelist/mirror";
import { AboutCard } from "./about-card";
import { CardIcon } from "./card-icon";
import { FoldCard, FOLDS } from "./fold-card";
import { FromSheet } from "./from-sheet";
import { CarArt, CarOutline, paintOf } from "../../cars/car-art";
import { StatusDot } from "../../cars/car-record";
import { availabilityOfState } from "@/lib/cars/from-db";
import type { StockState } from "@/lib/cars/state";
import type { Availability } from "@/lib/cars/model";
import { CarLive } from "./car-live";
import { CarTop, FolderBox } from "./car-top";
import { manilaToday } from "@/lib/dates";
import { orStatus } from "@/lib/docsbible/or-expiry";
import { docsDb } from "@/lib/docsbible/review-server";
import { PapersCard } from "./files-card";
import { HandoffCard } from "./handoff-card";
import { loadTransfers } from "@/lib/transfers/server";
import { loadCarFacts, type CarFacts } from "@/lib/cars/car-file";
import { STAGE_LABEL, type Transfer } from "@/lib/transfers/model";
import { Overview } from "./overview";
import { CarTabs } from "./tab-bar";
import { hrefOfAnchor, isTab, tabHint, type CarTab } from "./tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { listCarReceipts } from "@/lib/docs/receipts-drive";
import { ReceiptsCard } from "./receipts-card";
import { RegisterCard } from "./register-card";
import { TransferPapersCard } from "./transfer-papers-card";
import { StagePanel, type StageItem } from "./stage-panel";
import { OutUploader, TransferUploader } from "./stage-uploaders";
import { TRANSFER_PAPERS, transferCounts, transferProgress } from "@/lib/docs/transfer-papers";
import { RemoveCarCard } from "./remove-car-card";
import { SoldCard } from "./sold-card";
import { EarlierArrivals } from "./earlier-arrivals";
import { SheetCard } from "./sheet-card";
import { DeedCard } from "./deed-card";
import { SoldReportCard } from "./sold-report-card";
import { SellerCard } from "./seller-card";
import { AgreementCard, BuyingArCard } from "./buying-ar-card";
import { BoughtPriceCard } from "./bought-price-card";
import { ConcernsCard } from "./concerns-card";
import type { CarViewData, FileView } from "./types";
import { isStuckRead, kindOfFile } from "@/lib/docs/ocr/fields";

export default function CarPage({ params, searchParams }: PageProps<"/documents/[plate]">) {
  return <Suspense fallback={<PageSkeleton />}><Content params={params} searchParams={searchParams} /></Suspense>;
}

const EMPTY_WORKFLOW = { scanNotifiedAt: null, soldReadyNotifiedAt: null, approvedAt: null, approvedByName: null as string | null, marketingNotifiedAt: null, handoffAt: null, handoffNote: null, handoffChecked: [] as string[], handoffReturnedAt: null };

async function Content({ params, searchParams }: { params: PageProps<"/documents/[plate]">["params"]; searchParams: PageProps<"/documents/[plate]">["searchParams"] }) {
  const wanted = (await searchParams).tab;
  const user = await requireModule("register");
  const canAct = user.modules.includes("documents");
  const canUpload = user.modules.includes("upload"); // the OUT documents: Sales, Online Marketing and Documentation add them; Buying only reads them
  const canTransfer = user.modules.includes("transfer"); // the Sale and transfer tab: Documentation and the Admins; everyone else only looks
  const { plate } = await params;
  // Everything that needs only the plate is asked at the same time as the car itself (it used to be one wave after another, about nine of them).
  const key0 = normalizePlate(plate);
  const admin = createAdminClient();
  const [detail, flow, settings, botWork, scanning, lastScanRow, approvals, scanningOut, scanningTransfer, orRow, allTransfers, hand, register, receipts, activity, facts, replacements] = await Promise.all([
    getCarDetail(plate),
    loadWorkflow(key0).catch(() => ({ workflow: EMPTY_WORKFLOW, details: cleanDetails({}), detailsSaved: false })),
    getSettings(), workForPlate(key0).catch(() => []), isScanning(key0).catch(() => false),
    admin.from("grokbot_jobs").select("status, created_at, completed_at, request, error").eq("plate_no", key0).eq("action", "docs_scan").in("status", ["done", "failed"]).order("created_at", { ascending: false }).limit(1).maybeSingle().then((r) => r.data, () => null),
    loadStageApprovals(key0).catch(() => ({ out: null, transfer: null })), isScanning(key0, admin, undefined, "out").catch(() => false), isScanning(key0, admin, undefined, "transfer").catch(() => false),
    docsDb().from("docs_units_current").select("or_expiry").eq("plate_no", key0).maybeSingle(),
    loadTransfers(key0).catch(() => null), // everyone makes the deed (17 Dec 2026); the sale's own tab stays with the roles that see sales
    handoffOf(key0).catch(() => null), // the steps of the transfer are kept on the car's sale record
    loadRegisterRow(key0).catch(() => null), // every tab comes with the page (switching is instant), so the Docs Bible row is always read
    canUpload ? listCarReceipts(key0, { checkDrive: wanted === "receipts" }).catch(() => []) : Promise.resolve([]),
    loadCarActivity(key0).catch(() => [] as ActivityEntry[]),
    loadCarFacts(key0).catch(() => ({ unit: null, repairs: [] } as CarFacts)),
    loadReplacements(key0).catch(() => []),
  ]);
  if (!detail) return <RegisterOnly plate={plate} userId={user.id} role={user.role} modules={user.modules} canAct={canAct} canUpload={canUpload} wanted={wanted} />;
  const { car, deal } = detail;
  const key = car.folder.plate_no;
  const linked = car.folder.match_status === "linked" && !!car.folder.folder_id;
  const stage = deriveStage(stageInputOf(car, flow.workflow, settings, scanning));
  const orDate = orRow.data?.or_expiry ? String(orRow.data.or_expiry).slice(0, 10) : null;

  // each tab shows its own history: the IN documents (and the car as a whole), the OUT documents, the transfer
  const inActivity = activity.filter((a) => a.area === "in" || a.area === null), outActivity = activity.filter((a) => a.area === "out"), transferActivity = activity.filter((a) => a.area === "transfer");
  const recipient = settings.print.transmittalReceiver || "the receiver";
  // who uploaded each photo: the names of the people of the app (a photo that was already in the Drive folder has no uploader)
  const uploaderIds = [...new Set([...car.files, ...car.archive].flatMap((f) => [f.uploaded_by, f.checked_by]).filter((x): x is string => !!x))];
  const { data: uploaders } = uploaderIds.length ? await admin.from("profiles").select("id, full_name").in("id", uploaderIds) : { data: [] };
  const uploaderName = new Map((uploaders ?? []).map((p) => [p.id as string, (p.full_name as string | null) ?? "Someone"]));
  // every IN paper, the notarized closed deed included, is seen and downloaded by everyone (17 Dec 2026)
  const items = car.checklist.items.map((i) => ({ key: i.key, label: i.label, stage: i.stage, present: i.present, fileIds: i.fileIds, optional: !!i.optional, toFollow: !!i.toFollow, copy: i.copy }));
  /** An OR or CR waiting to be checked: what OCR read (details.ocr), for the check form. */
  const checkOf = (f: (typeof car.files)[number]): FileView["check"] => {
    const kind = kindOfFile(f);
    if (!kind || f.read_status !== "to_check") return null;
    const d = (f.details && typeof f.details === "object" && !Array.isArray(f.details) ? f.details : {}) as { ocr?: { values?: Record<string, string>; unsure?: string[]; unavailable?: boolean } };
    return { kind, values: (d.ocr?.values ?? {}) as NonNullable<FileView["check"]>["values"], unsure: (d.ocr?.unsure ?? []) as NonNullable<FileView["check"]>["unsure"], unavailable: !!d.ocr?.unavailable, copy: (f.copy_chosen as "original" | "photocopy" | null) ?? null };
  };
  /** One photo as the viewer shows it: the picture, what the bot saw, and what a person changed (the same for the IN, OUT and transfer papers). */
  const fileView = (f: (typeof car.files)[number]): FileView => {
    const r = car.analysis.files.find((x) => x.id === f.id);
    return {
      id: f.id, uploadedBy: f.uploaded_by ? uploaderName.get(f.uploaded_by) ?? "Someone" : null, addedAt: f.created_at, rotation: rotationOf(f.details), name: f.filename, url: f.drive_url, source: f.source, readStatus: f.read_status, readError: f.read_error, types: f.doc_types, manual: f.doc_types_source === "manual", edited: wasEdited(f.details), reviewed: reviewedOf(f.details),
      flags: f.flags, duplicateOf: r?.duplicateOf ? car.files.find((x) => x.id === r.duplicateOf)?.filename ?? null : null, confidence: f.confidence,
      seen: { detections: detectionsOf(f.details) ?? [], notes: readingNotes(f.details).notes },
      check: checkOf(f), checkedBy: f.read_by === "person" && f.checked_by ? uploaderName.get(f.checked_by) ?? "Someone" : null, checkedAt: f.checked_at,
      differences: r?.differences ?? [], photoNote: f.photo_note,
      copy: r?.originals?.length ? "original" : r?.copies?.length ? "photocopy" : null,
      versions: versionsOf(f.id, { copy: r?.originals?.length ? "original" : r?.copies?.length ? "photocopy" : null, by: f.uploaded_by ? uploaderName.get(f.uploaded_by) ?? "Someone" : null, at: f.created_at }, replacements),
    };
  };
  const data: CarViewData = {
    plate: key, plateDisplay: car.folder.plate_display, name: car.folder.folder_name ?? car.folder.plate_display, location: car.folder.location as "available" | "sold",
    match: car.folder.match_status as "linked" | "none" | "several", folderUrl: car.folder.folder_url, candidates: (car.folder.candidates ?? []) as unknown as { id: string; name: string; url: string; root: string }[],
    caseType: car.caseType, suggestedCase: car.suggestedCase, caseReason: car.caseReason, caseSource: car.folder.case_source as "auto" | "manual",
    deal: deal ? { id: deal.id, dealNo: deal.dealNo, buyerName: deal.buyerName, hasReceipt: deal.hasReceipt } : null,
    items,
    files: car.files.map(fileView),
    botMode: false /* nothing is scanned by a bot any more: the OR and CR are read by OCR and checked by a person */, scanning, orExpiry: orDate, orState: orStatus(orDate, manilaToday()),
    lastScan: lastScanRow ? { at: lastScanRow.completed_at ?? lastScanRow.created_at, seconds: lastScanRow.completed_at ? Math.round((Date.parse(lastScanRow.completed_at) - Date.parse(lastScanRow.created_at)) / 1000) : null, photos: Array.isArray((lastScanRow.request as { files?: unknown[] } | null)?.files) ? ((lastScanRow.request as { files: unknown[] }).files.length) : 0, ok: lastScanRow.status === "done", error: lastScanRow.error } : null,
    botWork: botWork.map((w) => ({ label: workLabel(w.action, w.status, w.position), waiting: w.status === "queued" })),
    scanned: !!car.folder.scanned_at, pending: car.pending, failed: car.files.filter((f) => f.read_status === "failed").length, stuck: car.files.filter((f) => isStuckRead(f)).length, statusLabel: car.status.label, statusKey: car.status.key,
    isAdmin: isAdmin(user.role),
    dealLinks: user.modules.includes("deals"),
  };

  // what is still open when a car is moved to Sold, listed in the confirmation
  const flagged = car.analysis.files.filter(hasWarning).length;
  const openItems = [...items.filter((i) => !i.present && !i.optional).map((i) => i.label), ...(car.pending ? [`${car.pending} photo${car.pending === 1 ? "" : "s"} not read yet`] : []), ...(flagged ? [`${flagged} file${flagged === 1 ? "" : "s"} still to check`] : [])];
  const soldItems = items.filter((i) => i.stage === "sold").map((i) => ({ key: i.key, label: i.label, present: i.present, optional: i.optional }));
  // the app's own printout of the AR (unsigned) saved in the folder: shown beside the signed paper, for Documentation (it does not hold up the car)
  const busy = scanning || data.botWork.length > 0;

  const transfers = seesSales(user.role) ? allTransfers : null;
  const sale = transfers ? saleOf(transfers.transfers) : null;
  const deedSale = transfers ? null : allTransfers ? saleOf(allTransfers.transfers) : null; // the deed for the roles without the Sale and transfer tab
  const archive: ArchiveFile[] = seesSales(user.role) ? car.archive.filter((f) => f.archive === "payment").map((f) => ({ id: f.id, name: f.filename, tag: f.archive_tag ?? "Other", amount: f.archive_amount === null ? null : Number(f.archive_amount), on: f.archive_on, note: f.archive_note, addedAt: f.created_at, by: f.uploaded_by ? uploaderName.get(f.uploaded_by) ?? "Someone" : null, mime: f.mime_type ?? "" })) : [];
  const newOwnerFiles = seesSales(user.role) ? car.archive.filter((f) => f.archive === "transfer").map((f) => ({ id: f.id, name: f.filename, tag: f.archive_tag ?? "Other", addedAt: f.created_at, by: f.uploaded_by ? uploaderName.get(f.uploaded_by) ?? "Someone" : null })) : [];
  const detailsMissing = missingDetails(flow.details).length;
  const soldCar = data.location === "sold" || facts.unit?.stockState === "Sold";
  const handData = { plate: key, location: data.location, soldCar, recipient, at: flow.workflow.handoffAt, note: flow.workflow.handoffNote, checked: flow.workflow.handoffAt || flow.workflow.handoffChecked.length ? flow.workflow.handoffChecked : items.filter((i) => i.present).map((i) => i.key), returnedAt: flow.workflow.handoffReturnedAt, releasedOn: hand?.releasedOn ?? null, deliveredOn: hand?.deliveredOn ?? null, stage: sale?.stage ?? hand?.stage ?? null, transferApproved: !!approvals.transfer,
    items: [...items].map((i) => ({ key: i.key, label: i.label, present: i.present, optional: i.optional })) };
  const before = items.filter((i) => i.stage === "available" && !i.optional);
  const fileOf = new Map(car.files.map((f) => [f.id, f]));
  const buyerName = data.deal?.buyerName ?? sale?.buyer ?? null;
  // the OUT documents and the papers back from the transfer, for the shared panel
  const inApproved = !!flow.workflow.approvedAt || stage.steps.some((s) => s.key === "approve" && s.state === "done"); // approved by itself once every needed paper is in (21 Dec 2026)
  const warned = new Set(car.analysis.files.filter(hasWarning).map((r) => r.id)); // the same count the server uses before an approval
  const outStageItems: StageItem[] = items.filter((i) => i.stage === "sold").map((i) => ({
    key: i.key, label: i.label, present: i.present, files: i.fileIds.map((id) => fileOf.get(id)).filter((f): f is NonNullable<typeof f> => !!f).map(fileView), copy: i.copy,
    // the deed line says whether the deed is notarized
    tag: i.key === "deed_to_buyer" && i.present ? deedTag(i.fileIds.flatMap((id) => detectionsOf(fileOf.get(id)?.details ?? null) ?? []).filter((d) => d.type === "deed_of_sale")) : undefined,
  }));
  const placedOut = new Set(outStageItems.flatMap((i) => i.files.map((f) => f.id)));
  const outLoose = car.files.filter((f) => f.stage === "out" && !placedOut.has(f.id)).map(fileView);
  const outFiles = car.files.filter((f) => f.stage === "out");
  const outCheck = { missing: outStageItems.filter((i) => !i.present && !i.optional).map((i) => i.label), pending: outFiles.filter((f) => f.read_status === "pending").length, failed: outFiles.filter((f) => f.read_status === "failed").length, stuck: outFiles.filter((f) => isStuckRead(f)).length, flagged: outFiles.filter((f) => warned.has(f.id)).length, scanning: scanningOut };
  const transferFiles = car.archive.filter((f) => f.archive === "transfer");
  const transferStageItems: StageItem[] = TRANSFER_PAPERS.map((p) => { const mine = transferFiles.filter((f) => f.archive_tag === p.key && f.read_status !== "pending"); return { key: p.key, label: p.long, present: mine.length > 0, files: mine.map(fileView) }; });
  const transferLoose = transferFiles.filter((f) => f.read_status === "pending" || !TRANSFER_PAPERS.some((p) => p.key === f.archive_tag)).map(fileView);
  const transferCheck = { missing: transferStageItems.filter((i) => !i.present).map((i) => i.key), ...transferCounts(transferFiles), stuck: transferFiles.filter((f) => isStuckRead(f)).length, scanning: scanningTransfer };
  // what each person does next on this car
  const inNext = linked ? { anchor: stage.next.anchor, title: stage.next.title } : { anchor: "folder", title: "Add the car's documents" };
  // from the OUT checklist itself (the buyer's ID, the deed, the AR): the sale record comes later from the passbook, and is shown as a note, not as a step
  const outToGo = outCheck.missing.length;
  const outNext = linked && transfers ? (outToGo ? { anchor: "sold-upload", title: `Upload the OUT documents (${outToGo} to go)` } : !approvals.out && approvesOut(user.role) && outFiles.length ? { anchor: "sold-upload", title: "Approve the OUT documents" } : null) : null;
  const next = canAct ? inNext : canUpload ? outNext : null;
  const who = { editsIn: canAct, editsOut: canUpload, seesSales: !!transfers, editsTransfer: canTransfer, receiver: recipient };
  const panels: Panel[] = [
    { key: "overview", label: "Overview", node: (
      <div className="space-y-4">
        {!canAct && <YourPart hint={tabHint("overview", who)} />}
        <Overview buyerPapers={transferProgress(newOwnerFiles.map((f) => f.tag))} data={data} facts={facts} sale={sale} steps={hand ? { ...hand, stage: sale?.stage ?? hand.stage } : sale ? { handedOffAt: null, backAt: null, releasedOn: null, deliveredOn: null, stage: sale.stage } : null} approval={{ at: flow.workflow.approvedAt, by: flow.workflow.approvedByName }} payments={seesSales(user.role) ? { count: archive.length, total: archiveTotal(archive) } : null} canSale={!!transfers} detailsMissing={detailsMissing} carDescription={null} />
        <Suspense fallback={null}><EarlierArrivals plate={key} seesSales={seesSales(user.role)} /></Suspense>
        {deedSale && <Suspense fallback={null}><DeedCard car={car} sale={deedSale} /></Suspense>}
        {reportsSold(user.role) && !transfers && <Suspense fallback={null}><SoldReportCard plate={key} me={{ id: user.id, role: user.role }} /></Suspense>}
      </div>) },
    { key: "documents", label: "IN documents", badge: linked ? `${before.filter((i) => i.present).length}/${before.length}` : null, tone: linked && before.some((i) => !i.present) ? "amber" : "emerald", node: linked ? (
      <div className={FOLDS}>
        <PapersCard approved={inApproved} data={data} rules={stage.rules} readOnly={!canAct} confirmEdits={data.isAdmin && data.location === "sold"} register={register ? { id: register.id, values: register.values } : null} canEditRegister={canAct} differs={register && car.folder.case_source === "manual" ? registerDiff(car, register.values) : null} />
        <Suspense fallback={null}><ConcernsCard plate={key} role={user.role} /></Suspense>
        <Suspense fallback={null}><SheetCard car={car} canAct={canAct} /></Suspense>
        {canAct && seesBuyingPrice(user.role) && <Suspense fallback={null}><BoughtPriceCard plate={key} /></Suspense>}
        {canAct && <Suspense fallback={null}><SellerCard car={car} readOnly={false} /></Suspense>}
        {canAct && <Suspense fallback={null}><BuyingArCard car={car} /></Suspense>}
        {canAct && seesBuyingPrice(user.role) && <Suspense fallback={null}><AgreementCard car={car} /></Suspense>}
        <FoldCard id="approval" icon={<BadgeCheck />} tint="bg-green-700" title="Approval" end={inApproved ? <Pill tone="emerald">Approved</Pill> : <Pill tone="zinc">Not approved yet</Pill>}><CardContent className="space-y-3 text-sm"><p className="text-muted-foreground">{inApproved ? (flow.workflow.approvedByName ? `Approved by ${flow.workflow.approvedByName}.` : "Every needed paper is in.") : "Approval is automatic once every needed paper is in."}</p><div className="space-y-1 border-t pt-3"><p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Activity on this car</p><ActivityList entries={inActivity} /></div></CardContent></FoldCard>
      </div>) : <NoFolder data={data} canAct={canAct} /> },
    ...((transfers || canUpload) && linked ? [{ key: "payments" as CarTab, label: "OUT documents", badge: `${outStageItems.filter((i) => i.present).length}/${outStageItems.filter((i) => !i.optional).length}`, tone: (outToGo ? "amber" : "emerald") as Tone2, node: (
      <div className="space-y-3">
        {buyerName && transfers && <p className="text-sm text-muted-foreground">Buyer <b className="text-foreground">{buyerName}</b>.</p>}
        {transfers && !sale && <p className="text-sm text-muted-foreground">Not in the passbook yet. The sale shows here once it is.</p>}
        <StagePanel stage="out" title="OUT documents" plate={key} items={outStageItems} loose={outLoose}
          pending={outCheck.pending} failed={outCheck.failed} stuck={outCheck.stuck} scanning={scanningOut} botName="The OUT scanner" approval={approvals.out} rule={stageApprovalRule(outCheck)} canEdit={canUpload} canApprove={approvesOut(user.role)} isAdmin={data.isAdmin}
          canMoveToSold={!soldCar && stage.rules.moveToSold.allowed && approvesOut(user.role)} uploadTitle="Upload the OUT documents" uploadDescription="The buyer's ID, the signed deed and the physical AR. One photo per paper, in any order." uploader={<OutUploader plate={key} />} />
        <div className={FOLDS}>
          {movesToSold(user.role) && <SoldCard plate={key} location={data.location} items={soldItems} rule={stage.rules.moveToSold} isAdmin={data.isAdmin} openItems={openItems} />}
          <FoldCard id="out-activity" icon={<History />} tint="bg-stone-600" title="Activity on the OUT documents"><CardContent><ActivityList entries={outActivity} /></CardContent></FoldCard>
        </div>
      </div>) }] : []),
    ...(transfers ? [{ key: "sale" as CarTab, label: "Sale and transfer", badge: TRANSFER_STEPS_SHOWN && sale ? STAGE_LABEL[sale.stage].split(" (")[0].split(",")[0].replace("In process at LTO", "In process") : null, tone: (sale?.flags.length ? "amber" : "zinc") as Tone2, node: (
      <div className="space-y-3">
        {reportsSold(user.role) && <Suspense fallback={null}><SoldReportCard plate={key} me={{ id: user.id, role: user.role }} /></Suspense>}
        {TRANSFER_STEPS_SHOWN && <HandoffCard isAdmin={data.isAdmin} canEdit={canTransfer} rules={stage.rules} data={handData} />}
        <Suspense fallback={null}><DeedCard car={car} sale={sale} /></Suspense>
        {!TRANSFER_STEPS_SHOWN ? null : data.botMode && linked ? (
          <StagePanel stage="transfer" title="Papers back from the transfer" plate={key} items={transferStageItems} loose={transferLoose}
            pending={transferCheck.pending} failed={transferCheck.failed} stuck={transferCheck.stuck} scanning={scanningTransfer} botName="The transfer scanner" approval={approvals.transfer} rule={stageApprovalRule(transferCheck)} canEdit={canTransfer} canApprove={canTransfer} isAdmin={data.isAdmin} uploadTitle="Upload the papers back from the transfer" uploadDescription="The new OR, the new CR, the PNP clearance and the macro-etching, in any order." uploader={<TransferUploader plate={key} />} />
        ) : (
          <TransferPapersCard plate={key} files={newOwnerFiles} canEdit={canTransfer} isAdmin={data.isAdmin} folderLinked={linked} backAtMad={!!flow.workflow.handoffReturnedAt} receiver={recipient} />
        )}
        {TRANSFER_STEPS_SHOWN && <Card id="transfer-activity"><CardHeader><CardTitle>Activity on the transfer</CardTitle></CardHeader><CardContent><ActivityList entries={transferActivity} /></CardContent></Card>}
      </div>) }] : []),
    ...(canUpload && (receipts.length > 0 || data.deal) ? [{ key: "receipts" as CarTab, label: "Receipts", badge: receipts.length ? String(receipts.length) : null, tone: "zinc" as Tone2, node: wanted !== "receipts" ? null /* it asks Drive: built only when opened, as a real link */ : (
      <div className="space-y-3">
        {receipts.length > 0 ? <ReceiptsCard plate={key} receipts={receipts} /> : <Empty>No receipts for this car yet.</Empty>}
        {data.deal && <Card><CardContent className="pt-4 text-sm">Deal <b>{data.deal.dealNo}</b> · {data.deal.buyerName}.{data.dealLinks && <> <Link href={`/deals/${data.deal.id}`} className="underline underline-offset-2">Open the deal</Link> for the money, the receipts and the payments.</>}</CardContent></Card>}
      </div>) }] : []),
    { key: "details", label: "Details", badge: detailsMissing ? String(detailsMissing) : null, tone: "amber", node: (
      <div className="space-y-3">
        <AboutCard plate={key} details={flow.details} missing={missingDetails(flow.details)} readOnly={!canAct} confirmEdits={data.isAdmin && data.location === "sold"} />
        <RepairsCard repairs={facts.repairs} />
        <RegisterCard plate={key} row={register} role={user.role} canAct={canAct} confirmEdits={data.isAdmin && data.location === "sold"} />
        {data.isAdmin && <RemoveCarCard plate={key} name={data.name} />}
      </div>) },
  ];
  return <Shell data={data} who={who} linked={linked} busy={busy} canSync={canAct} next={next} panels={panels} wanted={wanted} look={lookOf(register?.values, facts, user.modules.includes("new"))} />;
}

type Tone2 = "amber" | "emerald" | "zinc";
interface Panel { key: CarTab; label: string; badge?: string | null; tone?: Tone2; node: React.ReactNode | null }

/** The latest sale of the car that is not cancelled (the page lists them newest first). */
function saleOf(list: Transfer[]): Transfer | null { return list.find((t) => t.stage !== "cancelled") ?? null; }

/** The Documents tab of a car with no single folder in Drive yet: the way to find or make it. */
function NoFolder({ data, canAct }: { data: CarViewData; canAct: boolean }) {
  return <div className="space-y-4"><Empty>No Drive folder yet, so there are no papers to check. {canAct ? "Add documents or link its folder below." : "Documentation adds them."}</Empty><FolderBox data={data} readOnly={!canAct} /></div>;
}

const Empty = ({ children }: { children: React.ReactNode }) => <Card><CardContent className="pt-4 text-sm text-muted-foreground">{children}</CardContent></Card>;

type Who = { editsIn: boolean; editsOut: boolean; seesSales: boolean; editsTransfer: boolean };

/** For the people who do not act on the IN documents: what this page is for them, and their next step (if there is one). */
function YourPart({ hint }: { hint: string }) {
  return <Card size="sm"><CardContent className="text-sm text-muted-foreground">{hint}</CardContent></Card>;
}

/** One page for the car: its name and status, what to do next, and the tabs (all sent with the page and switched in the browser; the address says which is open). */
function Shell({ data, who, linked, busy, canSync, next, panels, wanted, look }: { look: Look; data: CarViewData; who: Who; linked: boolean; busy: boolean; canSync: boolean; next: { anchor: string | null; title: string } | null; panels: Panel[]; wanted: string | string[] | undefined }) {
  const active = (isTab(wanted) && panels.some((p) => p.key === wanted) ? wanted : "overview") as CarTab;
  const { availability, color } = look;
  return (
    <div className="space-y-4">
      <div className="lg:flex lg:items-center lg:gap-6">
        <div className="grid h-32 w-40 shrink-0 place-items-center rounded-2xl bg-muted max-lg:hidden xl:w-52"><CarOutline thin body={look.body} className="w-32 xl:w-40" /></div>
        <div className="min-w-0 flex-1 space-y-4 lg:space-y-3">
          <PageHeader title={<CarName data={data} look={look} />} description={<span className="flex flex-wrap items-center gap-x-4 gap-y-1"><span>Plate {data.plateDisplay}</span>
            {color && <span className="flex items-center gap-1.5 max-lg:hidden"><span className="size-2.5 rounded-full ring-1 ring-foreground/20" style={{ background: paintOf(color) }} aria-hidden />{color}</span>}
            {availability && <StatusDot of={availability} className="text-foreground max-lg:hidden" />}</span>} actions={next ? <Button className="max-lg:h-12 max-lg:w-full max-lg:text-base" nativeButton={false} render={<Link href={hrefOfAnchor(data.plate, next.anchor)} />}><ArrowRight /> Next: {next.title}</Button> : undefined} />
          <CarLive plate={data.plate} linked={linked} scanned={data.scanned} busy={busy} canSync={canSync} />
          <CarTop data={data} readOnly={!who.editsIn} folderBox={false} canSell={look.canSell} />
        </div>
      </div>
      <CarTabs fallback={active} tabs={panels.map((p) => ({ ...p, hint: p.key === "overview" ? null : tabHint(p.key, who) }))} />
    </div>
  );
}

type Look = { color: string; body: string; /** null: the car has no status yet */ availability: Availability | null; /** a car for sale, and this person makes receipts */ canSell: boolean };
/** How the car is shown at the top of its page: its drawing, color and status, and whether it can be sold from here. */
function lookOf(values: Record<string, string | null> | undefined, facts: CarFacts, makesReceipts: boolean): Look {
  const availability = facts.unit?.stockState ? availabilityOfState(facts.unit.stockState as StockState) : null;
  return { color: values?.color ?? "", body: values?.body_type ?? "", availability, canSell: makesReceipts && !!facts.unit?.inStock && (availability === "available" || availability === "asis") };
}
/** The car's name, without the plate its folder's name repeats; on a phone beside a drawing of the car in its own color. */
function CarName({ data, look }: { data: CarViewData; look: Look }) {
  const [, name, end] = data.name.match(/^(.*\S)(\s*\([^()]*\))$/) ?? [], repeats = !!end && normalizePlate(end.replace(/[()]/g, "")) === data.plate;
  return (
    <span className="max-lg:flex max-lg:items-center max-lg:gap-3 max-lg:text-2xl">
      <span className="grid h-14 w-18 shrink-0 place-items-center rounded-2xl bg-card lg:hidden"><CarArt body={look.body} color={look.color} className="w-14" /></span>
      <span className="min-w-0">{repeats ? name : data.name}</span>
    </span>
  );
}

function RepairsCard({ repairs }: { repairs: CarFacts["repairs"] }) {
  return (
    <Card id="repairs">
      <CardHeader><CardTitle className="flex items-center gap-3"><CardIcon tint="bg-red-600"><Wrench /></CardIcon>Repairs of this car</CardTitle></CardHeader>
      <CardContent className="text-sm">
        {!repairs.length ? <p className="text-muted-foreground">No repair is recorded for this car.</p> : (
          <ul className="divide-y rounded-lg ring-1 ring-foreground/10">{repairs.map((r) => <li key={r.id} className="flex flex-wrap items-center gap-2 px-3 py-2.5"><span className="min-w-0 flex-1 max-lg:basis-full">{r.problem ?? "A repair"}{r.company ? <span className="text-muted-foreground"> · {r.company}</span> : null}</span>{r.approval !== "approved" && <Pill tone="purple">{r.approval}</Pill>}<Pill tone={r.canDisplay === true ? "emerald" : r.canDisplay === false ? "amber" : "zinc"}>{r.canDisplay === true ? "Can be displayed" : r.canDisplay === false ? "Cannot be displayed" : "Display: Unstated"}</Pill><Pill tone={/IN PROGRESS|FOR REPAIR|OPEN|ONGOING/i.test(r.status ?? "") ? "amber" : "zinc"}>{r.status ?? "No status"}</Pill>{r.dueOn && <span className="text-xs text-muted-foreground">due {r.dueOn}</span>}</li>)}</ul>
        )}
        <p className="mt-3 text-xs text-muted-foreground"><Link href="/repairs" className="underline underline-offset-2">Open Repairs</Link> to see its jobs. Report new repairs to the repairs bot in Telegram.</p>
      </CardContent>
    </Card>
  );
}

/** A car that is in Gold Aces' register but has no folder in Car documents yet: the same page, with what Gold Aces knows (its record, its sale, its repairs) and the way to find its folder. */
async function RegisterOnly({ plate, userId, role, modules, canAct, canUpload, wanted }: { plate: string; userId: string; role: Role; modules: string[]; canAct: boolean; canUpload: boolean; wanted: string | string[] | undefined }) {
  const key = normalizePlate(plate);
  const register = await loadRegisterRow(key).catch(() => null);
  if (!register) {
    // no record: an Admin cleared it, or it is only on the sheet. It is made from its row; on neither, there is no such car (23 Dec 2026: this was a plain 404)
    const onSheet = await sheetDetails(key).catch(() => null);
    return <div className="space-y-4"><PageHeader title={key} />{onSheet ? <FromSheet plate={key} /> : <EmptyState icon={SearchX} title="This car is not in the app" description="It is not on PRICELIST or NEW UNITS either." action={<Button variant="outline" nativeButton={false} render={<Link href="/cars" />}>Car Inventory</Button>} />}</div>;
  }
  const [facts, transfers, hand, settings] = await Promise.all([loadCarFacts(key).catch(() => ({ unit: null, repairs: [] } as CarFacts)), seesSales(role) ? loadTransfers(key) : Promise.resolve(null), handoffOf(key).catch(() => null), getSettings()]);
  const recipient = settings.print.transmittalReceiver || "the receiver";
  const data: CarViewData = {
    plate: key, plateDisplay: register.values.plate_display ?? key, name: [register.values.year_model, register.values.make, register.values.model_variant].filter(Boolean).join(" ") || key, location: "available", match: "none", folderUrl: null, candidates: [],
    caseType: "clean", suggestedCase: "clean", caseReason: "", caseSource: "auto", deal: null, items: [], files: [], botMode: false, scanning: false, lastScan: null, botWork: [], orExpiry: null, orState: { state: "unknown", days: null }, scanned: false, pending: 0, failed: 0, stuck: 0, statusLabel: "No folder", statusKey: "unlinked", isAdmin: isAdmin(role), dealLinks: modules.includes("deals"),
  };
  const sale = transfers ? saleOf(transfers.transfers) : null;
  const archive: ArchiveFile[] = [];
  const soldCar = facts.unit?.stockState === "Sold";
  const rules = { handoff: soldCar && !(hand?.handedOffAt && !hand.backAt) ? { allowed: true, reason: null } : { allowed: false, reason: soldCar ? "Already handed off." : "Mark the car as Sold first.", adminOverride: false }, markReturned: hand?.handedOffAt && !hand.backAt ? { allowed: true, reason: null } : { allowed: false, reason: "The papers have not been handed off.", adminOverride: false } };
  const handData = { plate: key, location: "available" as const, soldCar, recipient, at: hand?.handedOffAt ?? null, note: hand?.note ?? null, checked: hand?.checked ?? [], returnedAt: hand?.backAt ?? null, releasedOn: hand?.releasedOn ?? null, deliveredOn: hand?.deliveredOn ?? null, stage: sale?.stage ?? hand?.stage ?? null, items: [] };
  const panels: Panel[] = [
    { key: "overview", label: "Overview", node: <div className="space-y-4"><Overview buyerPapers={null} data={data} facts={facts} sale={sale} steps={hand ? { ...hand, stage: sale?.stage ?? hand.stage } : sale ? { handedOffAt: null, backAt: null, releasedOn: null, deliveredOn: null, stage: sale.stage } : null} approval={{ at: null, by: null }} payments={seesSales(role) ? { count: archive.length, total: archiveTotal(archive) } : null} canSale={!!transfers} detailsMissing={0} carDescription={[register.values.year_model, register.values.make, register.values.model_variant, register.values.color].filter(Boolean).join(" ") || null} /><Suspense fallback={null}><EarlierArrivals plate={key} seesSales={seesSales(role)} /></Suspense></div> },
    { key: "documents", label: "IN documents", node: <NoFolder data={data} canAct={canAct} /> },
    ...(transfers ? [{ key: "payments" as CarTab, label: "OUT documents", tone: "zinc" as Tone2, node: <Empty>No Drive folder yet. Documentation adds it first.</Empty> }] : []),
    ...(transfers ? [{ key: "sale" as CarTab, label: "Sale and transfer", badge: TRANSFER_STEPS_SHOWN && sale ? STAGE_LABEL[sale.stage].split(" (")[0].split(",")[0].replace("In process at LTO", "In process") : null, tone: (sale?.flags.length ? "amber" : "zinc") as Tone2, node: (
      <div className="space-y-3">
        {reportsSold(role) && <Suspense fallback={null}><SoldReportCard plate={key} me={{ id: userId, role }} /></Suspense>}
        {TRANSFER_STEPS_SHOWN && <HandoffCard isAdmin={isAdmin(role)} canEdit={modules.includes("transfer")} rules={rules} data={handData} />}
      </div>) }] : []),
    { key: "details", label: "Details", node: (
      <div className="space-y-3">
        <RegisterCard plate={key} row={register} role={role} canAct={canAct} />
        <RepairsCard repairs={facts.repairs} />
        {data.isAdmin && <RemoveCarCard plate={key} name={data.name} />}
      </div>) },
  ];
  void canUpload;
  return <Shell data={data} who={{ editsIn: canAct, editsOut: canUpload, seesSales: !!transfers, editsTransfer: modules.includes("transfer") }} linked={false} busy={false} canSync={canAct} next={canAct ? { anchor: "folder", title: "Add the car's documents" } : null} panels={panels} wanted={wanted} look={lookOf(register.values, facts, modules.includes("new"))} />;
}
