"use client";

import { typedNumber } from "@/lib/rules/commas";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Banknote, Camera, CircleAlert, ClipboardList, Files, FileSignature, FolderOpen, ChevronLeft, ChevronRight, Gauge, ImageUp, Loader2, CarFront, Check, RectangleEllipsis, ScanLine, UserPlus, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DOC_LABELS, isCompanyCase, type DocType } from "@/lib/docs/types";
import { looksLikeCompany } from "@/lib/docs/names";
import type { FolderPreview } from "@/lib/docs/service";
import { SCAN_LABEL, type ScanKey } from "@/lib/cars/scan-keys";
import { FIELD_BY_KEY, formatPlate, type FieldKey } from "@/lib/cars/standards";
import { BUYING_PAYMENTS } from "@/lib/cars/buying-payment";
import { manilaToday } from "@/lib/dates";
import { dateOf } from "@/lib/docsbible/normalize";
import { REQUIRED_DETAILS, type UnitDetailsInput } from "@/lib/docsbible/add-unit";
import { ADD_STEPS, addErrors, errorsOfStep, FINISH_STEP, firstBadStep, SAVE_STEP } from "@/lib/docsbible/add-steps";
import { cn } from "@/lib/utils";
import { NativeSelect } from "@/components/ui/native-select";
import { StepBar } from "@/components/shared/step-bar";
import { LeaveGuard } from "@/components/shared/leave-guard";
import { uploadProgress, whyStay, type UploadStatus } from "@/lib/docs/upload-progress";
import { UploadBar } from "./upload-bar";
import { CameraCapture } from "@/components/shared/camera-capture";
import { RepairsChecklist } from "./repairs-checklist";
import { BuyingCase, PaperFacts, type BoughtAs } from "./buying-case";
import { SellerId, type IdSide } from "./seller-id";
import { ownersOnCr } from "@/lib/docs/seller";
import { CarSoFar } from "./car-so-far";
import { CARD, LEGEND, LONG, PAIR, ROW, ROWS, Title } from "./phone";
import { PhotoSlot } from "./photo-slot";
import type { RepairTicks } from "@/lib/repairs/checklist";
import { addUnitAction, buyingFormsAction, fillSellerFormAction, finishAddAction, previewAddAction, sellerFormAction, sellerLinkAction, unitStatusAction } from "../actions";
import { SellerAnswersForm } from "@/app/f/[token]/form";
import type { SellerFormStart } from "@/lib/docs/seller-form-server";
import { PAPER_ACCEPT, prepareImage } from "../upload-photos";
import { photoNoteOf, UploadDropzone, useUploadQueue } from "../[plate]/bulk-upload";
import { OrcrCheck } from "../[plate]/orcr-check";
import { AgreementForm } from "../[plate]/agreement-form";
import { BuyingArForm } from "../[plate]/buying-ar-form";
import { FoldMark } from "../[plate]/card-icon";
import { FoldCard, FOLDS } from "../[plate]/fold-card";
import type { BuyingForms } from "@/lib/deed/buying-forms";
import { checkOrcrInput, type OrcrField } from "@/lib/docs/ocr/fields";
import type { ConfirmInput } from "@/lib/docs/ocr/confirm";
import { addBoxesOf } from "@/lib/docs/ocr/car-fields";

let photoNo = 0;
type OrcrPick = "official_receipt" | "certificate_of_registration";
const ORCR: [OrcrPick, string, string][] = [["certificate_of_registration", "CR", "Certificate of registration"], ["official_receipt", "OR", "Official receipt"]];
const KIND = { certificate_of_registration: "cr", official_receipt: "or" } as const;
const EVERY_CAR: [string, string][] = [["OR", "the official receipt (OR)"], ["CR", "the certificate of registration (CR)"], ["ID", "the seller's ID"], ["stencil", "the stencil"]];
/** What the panel beside the form calls the boxes that are not a detail of the car itself. */
const ASKED: Record<string, string> = { ...Object.fromEntries(REQUIRED_DETAILS.map((r) => [r.key, r.label])), bought_as: "How the car is held", owner_no: "Which owner", buying_payment: "Payment to the seller", co_owner_name: "Co-owner's name", company_rep_name: "Representative's name" };
type Reading = { values: Partial<Record<OrcrField, string>>; unsure: OrcrField[] };

type AddFlowProps = { suggestions: { makes: string[]; colors: string[]; models: string[] }; initialPlate?: string; /** the car's row on the new units tab, to start the form from */ fromSheet?: { row: number; details: Record<string, string>; remarks: string; arrived: string | null } | null; /** a car a buyer trades in: what the receipt says of it, and who from */ tradeIn?: { details: Record<string, string>; from: string } | null; /** the roles that may see what Gold Aces paid */ buyingPrices?: boolean };

/** Add a car; "Add another car" starts it again empty, nothing of the last car stays in the boxes. */
export function AddFlow(props: AddFlowProps) {
  const [round, setRound] = useState(0);
  const again = () => { window.history.replaceState(null, "", window.location.pathname); window.scrollTo({ top: 0 }); setRound((n) => n + 1); };
  return <AddOneCar key={round} {...props} {...(round ? { initialPlate: "", fromSheet: null, tradeIn: null } : {})} onAnother={again} />;
}

/** The new car, one step at a time (22 Dec 2026: one long form was too much at once): papers, car, buying, then its documents and the seller's form.
 *  Every step stays on the page, hidden, so nothing typed is lost going back; the car is saved once, at the end of step 3. Each photo is filed and read; when the batch ends the team is told once. */
function AddOneCar({ suggestions, initialPlate = "", fromSheet = null, tradeIn = null, buyingPrices = false, onAnother }: AddFlowProps & { onAnother: () => void }) {
  const [plate, setPlate] = useState(initialPlate);
  const [preview, setPreview] = useState<FolderPreview | null>(null);
  const [looking, setLooking] = useState(false);
  const [finished, setFinished] = useState<string | null>(null);
  const [unit, setUnit] = useState<Awaited<ReturnType<typeof unitStatusAction>> | null>(null);
  const [boughtBackNote, setBoughtBackNote] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [details, setDetails] = useState<UnitDetailsInput>({ make: "", model_variant: "", year_model: "", color: "", category: "NORMAL", ...(tradeIn?.details as Partial<UnitDetailsInput> | undefined), ...(fromSheet?.details as Partial<UnitDetailsInput> | undefined) });
  const [sheetRow, setSheetRow] = useState<{ tab?: string; row: number; remarks: string; arrived: string | null } | null>(fromSheet); // the new units row the form started from
  const sheetFilled = useRef<Record<string, string>>({}); // what a looked-up row put in the boxes: taken out again when the plate changes
  const [boughtAs, setBoughtAs] = useState<BoughtAs | "">("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [repairs, setRepairs] = useState<RepairTicks>({ keys: [], other: {} });
  const [repairNote, setRepairNote] = useState<string | null>(null);
  const [sheetNote, setSheetNote] = useState<string | null>(null);
  const [staged, setStaged] = useState<File[]>([]); // documents chosen in the form: they go to Drive right after the car is saved
  const stagedInput = useRef<HTMLInputElement>(null);
  const [orcr, setOrcr] = useState<Partial<Record<OrcrPick, File>>>({}); // the OR and CR photos: read to fill the boxes, filed as the OR and CR with the car
  const [orcrCopy, setOrcrCopy] = useState<Partial<Record<OrcrPick, "original" | "photocopy">>>({}); // said with the photo, so it uploads by itself after saving
  const [idPhotos, setIdPhotos] = useState<Partial<Record<IdSide, File>>>({}); // the seller's ID, front and back: filed as the owner's ID with the car
  const [coPhotos, setCoPhotos] = useState<Partial<Record<IdSide, File>>>({}); // the co-owner's, filed as theirs
  const [idName, setIdName] = useState(""); // the name on the seller's ID
  const waiting = staged.length + Object.keys(orcr).length + Object.keys(idPhotos).length + Object.keys(coPhotos).length;
  const [camera, setCamera] = useState<OrcrPick | "papers" | null>(null);
  const [scan, setScan] = useState<{ busy: boolean; filled: ScanKey[]; unread: ScanKey[]; error: string | null; undo: (() => void) | null }>({ busy: false, filled: [], unread: [], error: null, undo: null });
  // the OR/CR checked here, with the paper in hand (18 Dec 2026): each photo's reading, and the check Buying confirmed, sent with the photo so the
  // paper is filed already checked (no second check on the car's page)
  const [reading, setReading] = useState<Partial<Record<OrcrPick, Reading>>>({});
  const [checks, setChecks] = useState<Partial<Record<OrcrPick, ConfirmInput>>>({});
  const checksRef = useRef(checks);
  useEffect(() => { checksRef.current = checks; }, [checks]);
  const forget = (pick: OrcrPick) => { setReading(({ [pick]: _r, ...rest }) => { void _r; return rest; }); setChecks(({ [pick]: _c, ...rest }) => { void _c; return rest; }); };

  /** The OR or CR photo: kept to be filed with the car, and read now (OCR, no AI) to fill the empty boxes. */
  function choosePaper(pick: OrcrPick, file: File) {
    setOrcr((o) => ({ ...o, [pick]: file }));
    setOrcrCopy(({ [pick]: _was, ...rest }) => { void _was; return rest; }); // a new photo: say again whether it is the original
    forget(pick);
    void scanPhoto(file, pick);
  }
  async function scanPhoto(original: File, pick: OrcrPick) {
    setScan({ busy: true, filled: [], unread: [], error: null, undo: null });
    try {
      const file = await prepareImage(original);
      const body = new FormData(); body.append("file", file, original.name);
      const res = await fetch("/api/docs/scan-car", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setReading((r) => ({ ...r, [pick]: { values: {}, unsure: [] } })); setScan({ busy: false, filled: [], unread: [], error: data.error ?? "The photo could not be read. Type the details instead.", undo: null }); return; }
      const { values, unread, paper } = data as { values: Partial<Record<ScanKey, string>>; unread: ScanKey[]; paper?: { kind: "or" | "cr" } & Reading };
      // the paper's own boxes, for the check under its photo (none when the photo is the other paper)
      setReading((r) => ({ ...r, [pick]: paper && paper.kind === KIND[pick] ? { values: paper.values, unsure: paper.unsure } : { values: {}, unsure: [] } }));
      const before = { plate, details };
      const filled: ScanKey[] = [];
      const next = { ...details };
      for (const k of Object.keys(values) as ScanKey[]) {
        if (k === "plate") { if (!plate.trim()) { setPlate(values.plate!); filled.push(k); } continue; }
        if (!String(next[k] ?? "").trim()) { (next as Record<string, string>)[k] = values[k]!; filled.push(k); }
      }
      setDetails(next); setErrors({});
      if (values.encumbrance) setBoughtAs((b) => b || "encumbered"); // the CR names a bank: the car is encumbered unless someone chose otherwise
      setScan({ busy: false, filled, unread, error: null, undo: () => { setPlate(before.plate); setDetails(before.details); setScan((x) => ({ ...x, filled: [], unread: [], undo: null })); } });
      if (filled.includes("plate")) void check(values.plate!);
    } catch { setReading((r) => ({ ...r, [pick]: { values: {}, unsure: [] } })); setScan({ busy: false, filled: [], unread: [], error: "The photo could not be read. Type the details instead.", undo: null }); }
  }

  async function check(typed: string = plate) {
    if (typed.replace(/[^A-Za-z0-9]/g, "").length < 5) return;
    setLooking(true); setFinished(null); setErrors({}); setFormError(null); setAgain(false);
    let folder: FolderPreview, status: Awaited<ReturnType<typeof unitStatusAction>>;
    try { [folder, status] = await Promise.all([previewAddAction(typed), unitStatusAction(typed)]); }
    catch { setLooking(false); setFormError("The plate could not be looked up. Check the internet, then type it again."); return; } // never stuck on "looking"
    setPreview(folder); setUnit(status);
    // on a new units tab but not in the app: the empty boxes start from its row, so nothing on the sheet is typed again (22 Dec 2026)
    // another plate: the last row's values leave the boxes they are still in (a box someone changed stays)
    const gone = sheetFilled.current; sheetFilled.current = {};
    const clean = (d: UnitDetailsInput) => { const had = d as unknown as Record<string, string | undefined>; return { ...d, ...Object.fromEntries(Object.entries(gone).filter(([k, v]) => had[k] === v).map(([k]) => [k, k === "category" ? "NORMAL" : ""])) }; };
    if (status.sheet) {
      const row = status.sheet;
      setSheetRow(row);
      // a box someone typed stays; the category starts as NORMAL, so the sheet's wins
      setDetails((d0) => { const d = clean(d0), had = d as unknown as Record<string, string | undefined>; const put = Object.fromEntries(Object.entries(row.details).filter(([k, v]) => v && (k === "category" || !had[k]?.trim()))); sheetFilled.current = put; return { ...d, ...put }; });
    } else {
      setDetails(clean);
      setSheetRow((r) => (r && fromSheet && formatPlate(typed) === formatPlate(initialPlate) ? r : null));
    }
    setLooking(false);
  }

  /** The plate a batch of photos is filed under: fixed when the batch starts, so a plate typed during an upload never takes the rest of the photos. */
  const batchPlate = useRef(plate);
  /** The photos go into the car's Drive folder (made if needed), two at a time, and the scan starts when the last one is in. */
  const queue = useUploadQueue({
    concurrency: 2, screen: "in",
    process: async (file, item) => {
      const body = new FormData();
      body.set("plate", batchPlate.current);
      body.set("file", file, "photo.jpg");
      body.set("label", `doc${++photoNo}`);
      body.set("type", item.pick!);
      if (item.copy) body.set("copy", item.copy);
      const checked = item.pick === "official_receipt" || item.pick === "certificate_of_registration" ? checksRef.current[item.pick] : undefined;
      if (checked) { body.set("check", JSON.stringify(checked)); setChecks(({ [item.pick as OrcrPick]: _sent, ...rest }) => { void _sent; return rest; }); checksRef.current = { ...checksRef.current, [item.pick as OrcrPick]: undefined }; }
      const note = photoNoteOf(item);
      if (note) body.set("photo_note", note);
      const res = await fetch("/api/docs/add", { method: "POST", body });
      const json = (await res.json().catch(() => ({}))) as { result?: { types: string[]; flags: string[]; readStatus: string }; error?: string };
      if (!res.ok || !json.result) throw new Error(json.error ?? `The upload failed (error ${res.status}). Try again.`);
      return { types: json.result.types, flags: json.result.flags, message: json.result.readStatus === "failed" ? "Saved. It could not be read yet, so it will be read again." : undefined };
    },
    onFinished: async (saved) => { const p = batchPlate.current; if (saved > 0) await finishAddAction(p).catch(() => undefined); setFinished(p); },
  });
  /** Photos chosen before the car was saved, or added after. The OR and CR go with their type already said. */
  function send(files: File[], papers: Partial<Record<OrcrPick, File>> = {}, copies: Partial<Record<OrcrPick, "original" | "photocopy">> = {}, ids: File[] = [], coIds: File[] = []): boolean {
    const known = Object.entries(papers) as [OrcrPick, File][];
    if ((!files.length && !known.length && !ids.length && !coIds.length) || !preview || preview.state === "invalid" || preview.state === "several") return false;
    if (!queue.busy) batchPlate.current = plate;
    setFinished(null);
    if (files.length) queue.add(files);
    for (const [pick, f] of known) queue.add([f], pick, copies[pick]);
    if (ids.length) queue.add(ids, isCompanyCase(boughtAs) ? "representative_id" : "owner_id");
    if (coIds.length) queue.add(coIds, "co_owner_id");
    return true;
  }
  const [sellerTyped, setSellerTyped] = useState(false), [sellerSaved, setSellerSaved] = useState(0); // the seller's form filled in here: typed and not saved yet, and how often it was saved
  const [sentFirst, setSentFirst] = useState<string[]>([]); // the papers added with the car: Finish does not ask for them again
  const sendWaiting = () => {
    const first = [orcr.certificate_of_registration && "CR", orcr.official_receipt && "OR", (idPhotos.front || idPhotos.back) && "ID", (coPhotos.front || coPhotos.back) && "CO"].filter((x): x is string => !!x);
    if (waiting && send(staged, orcr, orcrCopy, [idPhotos.front, idPhotos.back].filter((f): f is File => !!f), [coPhotos.front, coPhotos.back].filter((f): f is File => !!f))) { setSentFirst((s) => [...new Set([...s, ...first])]); setStaged([]); setOrcr({}); setOrcrCopy({}); setIdPhotos({}); setCoPhotos({}); }
  };
  // the plate is looked up by itself as it is typed (the folder, and whether the car is already in Gold Aces): there is no Check button
  useEffect(() => {
    if (plate.replace(/[^A-Za-z0-9]/g, "").length < 5) { setPreview(null); setUnit(null); return; }
    const t = setTimeout(() => void check(plate), 500);
    return () => clearTimeout(t);
  }, [plate]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = preview && (preview.state === "existing" || preview.state === "new");
  // the car was saved before its folder was settled: the chosen photos go as soon as it is
  useEffect(() => { if (saved && ready) sendWaiting(); }, [saved, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  // a plate whose car was sold: Gold Aces is buying it back, the form adds it as a new arrival (the app saw it by itself)
  const boughtBack = unit?.exists && unit.soldBefore ? unit.soldBefore : null;
  // a car in Gold Aces, not sold, that left and came back (another display centre, a deal that fell through): only when the person says so
  const [again, setAgain] = useState(false);
  // arrived later than its row on the sheet (today when the box is empty): a new arrival, with a new row (addUnitAction decides the same way)
  const arrives = details.arrival_date?.trim() ? dateOf(details.arrival_date).value : manilaToday();
  const newRow = !!sheetRow?.arrived && !!arrives && arrives > sheetRow.arrived;
  const inBible = !!unit && (unit.exists && !boughtBack && !again || !!saved);
  /** Answered: its red message goes, and the line in the bar with it. */
  const answered = (...keys: string[]) => { setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k)))); setFormError(null); };
  // a car with two registered owners (28 Dec 2026): the CR may name both on one line
  const [firstOnCr, secondOnCr] = ownersOnCr(details.reg_owner_name ?? "");
  const hasCo = details.co_owner_name !== undefined;
  const thisCar: [string, string][] = hasCo ? [...EVERY_CAR, ["CO", "the co-owner's ID"]] : EVERY_CAR;
  const removeCo = () => { setDetails(({ co_owner_name: _n, co_owner_address: _a, co_owner_id_type: _t, co_owner_id_no: _i, co_owner_id_expiry: _e, ...rest }) => { void [_n, _a, _t, _i, _e]; return rest; }); setCoPhotos({}); answered("co_owner_name", "co_owner_id_expiry"); };
  const set = (k: keyof UnitDetailsInput, v: string) => { setDetails((d) => ({ ...d, [k]: v })); answered(k); };

  // ---------------- the steps ----------------
  const [step, setStep] = useState(1);
  const [reached, setReached] = useState(1); // the steps already opened: the bar goes back and forth between them
  const movedAt = useRef(0);
  const known = inBible && !saved; // the car is in Gold Aces already: only its papers and the seller's form
  const at = saved ? FINISH_STEP : known ? (step === FINISH_STEP ? FINISH_STEP : 1) : Math.min(step, SAVE_STEP);
  function go(n: number) {
    if (n !== at) window.history[n > at ? "pushState" : "replaceState"](null, "", `#step-${n}`); // the phone's back button goes a step back, not out of the form
    movedAt.current = Date.now();
    setFormError(null); setStep(n);
    if (n <= SAVE_STEP) setReached((x) => Math.max(x, n));
    window.scrollTo({ top: 0 });
  }
  useEffect(() => {
    const back = () => { const n = Number(/^#step-(\d)$/.exec(window.location.hash)?.[1] ?? 1); if (n <= reached || n === FINISH_STEP) { setFormError(null); setStep(n); window.scrollTo({ top: 0 }); } };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [reached]);
  /** Why step 1 cannot be left yet, or null. */
  function papersProblem(): string | null {
    if (plate.replace(/[^A-Za-z0-9]/g, "").length < 5) return "Type the plate number, or add a photo of the CR.";
    if (preview?.state === "invalid") return preview.message;
    const unsaid = ORCR.filter(([pick]) => orcr[pick] && !orcrCopy[pick]).map(([, short]) => short);
    return unsaid.length ? `Say whether the ${unsaid.join(" and ")} photo is the original or a photocopy.` : null;
  }
  // a company's car (28 Dec 2026): who signs for it, the name on the ID until someone types another
  const company = isCompanyCase(boughtAs), rep = details.company_rep_name ?? idName;
  const typed: UnitDetailsInput = { ...details, company_rep_name: company ? rep : undefined };
  const allErrors = addErrors(typed, boughtAs, manilaToday());
  const stepDone = (n: number) => (n > 1 || !papersProblem()) && !Object.keys(errorsOfStep(allErrors, n)).length;
  /** The cursor on the first box in red, its folded group opened. */
  const [wrongAt, setWrongAt] = useState(0);
  const focusWrong = () => setWrongAt((n) => n + 1);
  useEffect(() => { // after the red boxes are drawn: a frame's wait could come before them, and the group stayed folded
    if (!wrongAt) return;
    const el = document.querySelector<HTMLElement>('#add-car [aria-invalid="true"]');
    el?.closest("details")?.setAttribute("open", ""); el?.focus();
  }, [wrongAt]);
  const showErrors = (e: Record<string, string>) => { setErrors(e); setFormError("Some details are missing or wrong: they are marked in red."); focusWrong(); };
  // a paper left unchecked is allowed, but said once: it would wait on the car's page, and the car stays off NEW UNITS until then
  const unchecked = ORCR.filter(([pick]) => orcr[pick] && reading[pick] && !checks[pick]).map(([, short]) => short).join(" and ");
  const [toldUnchecked, setToldUnchecked] = useState("");
  function next() {
    if (Date.now() - movedAt.current < 500) return; // a double tap on Next never presses the next step's button (Save)
    if (known) { go(FINISH_STEP); sendWaiting(); return; } // a photo chosen before the app knew the car goes too
    if (at === SAVE_STEP) { void saveUnit(); return; }
    if (at === 1) {
      const why = papersProblem();
      if (why) { setFormError(why); return; }
      if (unchecked && toldUnchecked !== unchecked) { setToldUnchecked(unchecked); setFormError(`The ${unchecked} is not checked yet. Press Confirm after comparing it with the paper, or press Next again to do it later.`); return; }
    }
    const e = errorsOfStep(allErrors, at);
    if (Object.keys(e).length) { showErrors(e); return; }
    go(at + 1);
  }

  async function saveUnit() {
    const why = papersProblem();
    if (why) { go(1); setFormError(why); return; }
    const bad = firstBadStep(allErrors);
    if (bad) { go(bad); showErrors(allErrors); return; }
    setSaving(true); setFormError(null);
    // the ID's address only when the checked CR gives none: the CR's fills only an empty box, so it must not find the ID's there
    const crAddress = !!checks.certificate_of_registration?.values.ownerAddress?.trim();
    const r = await addUnitAction(plate, { ...typed, reg_owner_address: crAddress || company ? undefined : details.reg_owner_address || undefined, bought_as: boughtAs || undefined }, repairs, again);
    setSaving(false);
    if (r.ok) { setRepairNote(r.repairNote ?? null); setSheetNote(r.sheetNote ?? null); setBoughtBackNote(r.boughtBackNote ?? null); if (r.boughtBackNote) void check(r.plate); /* the new folder, not the first one */ setRepairs({ keys: [], other: {}, typed: "" }); setSaved(r.plate); go(FINISH_STEP); sendWaiting(); return; } // photos that cannot go yet (the folder is not settled) stay chosen, and go once it is
    const wrong = r.errors ? firstBadStep(r.errors) : null;
    if (wrong) go(wrong);
    setErrors(r.errors ?? {}); setFormError(r.message); focusWrong();
  }
  // every detail follows its standard format: the pick lists, the capitals, and what will be saved is shown while typing
  const PLAIN: Record<string, string> = { reg_owner_name: company ? "Company name (as on the CR)" : "Registered owner (on the CR)", arrival_date: "Date it arrived", cs_no: "CS no", awarded_to: "Awarded to", encumbrance: "Encumbrance (bank)", category: "Category", buying_price: "Buying price", buying_below_price: "Below price" };
  const LISTS: Record<string, { id: string; items: string[] }> = { make: { id: "dl-make", items: suggestions.makes }, model_variant: { id: "dl-model", items: suggestions.models }, color: { id: "dl-color", items: suggestions.colors } };
  const MONEY = new Set<string>(["buying_price", "buying_below_price"]);
  const field = (k: keyof UnitDetailsInput) => {
    const std = FIELD_BY_KEY.get(k as FieldKey);
    const required = REQUIRED_DETAILS.some((r) => r.key === k);
    const value = details[k] ?? "";
    const checked = std && value.trim() ? std.check(value) : null;
    const error = errors[k] ?? (checked && !checked.ok ? checked.error : null);
    const saveAs = checked?.ok && checked.value && checked.value !== value.trim() ? checked.value : null;
    const list = LISTS[k];
    return (
      <div className={cn("space-y-1.5", k === "reg_owner_name" || k === "buying_source" ? LONG : ROW, k === "reg_owner_name" && "lg:col-span-2")}>
        <Label htmlFor={`u-${k}`}>{(std?.label ?? PLAIN[k] ?? k)}{required ? " *" : ""}{k === "arrival_date" && <span className="font-normal text-muted-foreground"> (today if empty)</span>}</Label>
        {std?.options ? (
          <NativeSelect id={`u-${k}`} value={value} onChange={(e) => set(k, e.target.value)}><option value="">Choose…</option>{std.options.map((o) => <option key={o} value={o}>{k === "spare_key" ? std.show(o) : o}</option>)}</NativeSelect>
        ) : k === "arrival_date" ? (
          <Input id={`u-${k}`} type="date" value={dateOf(value).value ?? ""} aria-invalid={!!error || undefined} onChange={(e) => set(k, e.target.value)} />
        ) : (
          <Input id={`u-${k}`} value={value} list={list && list.items.length ? list.id : undefined} placeholder={std ? `e.g. ${std.hint}` : MONEY.has(k) ? "e.g. 450,000" : undefined} autoComplete="off" inputMode={k === "year_model" || k === "mileage" || MONEY.has(k) ? "numeric" : undefined} onChange={(e) => set(k, MONEY.has(k) ? typedNumber(e.target, { decimals: 0 }) : k === "mileage" ? typedNumber(e.target, { decimals: 0, words: true }) : e.target.value)} aria-invalid={!!error} />
        )}
        {list && list.items.length > 0 && <datalist id={list.id}>{list.items.map((o) => <option key={o} value={o} />)}</datalist>}
        {error ? <p className="text-xs text-destructive">{error}</p> : saveAs ? <p className="text-xs text-muted-foreground">Will be saved as <b className="text-foreground">{std?.show(saveAs)}</b></p> : null}
      </div>
    );
  };
  // the car on the new units tab: said with the plate, and with the date it arrived, which decides whether it gets a new row
  const sheetNotice = (
    <>
      {tradeIn && <p className="rounded-lg bg-sky-50 p-3 text-sm text-sky-900 dark:bg-sky-500/10 dark:text-sky-200" role="status">Trade-in of {tradeIn.from}. Check every box against the OR/CR.</p>}
      {sheetRow && <p className={`rounded-lg p-3 text-sm ${newRow ? "bg-amber-50 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100" : "bg-sky-50 text-sky-900 dark:bg-sky-500/10 dark:text-sky-200"}`} role="status">{newRow
        ? <>This car is already on the price list sheet&apos;s {sheetRow.tab ?? "new units tab"} (row {sheetRow.row}, arrived {sheetRow.arrived}). You can still add it: it gets a new row there once its OR and CR are checked, and the old row stays. PRICELIST never lists it twice. The make, model, year and color are filled from the old row: check them against the OR/CR. Not a new arrival, only recording that old row&apos;s car? Type {sheetRow.arrived} as the date it arrived.</>
        : <>Filled from the price list sheet&apos;s {sheetRow.tab ?? "new units tab"}, row {sheetRow.row}{sheetRow.remarks ? ` (remarks: ${sheetRow.remarks})` : ""}. Check every box against the OR/CR. {sheetRow.arrived ? <>The date it arrived is not later than that row&apos;s ({sheetRow.arrived}), so the car keeps that row. Bought again? Type the new date it arrived and it gets a new row.</> : "That row has no date it arrived, so the car keeps that row."}</>}</p>}
    </>
  );
  // the photos on their way; one chosen with a saved car whose folder is not found yet waits for "Check again"
  const uploads = uploadProgress([...queue.items.map((i) => i.status), ...Array<UploadStatus>(saved ? waiting : 0).fill(looking ? "queued" : "needs_pick")]);
  const draft = sellerTyped ? "The seller's details are not saved yet. Press Save under them."
    : saved ? null : known ? (waiting ? "The photos you chose are not uploaded yet. Press Next to upload them." : null)
    : waiting || reached > 1 || plate !== initialPlate ? "This car is not saved yet. Finish the steps and press Save the car." : null;
  return (
    <div className="space-y-5" id="add-car">
      <LeaveGuard why={whyStay(uploads, draft)} />
      <CameraCapture open={camera !== null} onOpenChange={(o) => { if (!o) setCamera(null); }} multiple={camera === "papers"}
        title={camera === "papers" ? "Photos of the papers" : camera === "official_receipt" ? "Photo of the OR" : "Photo of the CR"}
        hint={camera === "papers" ? "One paper per photo, flat and well lit." : "The whole paper in the frame, flat and well lit."}
        onPhoto={(f) => { if (camera === "papers") setStaged((s) => [...s, f]); else if (camera) choosePaper(camera, f); }} />
      <StepBar label="Steps to add a car" at={at} onPick={go} steps={ADD_STEPS.map(([name], i) => {
        const n = i + 1;
        return { name, done: saved ? true : !known && n <= reached && n <= SAVE_STEP && stepDone(n), closed: !(!saved && !scan.busy && !saving && (known ? n === 1 || n === FINISH_STEP : n <= reached)) };
      })} />

      {at !== FINISH_STEP && (
        <form className="space-y-5" noValidate onSubmit={(e) => { e.preventDefault(); if (!saving && !scan.busy && !looking) next(); }}>
          <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-4">
            <div className="min-w-0">
              <div hidden={at !== 1} className="space-y-4">
                <div className={cn("space-y-2 lg:space-y-3", CARD)}>
                  <Label htmlFor="add-plate"><Title tint="bg-amber-700" icon={<RectangleEllipsis />}>Plate number *</Title></Label>
                  <div className="relative lg:max-w-xs">
                    <Input id="add-plate" value={plate} disabled={queue.busy} autoComplete="off" autoCapitalize="characters" placeholder="e.g. NKF4771" className="h-12 pr-9 text-xl font-semibold placeholder:font-normal lg:h-11 lg:text-lg" onChange={(e) => { setPlate(formatPlate(e.target.value)); setSaved(null); setFinished(null); }} />
                    {looking && <Loader2 className="absolute top-4 right-3 size-4 animate-spin text-muted-foreground" aria-label="Looking" />}
                  </div>
                  {queue.busy && <p className="text-xs text-muted-foreground">The plate is locked while the photos upload.</p>}
                </div>
                {preview && (preview.state === "invalid" || preview.state === "several") && <p className="flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />{preview.message}</p>}
                {preview?.state === "existing" && !boughtBack && !boughtBackNote && (
                  <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><FolderOpen className="size-4" aria-hidden /> A folder already exists for this plate ({preview.folderName}) in {preview.location === "sold" ? "Sold units" : "Available units"}{preview.files ? `, with ${preview.files} file${preview.files === 1 ? "" : "s"}` : ""}. The documents are added to it.{preview.location === "sold" && <span className="text-amber-800 dark:text-amber-300"> This car is already in Sold units.</span>}</p>
                )}
                {known && unit?.exists ? (
                  <div className="space-y-2 text-sm">
                    <p className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200"><Check className="size-4" aria-hidden /> This car is already in the app: {unit.name}{unit.arrival ? `, arrived ${unit.arrival.slice(0, 10)}` : ""}.</p>
                    <p className="text-muted-foreground">It is not sold, so it is not added again. Press Next to add its documents.</p>
                    <p className="text-muted-foreground">Did it leave and come back without a sale? <Button type="button" variant="outline" size="sm" onClick={() => setAgain(true)}>Bring it in again</Button></p>
                  </div>
                ) : (
                  <>
                    {!unit?.exists && unit?.soldEarlier && <p className="flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100" role="status"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /><span>We sold this car before ({[unit.soldEarlier.month, unit.soldEarlier.buyer && `to ${unit.soldEarlier.buyer}`].filter(Boolean).join(", ")}). Bought back (cash or trade-in)? Save it as a new arrival.</span></p>}
                    {sheetNotice}
                    {again && unit?.exists && <p className="flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-500/10 dark:text-amber-100" role="status"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /><span>This car is already in the app: {unit.name}{unit.arrival ? `, arrived ${unit.arrival.slice(0, 10)}` : ""}. Saving adds it again as a new arrival. Only do this if it really left and came back; otherwise it is counted twice. <button type="button" className="underline underline-offset-2" onClick={() => setAgain(false)}>Cancel</button></span></p>}
                    {boughtBack && unit?.exists && <p className="flex gap-2 rounded-lg bg-blue-50 p-3 text-sm text-blue-950 dark:bg-blue-500/10 dark:text-blue-100"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /><span>We sold this car{boughtBack.on ? ` (${boughtBack.on})` : ""}{boughtBack.buyer ? ` to ${boughtBack.buyer}` : ""}: {unit.name}. Saving adds it as bought back. Its first papers and sale stay on the car&apos;s page.</span></p>}
                    <p className="text-sm text-muted-foreground max-lg:px-3">{boughtBack || again ? "Type the details as the car is now." : unit ? "This plate is not in the app yet." : "Type the plate, then the car's details."} Only the boxes marked * are needed. The rest can wait.</p>
                    <div className={cn("space-y-3 text-sm", CARD)}>
                      <p className="font-medium"><Title tint="bg-blue-600" icon={<ScanLine />}>CR and OR</Title></p>
                      <p className="text-xs text-muted-foreground">Add the CR and OR photos. They fill in the next steps.</p>
                      <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-2">
                        {ORCR.map(([pick, short, long]) => (
                          <PhotoSlot key={pick} id={`paper-${short.toLowerCase()}`} title={short} note={`(${long})`} what={`photo of the ${short}`} file={orcr[pick]} busy={scan.busy}
                            onFile={(f) => choosePaper(pick, f)} onCamera={() => setCamera(pick)} onRemove={() => { setOrcr(({ [pick]: _gone, ...rest }) => { void _gone; return rest; }); forget(pick); }}>
                            {orcr[pick] && (
                              <div className={cn("flex flex-wrap items-center gap-2", PAIR)} role="group" aria-label={`Is the ${short} the original or a photocopy?`}>
                                {(["original", "photocopy"] as const).map((c) => (
                                  <Button key={c} type="button" size="sm" variant={orcrCopy[pick] === c ? "default" : "outline"} aria-pressed={orcrCopy[pick] === c} onClick={() => { setOrcrCopy((x) => ({ ...x, [pick]: c })); setChecks((x) => (x[pick] ? { ...x, [pick]: { ...x[pick]!, copy: c } } : x)); setFormError(null); }}>{c === "original" ? "Original" : "Photocopy"}</Button>
                                ))}
                              </div>
                            )}
                            {orcr[pick] && reading[pick] && (checks[pick] ? (
                              <p className="flex flex-wrap items-center gap-1.5 text-xs text-emerald-800 dark:text-emerald-300"><Check className="size-3.5" aria-hidden /> {short} checked against the paper. <button type="button" className="underline underline-offset-2" onClick={() => setChecks(({ [pick]: _c, ...rest }) => { void _c; return rest; })}>Change</button></p>
                            ) : (
                              <OrcrCheck fileId={`add-${KIND[pick]}`} kind={KIND[pick]} values={reading[pick]!.values} unsure={reading[pick]!.unsure} unavailable={!Object.keys(reading[pick]!.values).length} copy={orcrCopy[pick] ?? null} copyOutside
                                submit={async (input) => {
                                  const r = checkOrcrInput(KIND[pick], input.values, input.asPrinted);
                                  if (Object.keys(r.fields).length) return { ok: false, message: "Some boxes need a look.", fields: r.fields };
                                  setChecks((x) => ({ ...x, [pick]: input })); setFormError(null);
                                  const boxes = addBoxesOf(input.values); // the checked values fill the boxes below: nothing is typed twice
                                  setDetails((d) => ({ ...d, ...boxes }));
                                  if (boxes.encumbrance) setBoughtAs((b) => b || "encumbered");
                                  return { ok: true, message: `${short} checked. Its details are filled in for the next steps.` };
                                }} />
                            ))}
                          </PhotoSlot>
                        ))}
                      </div>
                      {scan.busy && <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status"><Loader2 className="size-3.5 animate-spin" aria-hidden /> Reading the photo...</p>}
                      {scan.undo && !scan.busy && <button type="button" className="text-xs underline underline-offset-2" onClick={scan.undo}>Undo what the photo filled</button>}
                      {scan.error && <p className="text-amber-800 dark:text-amber-200" role="alert">{scan.error}</p>}
                      {!scan.busy && !scan.error && scan.undo && (
                        <p role="status" className="text-xs">{scan.filled.length ? <>Filled from the photo: {scan.filled.map((k) => SCAN_LABEL[k]).join(", ")}. Please check them.</> : "Nothing new to fill: those boxes already have values."}{scan.unread.length > 0 && <> Could not read: {scan.unread.map((k) => SCAN_LABEL[k]).join(", ")}.</>}</p>
                      )}
                    </div>
                    <SellerId company={company || looksLikeCompany(firstOnCr)} onHolder={setIdName} crOwner={firstOnCr} photos={idPhotos} onPhotos={setIdPhotos} onOwnerName={(n, onlyIfEmpty) => setDetails((d) => (onlyIfEmpty && d.reg_owner_name ? d : { ...d, reg_owner_name: n }))} address={details.reg_owner_address ?? ""} onAddress={(a) => setDetails((d) => ({ ...d, reg_owner_address: a }))}
                      value={{ seller_id_type: details.seller_id_type ?? "", seller_id_no: details.seller_id_no ?? "", seller_id_expiry: details.seller_id_expiry ?? "" }}
                      onChange={(v) => setDetails((d) => ({ ...d, ...v }))} />
                    {["seller_id_type", "seller_id_no", "seller_id_expiry"].filter((k) => errors[k]).map((k) => <p key={k} className="text-xs text-destructive max-lg:px-3">{errors[k]}</p>)}
                    {hasCo ? (
                      <>
                        <SellerId co={{ error: errors.co_owner_name, onRemove: removeCo }} crOwner={details.co_owner_name ?? ""} photos={coPhotos} onPhotos={setCoPhotos} onOwnerName={(n, onlyIfEmpty) => { setDetails((d) => (onlyIfEmpty && d.co_owner_name ? d : { ...d, co_owner_name: n })); answered("co_owner_name"); }} address={details.co_owner_address ?? ""} onAddress={(a) => setDetails((d) => ({ ...d, co_owner_address: a }))}
                          value={{ seller_id_type: details.co_owner_id_type ?? "", seller_id_no: details.co_owner_id_no ?? "", seller_id_expiry: details.co_owner_id_expiry ?? "" }}
                          onChange={(v) => setDetails((d) => ({ ...d, co_owner_id_type: v.seller_id_type, co_owner_id_no: v.seller_id_no, co_owner_id_expiry: v.seller_id_expiry }))} />
                        {errors.co_owner_id_expiry && <p className="text-xs text-destructive max-lg:px-3">{errors.co_owner_id_expiry}</p>}
                      </>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2 text-sm max-lg:px-3">
                        <Button type="button" variant="outline" size="sm" onClick={() => setDetails((d) => ({ ...d, co_owner_name: secondOnCr }))}><UserPlus /> Add a co-owner</Button>
                        <span className={secondOnCr ? "text-amber-800 dark:text-amber-200" : "text-xs text-muted-foreground"}>{secondOnCr ? `The CR names two owners: add ${secondOnCr}.` : "Only when the car has two owners."}</span>
                      </div>
                    )}
                  </>
                )}
              </div>
              <div hidden={at !== 2} className="space-y-4">
                <p className="text-sm text-muted-foreground max-lg:px-3">Check each box. Only the ones marked * are needed.</p>
                <fieldset className={cn("space-y-3", CARD)}>
                  <legend className={LEGEND}><Title tint="bg-amber-700" icon={<CarFront />}>The car</Title></legend>
                  <div className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-3", ROWS)}>{field("make")}{field("model_variant")}{field("year_model")}{field("color")}{field("body_type")}{field("fuel")}{field("reg_owner_name")}</div>
                </fieldset>
                <PaperFacts errors={errors}
                  value={{ boughtAs, owner_no: details.owner_no ?? "", mo_file: details.mo_file ?? "", or_expiry: details.or_expiry ?? "", encumbrance: details.encumbrance ?? "" }}
                  onChange={(n) => { setDetails({ ...details, mo_file: n.mo_file, or_expiry: n.or_expiry, encumbrance: n.encumbrance }); answered("mo_file", "or_expiry", "encumbrance"); }} />
                <fieldset className={cn("space-y-3", CARD)}>
                  <legend className={LEGEND}><Title tint="bg-violet-600" icon={<Gauge />}>What it is like (optional)</Title></legend>
                  <div className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-3", ROWS)}>{field("trans")}{field("mileage")}{field("spare_key")}</div>
                </fieldset>
              </div>
              <div hidden={at !== SAVE_STEP} className="space-y-4">
                {sheetNotice}
                <BuyingCase errors={errors} company={details.reg_owner_name ?? ""} rep={rep} onNames={set}
                  value={{ boughtAs, owner_no: details.owner_no ?? "", mo_file: details.mo_file ?? "", or_expiry: details.or_expiry ?? "", encumbrance: details.encumbrance ?? "" }}
                  onChange={(n) => { setBoughtAs(n.boughtAs); setDetails({ ...details, owner_no: n.owner_no }); answered(n.boughtAs !== boughtAs ? "bought_as" : "owner_no"); }} />
                {buyingPrices && (
                  <fieldset className={cn("text-sm", CARD)}>
                    <legend className={LEGEND}><Title tint="bg-green-700" icon={<Banknote />}>Buying price</Title></legend>
                    <p className="mb-3 text-xs text-muted-foreground max-sm:mb-1">What we paid, not the selling price. Only Buying and the Admins see this.</p>
                    <div className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-3", ROWS)}>{field("buying_price")}{field("buying_below_price")}
                      <div className={cn("space-y-1.5", ROW)}>
                        <Label htmlFor="u-buying_payment">Payment to the seller *</Label>
                        <NativeSelect id="u-buying_payment" value={details.buying_payment ?? ""} aria-invalid={!!errors.buying_payment} onChange={(e) => set("buying_payment", e.target.value)}><option value="">Choose…</option>{BUYING_PAYMENTS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</NativeSelect>
                        {errors.buying_payment ? <p className="text-xs text-destructive">{errors.buying_payment}</p> : <p className="text-xs text-muted-foreground">Can be changed later on the car&apos;s page.</p>}
                      </div>
                    </div>
                  </fieldset>
                )}
                <details className={cn("group text-sm", CARD)}><summary className="flex cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden"><Title tint="bg-indigo-600" icon={<ClipboardList />}>Buying details <span className="text-xs font-normal text-muted-foreground max-lg:block lg:ml-1 lg:text-sm">(optional, can be filled in later)</span></Title><FoldMark /></summary>
                  <div className={cn("mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3", ROWS)}>{field("buying_source")}{field("arrival_date")}{field("cs_no")}{field("awarded_to")}{field("category")}</div></details>
                <RepairsChecklist ticks={repairs} onChange={setRepairs} />{/* always: the repairs group is told even with Repairs switched off (19 Dec 2026) */}
                <div className={cn("space-y-2 text-sm", CARD)}>
                  <p className="font-medium"><Title tint="bg-sky-700" icon={<Files />}>Other papers (photos)</Title></p>
                  <p className="text-xs text-muted-foreground">Choose them now and they upload when you save the car. Or add them later.</p>
                  <input ref={stagedInput} type="file" accept={PAPER_ACCEPT} multiple className="sr-only" id="staged-photos" onChange={(e) => { const chosen = Array.from(e.target.files ?? []); setStaged((s) => [...s, ...chosen]); e.target.value = ""; }} />
                  <div className={cn("flex flex-wrap items-center gap-2", PAIR)}>
                    <Button type="button" size="sm" onClick={() => setCamera("papers")}><Camera /> Take photos</Button>
                    <Button type="button" variant="outline" size="sm" onClick={() => stagedInput.current?.click()}><ImageUp /> Choose photos</Button>
                    {staged.length > 0 && <span className="text-muted-foreground">{staged.length} {staged.length === 1 ? "photo" : "photos"} chosen</span>}
                    {staged.length > 0 && <button type="button" className="text-xs underline underline-offset-2" onClick={() => setStaged([])}>Clear</button>}
                  </div>
                </div>
                <p className={cn("text-sm lg:hidden", CARD)}>You are about to save <b>{[details.year_model.slice(-2), details.make, details.model_variant].filter(Boolean).join(" ")} ({plate})</b>{details.color ? `, ${details.color}` : ""}.</p>
              </div>
            </div>
            <CarSoFar name={[details.year_model.slice(-2), details.make, details.model_variant].filter(Boolean).join(" ")} plate={plate} color={details.color} body={details.body_type ?? ""}
              papers={[...ORCR.map(([pick, short]) => ({ name: short, is: checks[pick] ? "checked" as const : orcr[pick] ? "added" as const : "none" as const })), { name: "Seller's ID", is: idPhotos.front || idPhotos.back ? "added" : "none" }, ...(hasCo ? [{ name: "Co-owner's ID", is: coPhotos.front || coPhotos.back ? "added" as const : "none" as const }] : [])]}
              needed={known ? [] : [...(plate.trim() ? [] : ["Plate number"]), ...Object.keys(allErrors).map((k) => ASKED[k] ?? FIELD_BY_KEY.get(k as FieldKey)?.label ?? PLAIN[k] ?? k)]} />
          </div>
          <div className="sticky bottom-above-bar z-10 space-y-2 rounded-xl bg-background/95 p-2 shadow-lg ring-1 ring-foreground/15 backdrop-blur sm:p-3 lg:bottom-4">
            {formError && <p className="flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200" role="alert"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />{formError}</p>}
            <div className="flex items-center gap-2 sm:gap-3">
              <Button type="button" variant="outline" size="lg" aria-label="Back" disabled={at === 1 || saving} onClick={() => go(at - 1)}><ChevronLeft /><span className="max-sm:hidden"> Back</span></Button>
              <span className="mr-auto text-xs text-muted-foreground sm:text-sm max-sm:whitespace-nowrap" role="status">{scan.busy ? "Reading the photo..." : looking ? "Looking up the plate..." : `Step ${at} of ${ADD_STEPS.length}`}</span>
              {at === SAVE_STEP
                ? <Button type="submit" size="lg" disabled={saving}>{saving ? <Loader2 className="animate-spin" /> : <CarFront />} <span>Save the car{waiting ? <span className="max-sm:hidden"> and upload {waiting} {waiting === 1 ? "document" : "documents"}</span> : ""}</span></Button>
                : <Button type="submit" size="lg" disabled={scan.busy || looking}><span className="sm:hidden">Next</span><span className="max-sm:hidden">Next: {ADD_STEPS[known ? FINISH_STEP - 1 : at][0]}</span> <ChevronRight /></Button>}
            </div>
          </div>
        </form>
      )}

      {at === FINISH_STEP && (
        <>
          {saved && (
            <p className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200"><Check className="size-4" aria-hidden /> {details.year_model.slice(-2)} {details.make} {details.model_variant} ({saved}) is in the app.{waiting === 0 && queue.items.length === 0 ? " Add its documents below." : ""}{repairNote ? ` ${repairNote}` : ""}{sheetNote ? ` ${sheetNote}` : ""}{boughtBackNote ? ` ${boughtBackNote}` : ""}</p>
          )}
          {saved && waiting > 0 && !ready && <p className="flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {waiting} {waiting === 1 ? "photo is" : "photos are"} waiting to upload. <button type="button" className="underline underline-offset-2" onClick={() => void check(saved)}>Check again</button></p>}
          {preview && (preview.state === "invalid" || preview.state === "several") && <p className="flex gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />{preview.message}</p>}
          {ready && inBible && (
            <Card id="add-papers" className="scroll-mt-20 lg:py-4">
              <CardHeader><CardTitle><Title tint="bg-blue-600" icon={<Files />}>The documents</Title></CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <UploadDropzone queue={queue} label="photos of the documents" inputId="add-photos" lines={(i) => (
                  <p className="text-muted-foreground">Saved as: {i.pick ? (DOC_LABELS[i.pick as DocType] ?? i.pick) : "?"}{i.pick === "official_receipt" || i.pick === "certificate_of_registration" ? ". Not checked here? Check it on the car's page." : "."}</p>
                )} />
                <div className="space-y-1 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
                  <p className="font-medium text-foreground">Add every paper you have:</p>
                  {sentFirst.length > 0 && <p>Already added: {sentFirst.map((k) => thisCar.find(([x]) => x === k)![1]).join(", ")}.</p>}
                  <p>Every car: {thisCar.filter(([k]) => !sentFirst.includes(k)).map(([, label]) => label).join(", ")}.</p>
                  {boughtAs !== "clean" && <p>Bank or financed: also the company deed of sale, the chattel mortgage cancellation and the promissory note. Company: also the company deed of sale, the secretary&apos;s certificate and the IDs.</p>}
                </div>
                {finished && <p className="flex flex-wrap items-center gap-3 text-sm">Saved. You can add the other papers any day. <Button size="sm" nativeButton={false} render={<Link href={`/documents/${finished}`} />}>Open this car</Button></p>}
              </CardContent>
            </Card>
          )}
          {/* right after saving (the folder is made with the car), even while the photos upload */}
          {(saved || ready) && <SellerStep plate={saved ?? plate} onTyped={setSellerTyped} onSaved={() => setSellerSaved((n) => n + 1)} />}
          {buyingPrices && (saved || ready) && <SellerPapers plate={saved ?? plate} uploading={queue.busy} sellerSaved={sellerSaved} />}
          <div className="flex flex-wrap gap-2 max-sm:[&>button]:h-12 max-sm:[&>button]:flex-1">
            {known && <Button type="button" variant="outline" size="lg" disabled={queue.busy} data-leaves onClick={() => go(1)}><ChevronLeft /> Back</Button>}
            <Button type="button" variant="outline" size="lg" disabled={queue.busy} data-leaves onClick={onAnother}><CarFront /> Add another car</Button>
          </div>
        </>
      )}
      {at === FINISH_STEP && <UploadBar progress={uploads} onSee={() => (document.getElementById("add-papers") ?? document.getElementById("add-car"))?.scrollIntoView({ behavior: "smooth" })} />}
    </div>
  );
}

/** The last step (18 Dec 2026): the seller's form, filled in right here by Buying (28 Dec 2026) or by the seller on a plain page (the link). */
function SellerStep({ plate, onTyped, onSaved }: { plate: string; onTyped: (typed: boolean) => void; onSaved: () => void }) {
  const [form, setForm] = useState<SellerFormStart | "loading" | "failed" | "saved" | null>(null);
  useEffect(() => () => onTyped(false), [onTyped]); // the form goes with this step
  const fill = () => { setForm("loading"); void sellerFormAction(plate).then((f) => setForm(f ?? "failed"), () => setForm("failed")); };
  const [link, setLink] = useState<{ url: string | null; why: string | null } | null>(null);
  useEffect(() => { void sellerLinkAction(plate).then(setLink, () => setLink({ url: null, why: "Could not open the seller's form. Use the Seller card on the car's page." })); }, [plate]);
  return (
    <Card>
      <CardHeader><CardTitle><Title tint="bg-indigo-600" icon={<UserRound />}>The seller&apos;s details</Title></CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">Fill it in here, or hand this device to the seller. Their form shows no company name.</p>
        <div className="flex flex-wrap gap-2">
          {(form === null || typeof form === "string") && <Button type="button" disabled={form === "loading"} onClick={fill}>{form === "loading" ? <Loader2 className="animate-spin" /> : <ClipboardList />} {form === "saved" ? "Change the details" : "Fill it in here"}</Button>}
          {link?.url ? <Button variant="outline" nativeButton={false} render={<a href={link.url} target="_blank" rel="noopener noreferrer" />}>Open the seller&apos;s form</Button>
            : <Button variant="outline" disabled>{link ? "Open the seller's form" : <><Loader2 className="animate-spin" /> Getting the form ready</>}</Button>}
          <Button variant="outline" nativeButton={false} render={<Link href={`/documents/${plate}?tab=documents#seller`} />}>Open the Seller card</Button>
        </div>
        {link?.why && <p className="text-amber-800 dark:text-amber-200">{link.why}</p>}
        {form === "failed" && <p className="text-destructive" role="alert">The form could not be opened. Check the internet, then try again.</p>}
        {form === "saved" && <p className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300" role="status"><Check className="size-4" aria-hidden /> The seller&apos;s details are saved.</p>}
        {form !== null && typeof form !== "string" && (
          <div className="max-w-xl space-y-4 border-t pt-4" onChange={() => onTyped(true)}>
            {form.owner && <p>Registered owner: <b>{form.owner}</b></p>}
            <SellerAnswersForm {...form} send={(answers) => fillSellerFormAction(plate, answers)} onSaved={() => { onTyped(false); setForm("saved"); onSaved(); }} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** The papers the seller signs, filled from the car as it was saved (22 Dec 2026). Read again when photos finish uploading (the engine and chassis
 *  numbers come from the checked CR), when the seller's form is saved here, and on coming back from the seller's form. What someone typed stays. */
function SellerPapers({ plate, uploading, sellerSaved }: { plate: string; uploading: boolean; sellerSaved: number }) {
  const [forms, setForms] = useState<BuyingForms | null | "failed">(null);
  const [tries, setTries] = useState(0);
  // back from the seller's form (it opens in its own tab): the address and ID the seller gave are filled in
  useEffect(() => {
    const back = () => { if (document.visibilityState === "visible") setTries((n) => n + 1); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);
  useEffect(() => {
    if (uploading) return;
    let gone = false;
    void buyingFormsAction(plate).then((f) => { if (!gone) setForms(f ?? "failed"); }, () => { if (!gone) setForms((was) => was ?? "failed"); });
    return () => { gone = true; };
  }, [plate, uploading, tries, sellerSaved]);
  if (forms === "failed") return <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">The acknowledgment receipt and the agreement could not be filled in. <button type="button" className="underline underline-offset-2" onClick={() => { setForms(null); setTries((n) => n + 1); }}>Try again</button>, or open them on the car&apos;s page.</p>;
  if (!forms) return <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status"><Loader2 className="size-4 animate-spin" aria-hidden /> {uploading ? "The acknowledgment receipt and the agreement show here once the photos are uploaded." : "Filling in the acknowledgment receipt and the agreement..."}</p>;
  const ar = <FoldCard icon={<FileSignature />} tint="bg-yellow-700" key="ar" id="buying-ar" title="Acknowledgment receipt" hint="the seller signs when paid"><CardContent><BuyingArForm plate={plate} initial={forms.ar} receivers={forms.receivers} /></CardContent></FoldCard>;
  const agreement = <FoldCard icon={<FileSignature />} tint="bg-yellow-700" key="agreement" id="agreement" title="Agreement" hint="when the car is only reserved"><CardContent><AgreementForm plate={plate} initial={forms.agreement} receivers={forms.receivers} /></CardContent></FoldCard>;
  return <div className={FOLDS}>{forms.payment === "reserved" ? [agreement, ar] : [ar, agreement]}</div>;
}
