"use client";

import { useState } from "react";
import { Camera, Check, CircleAlert, ImageUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { CameraCapture } from "@/components/shared/camera-capture";
import { idExpires, OTHER_ID, SELLER_IDS, type SellerIdReading } from "@/lib/docs/seller-id";
import { IMAGE_ACCEPT, prepareImage } from "../upload-photos";

export interface SellerIdValue { seller_id_type: string; seller_id_no: string; seller_id_expiry: string }
export type IdSide = "front" | "back";
const SIDES: [IdSide, string][] = [["front", "Front"], ["back", "Back (if it has one)"]];

/**
 * The seller's ID (the owner, 21 Dec 2026): a photo of its front, and of its back when it has one; a Philippine primary ID or Others typed by
 * hand, its number and its expiry. The front's photo is read to fill the empty boxes and to say whether it names the CR's owner.
 */
export function SellerId({ value, onChange, photos, onPhotos, crOwner }: { value: SellerIdValue; onChange: (v: SellerIdValue) => void; photos: Partial<Record<IdSide, File>>; onPhotos: (p: Partial<Record<IdSide, File>>) => void; crOwner: string }) {
  const [camera, setCamera] = useState<IdSide | null>(null);
  const [others, setOthers] = useState(false);
  const [read, setRead] = useState<{ busy: boolean; note: string | null; nameMatches: boolean | null }>({ busy: false, note: null, nameMatches: null });
  const listed = SELLER_IDS.some((i) => i.name === value.seller_id_type);
  const choice = listed ? value.seller_id_type : others || value.seller_id_type ? OTHER_ID : "";
  const set = (k: keyof SellerIdValue, v: string) => onChange({ ...value, [k]: v });

  function choose(side: IdSide, file: File) {
    onPhotos({ ...photos, [side]: file });
    if (side === "front") void readFront(file);
  }
  async function readFront(original: File) {
    setRead({ busy: true, note: null, nameMatches: null });
    try {
      const body = new FormData();
      body.append("file", await prepareImage(original), original.name);
      body.append("kind", "id"); body.append("owner", crOwner);
      const res = await fetch("/api/docs/scan-car", { method: "POST", body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setRead({ busy: false, note: data.error ?? "The ID could not be read. Choose it and type its number.", nameMatches: null }); return; }
      const r = data as SellerIdReading;
      // only the empty boxes are filled: what someone typed stays
      const next = { ...value };
      if (r.idType && !next.seller_id_type) next.seller_id_type = r.idType;
      if (r.idNo && !next.seller_id_no) next.seller_id_no = r.idNo;
      if (r.expiry && !next.seller_id_expiry) next.seller_id_expiry = r.expiry;
      onChange(next);
      setRead({ busy: false, nameMatches: r.nameMatches, note: r.idType ? "Filled from the photo: check the boxes against the ID." : "The ID's type was not recognised: choose it and type its number." });
    } catch { setRead({ busy: false, note: "The ID could not be read. Choose it and type its number.", nameMatches: null }); }
  }

  return (
    <div className="space-y-3 rounded-lg border border-dashed p-3 text-sm">
      <CameraCapture open={camera !== null} onOpenChange={(o) => { if (!o) setCamera(null); }} title={camera === "back" ? "Back of the ID" : "Front of the ID"} hint="Fit the whole ID inside the frame, flat and well lit." onPhoto={(f) => { if (camera) choose(camera, f); }} />
      <p className="font-medium">Seller&apos;s ID</p>
      <p className="text-xs text-muted-foreground">A Philippine primary ID of the registered owner. Add a photo of the front (and of the back if it has one): the front is read to fill the boxes below, and both go into the car&apos;s folder as the owner&apos;s ID when you save the car.</p>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        {SIDES.map(([side, label]) => (
          <div key={side} className="min-w-0 space-y-2 rounded-md bg-muted/50 p-2.5">
            <p className="font-medium">{label}</p>
            <input type="file" accept={IMAGE_ACCEPT} className="sr-only" id={`id-${side}`} aria-label={`Choose a photo of the ID's ${side}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) choose(side, f); }} />
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant={side === "front" ? "default" : "outline"} disabled={read.busy} onClick={() => setCamera(side)}><Camera /> Take a photo</Button>
              <Button type="button" size="sm" variant="outline" disabled={read.busy} onClick={() => document.getElementById(`id-${side}`)?.click()}><ImageUp /> Choose a photo</Button>
            </div>
            {photos[side] && <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Check className="size-3.5" aria-hidden /> Photo added. <button type="button" className="underline underline-offset-2" onClick={() => { const { [side]: _gone, ...rest } = photos; void _gone; onPhotos(rest); }}>Remove</button></p>}
          </div>
        ))}
      </div>
      {read.busy && <p className="flex items-center gap-2 text-xs text-muted-foreground" role="status"><Loader2 className="size-3.5 animate-spin" aria-hidden /> Reading the ID...</p>}
      {read.note && !read.busy && <p className="text-xs" role="status">{read.note}</p>}
      {read.nameMatches === true && <p className="flex items-center gap-1.5 text-xs text-emerald-800 dark:text-emerald-300"><Check className="size-3.5" aria-hidden /> The ID names the CR&apos;s owner ({crOwner}).</p>}
      {read.nameMatches === false && <p className="flex gap-1.5 rounded-md bg-amber-50 p-2 text-xs text-amber-900 dark:bg-amber-500/10 dark:text-amber-200" role="alert"><CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden /> The ID does not seem to name the CR&apos;s owner ({crOwner}). The seller on the deed must be the registered owner: check the name on the ID.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="u-seller_id_type">ID type</Label>
          <NativeSelect id="u-seller_id_type" value={choice} onChange={(e) => { const v = e.target.value; setOthers(v === OTHER_ID); set("seller_id_type", v === OTHER_ID ? "" : v); }}>
            <option value="">Choose…</option>
            {SELLER_IDS.map((i) => <option key={i.name} value={i.name}>{i.name}</option>)}
            <option value={OTHER_ID}>Others (type it)</option>
          </NativeSelect>
        </div>
        {choice === OTHER_ID && <div className="space-y-1.5"><Label htmlFor="u-seller_id_other">Which ID</Label><Input id="u-seller_id_other" maxLength={60} autoComplete="off" placeholder="e.g. Postal ID" value={value.seller_id_type} onChange={(e) => set("seller_id_type", e.target.value)} /></div>}
        <div className="space-y-1.5"><Label htmlFor="u-seller_id_no">ID number</Label><Input id="u-seller_id_no" maxLength={60} autoComplete="off" autoCapitalize="characters" value={value.seller_id_no} onChange={(e) => set("seller_id_no", e.target.value)} /></div>
        {idExpires(choice === OTHER_ID ? OTHER_ID : value.seller_id_type) && <div className="space-y-1.5"><Label htmlFor="u-seller_id_expiry">Expires</Label><Input id="u-seller_id_expiry" type="date" value={value.seller_id_expiry} onChange={(e) => set("seller_id_expiry", e.target.value)} /></div>}
      </div>
    </div>
  );
}
