"use client";

import { useState } from "react";
import { Check, CircleAlert, IdCard, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { CameraCapture } from "@/components/shared/camera-capture";
import { sameName } from "@/lib/docs/names";
import { idExpires, listedId, OTHER_ID, SELLER_IDS, type SellerIdReading } from "@/lib/docs/seller-id";
import { cn } from "@/lib/utils";
import { prepareImage } from "../upload-photos";
import { CARD, Title } from "./phone";
import { PhotoSlot } from "./photo-slot";

export interface SellerIdValue { seller_id_type: string; seller_id_no: string; seller_id_expiry: string }
export type IdSide = "front" | "back";
const SIDES: [IdSide, string][] = [["front", "Front"], ["back", "Back (if it has one)"]];

/** The ID's type: a listed one, or Others with its name typed. Also on the seller's own form. `label`: the seller's words for it. */
export function IdTypeField({ idPrefix, value, onChange, label = "ID type", error }: { idPrefix: string; value: string; onChange: (type: string, picked: boolean) => void; label?: string; error?: string }) {
  const [others, setOthers] = useState(false);
  const choice = listedId(value)?.name ?? (others || value ? OTHER_ID : "");
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-id_type`}>{label}</Label>
        <NativeSelect id={`${idPrefix}-id_type`} value={choice} aria-invalid={!!error || undefined} onChange={(e) => { const v = e.target.value; setOthers(v === OTHER_ID); onChange(v === OTHER_ID ? "" : v, v !== ""); }}>
          <option value="">Choose…</option>
          {SELLER_IDS.map((i) => <option key={i.name} value={i.name}>{i.name}</option>)}
          <option value={OTHER_ID}>Others (type it)</option>
        </NativeSelect>
      </div>
      {choice === OTHER_ID && <div className="space-y-1.5"><Label htmlFor={`${idPrefix}-id_other`}>Which ID</Label><Input id={`${idPrefix}-id_other`} maxLength={60} autoComplete="off" placeholder="e.g. Barangay ID" value={value} onChange={(e) => onChange(e.target.value, true)} /></div>}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </>
  );
}

/**
 * The seller's ID (the owner, 21 Dec 2026): its type is chosen first, then a photo of its front, and of its back when it has one; its number and
 * its expiry. The front's photo is read for that type to fill the empty boxes, to give the holder's name (into the CR owner's box when empty)
 * and to say whether it names the CR's owner. `company`: the CR names a company, so it is the ID of who signs for it. `co`: the co-owner's, with their name to type (`crOwner` is then that name).
 */
export function SellerId({ co, company = false, onHolder, value, onChange, photos, onPhotos, crOwner, onOwnerName, address, onAddress }: { co?: { error?: string; onRemove: () => void }; company?: boolean; /** the name on the ID, as read or corrected */ onHolder?: (name: string) => void; value: SellerIdValue; onChange: (v: SellerIdValue) => void; photos: Partial<Record<IdSide, File>>; onPhotos: (p: Partial<Record<IdSide, File>>) => void; crOwner: string; onOwnerName: (name: string, /** the CR may have filled the box while the ID was read: it stays */ onlyIfEmpty?: boolean) => void; address: string; onAddress: (address: string) => void }) {
  const p = co ? "co-" : "", whose = co ? "the co-owner" : "the CR's owner";
  const [camera, setCamera] = useState<IdSide | null>(null);
  const [chosen, setChosen] = useState(!!value.seller_id_type); // Others with its name not typed yet still counts as chosen
  const [read, setRead] = useState<{ busy: boolean; note: string | null; name: string | null; /** the CR owner's box holds this name: it was empty, and follows a correction here */ ownerFilled?: boolean; nameCut?: boolean; nameMatches: boolean | null }>({ busy: false, note: null, name: null, nameMatches: null });
  const set = (k: keyof SellerIdValue, v: string) => onChange({ ...value, [k]: v });

  /** The name corrected by hand: compared with the CR's owner again, or put in the owner's box when that one came from the ID. */
  function editName(name: string) {
    const ownerFilled = !crOwner.trim() || (!!read.ownerFilled && crOwner === read.name);
    if (ownerFilled) onOwnerName(name);
    onHolder?.(name);
    setRead((r) => ({ ...r, name, ownerFilled, nameCut: false, nameMatches: ownerFilled || !name.trim() ? null : sameName(name, crOwner) }));
  }

  function choose(side: IdSide, file: File) {
    onPhotos({ ...photos, [side]: file });
    if (side === "front") void readFront(file);
  }
  async function readFront(original: File) {
    setRead({ busy: true, note: null, name: null, nameMatches: null });
    try {
      const body = new FormData();
      body.append("file", await prepareImage(original), original.name);
      body.append("kind", "id"); body.append("owner", crOwner); body.append("type", value.seller_id_type);
      const res = await fetch("/api/docs/scan-car", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setRead({ busy: false, note: data.error ?? "The ID could not be read. Type its number.", name: null, nameMatches: null }); return; }
      const r = data as SellerIdReading;
      // only the empty boxes are filled: what someone typed stays
      const next = { ...value };
      if (r.idNo && !next.seller_id_no) next.seller_id_no = r.idNo;
      if (r.expiry && !next.seller_id_expiry) next.seller_id_expiry = r.expiry;
      onChange(next);
      if (r.name && !crOwner.trim()) onOwnerName(r.name, true);
      onHolder?.(r.name ?? "");
      onAddress(r.address ?? ""); // a new photo's address replaces the last one's
      const got = [r.idNo && "number", r.expiry && "expiry", r.name && "name", r.address && "address"].filter(Boolean);
      setRead({ busy: false, name: r.name, ownerFilled: !!r.name && !crOwner.trim(), nameCut: r.nameCut, nameMatches: r.nameMatches, note: got.length ? `Read from the photo: ${got.join(", ")}. Check them against the ID.` : "The photo could not be read. Type the ID's number." });
    } catch { setRead({ busy: false, note: "The ID could not be read. Type its number.", name: null, nameMatches: null }); }
  }

  return (
    <div className={cn("space-y-3 text-sm", CARD)}>
      <CameraCapture open={camera !== null} onOpenChange={(o) => { if (!o) setCamera(null); }} title={camera === "back" ? "Back of the ID" : "Front of the ID"} hint="The whole ID in the frame, flat and well lit." onPhoto={(f) => { if (camera) choose(camera, f); }} />
      <p className="font-medium"><Title tint="bg-indigo-600" icon={<IdCard />}>{co ? "Co-owner" : "Seller's ID"}</Title></p>
      {co && <div className="space-y-1.5"><Label htmlFor="u-co_owner_name">Co-owner&apos;s full name *</Label>
        <Input id="u-co_owner_name" maxLength={160} autoComplete="off" autoCapitalize="characters" value={crOwner} aria-invalid={!!co.error || undefined} onChange={(e) => { const v = e.target.value; onOwnerName(v); setRead((r) => ({ ...r, nameMatches: r.name && v.trim() ? sameName(r.name, v) : null })); }} />
        {co.error && <p className="text-xs text-destructive">{co.error}</p>}
        <button type="button" className="text-xs underline underline-offset-2" onClick={co.onRemove}>Remove the co-owner</button></div>}
      <p className="text-xs text-muted-foreground">Choose the ID type, then add the front, and the back if it has one.{company && " The car is under a company: use the ID of who signs for it."}</p>
      <div className="grid gap-4 sm:grid-cols-2"><IdTypeField idPrefix={`${p}u-seller`} value={value.seller_id_type} onChange={(t, picked) => { setChosen(picked); set("seller_id_type", t); }} /></div>
      {chosen && <>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        {SIDES.map(([side, label]) => (
          <PhotoSlot key={side} id={`${p}id-${side}`} title={label} what={`photo of the ${co ? "co-owner's " : ""}ID's ${side}`} file={photos[side]} busy={read.busy} first={side === "front"} onFile={(f) => choose(side, f)} onCamera={() => setCamera(side)}
            onRemove={() => { const { [side]: _gone, ...rest } = photos; void _gone; onPhotos(rest); }} />
        ))}
      </div>
      {read.busy && <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status"><Loader2 className="size-3.5 animate-spin" aria-hidden /> Reading the ID...</p>}
      {read.note && !read.busy && <p className="text-xs" role="status">{read.note}</p>}
      {read.note && !read.busy && <div className="grid gap-4 sm:grid-cols-2">
        {!co && <div className="space-y-1.5"><Label htmlFor="u-id_name">Name on the ID</Label><Input id="u-id_name" maxLength={160} autoComplete="off" autoCapitalize="characters" value={read.name ?? ""} onChange={(e) => editName(e.target.value)} /></div>}
        <div className="space-y-1.5"><Label htmlFor={`${p}u-id_address`}>Address on the ID</Label><Input id={`${p}u-id_address`} maxLength={300} autoComplete="off" autoCapitalize="characters" value={address} onChange={(e) => onAddress(e.target.value)} /><p className="text-xs text-muted-foreground">{co ? "Saved as the co-owner's address." : company ? "Not saved: the company's address comes from the CR." : "Saved as the owner's address when the CR gives none."}</p></div>
      </div>}
      {read.nameCut && !read.busy && <p className="flex gap-1.5 rounded-md bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200" role="alert"><CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden /> Glare hides part of the name. Take the front again away from the light, or check the name against the ID.</p>}
      {!company && read.nameMatches === true && <p className="flex items-center gap-1.5 text-xs text-emerald-800 dark:text-emerald-300"><Check className="size-3.5" aria-hidden /> The ID names {whose} ({crOwner}).</p>}
      {!company && read.nameMatches === false && <p className="flex gap-1.5 rounded-md bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200" role="alert"><CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden /> This ID may not name {whose} ({crOwner}).{co ? "" : " The seller must be the registered owner."} Check the name.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5"><Label htmlFor={`${p}u-seller_id_no`}>ID number</Label><Input id={`${p}u-seller_id_no`} maxLength={60} autoComplete="off" autoCapitalize="characters" value={value.seller_id_no} onChange={(e) => set("seller_id_no", e.target.value)} /></div>
        {idExpires(value.seller_id_type || OTHER_ID) && <div className="space-y-1.5"><Label htmlFor={`${p}u-seller_id_expiry`}>Expires</Label><Input id={`${p}u-seller_id_expiry`} type="date" value={value.seller_id_expiry} onChange={(e) => set("seller_id_expiry", e.target.value)} /></div>}
      </div>
      </>}
    </div>
  );
}
