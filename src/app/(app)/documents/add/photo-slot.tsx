"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, ImageUp } from "lucide-react";
import { ImageViewer } from "@/components/shared/image-viewer";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { turnPhoto } from "@/lib/docs/upright";
import { IMAGE_ACCEPT, prepareImage } from "../upload-photos";
import { PAIR } from "./phone";

const isPhoto = (f: File) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|hei[cf])$/i.test(f.name);
/** The browser cannot draw an iPhone's own photo format: it is only named. */
const drawable = (f: File) => !/hei[cf]$/i.test(f.type) && !/\.hei[cf]$/i.test(f.name);

/**
 * One photo to add (the CR, the OR, a side of the ID). On a computer: a dashed box that takes a dropped file, then the photo beside its check, so the
 * boxes are compared with the paper on the same screen. On a phone: two buttons.
 */
export function PhotoSlot({ id, title, note, what, file, busy: reading, first = true, onFile, onCamera, onRemove, children }: { id: string; title: string; note?: string; /** the photo, in words: "photo of the CR" */ what: string; file?: File; busy: boolean; /** its button is the gold one */ first?: boolean; onFile: (f: File) => void; onCamera: () => void; onRemove: () => void; children?: React.ReactNode }) {
  const [over, setOver] = useState(false);
  const [zoom, setZoom] = useState<string | null>(null);
  const [preparing, setPreparing] = useState(false);
  const busy = reading || preparing;
  const latest = useRef(onFile); // the other side of the ID may be added while this one is prepared
  useEffect(() => { latest.current = onFile; });
  /** A chosen file is shown and kept upright, as it will be sent. One that cannot be prepared goes on as it is, and the upload says why. */
  async function take(work: Promise<File>, orElse: File) { setPreparing(true); const f = await work.catch(() => orElse); setPreparing(false); latest.current(f); }
  const buttons = (
    <div className={cn("flex flex-wrap items-center gap-2", PAIR, !file && "lg:justify-center")}>
      <Button type="button" size="sm" variant={first && !file ? "default" : "outline"} disabled={busy} onClick={onCamera}><Camera /> Take a photo</Button>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => document.getElementById(id)?.click()}><ImageUp /> Choose a photo</Button>
    </div>
  );
  return (
    <div className={cn("min-w-0 space-y-2 max-lg:border-t max-lg:pt-3", file ? "lg:col-span-full lg:space-y-3 lg:border-t lg:pt-4" : "lg:grid lg:min-h-44 lg:content-center lg:justify-items-center lg:gap-1 lg:space-y-0 lg:rounded-xl lg:border lg:border-dashed lg:border-foreground/25 lg:p-4 lg:text-center", over && "lg:border-solid lg:border-primary lg:bg-primary/10")}
      onDragOver={(e) => { if (busy) return; e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); const f = Array.from(e.dataTransfer.files).find(isPhoto); if (f && !busy) void take(prepareImage(f), f); }}>
      <p className="font-medium lg:text-base">{title}{note && <span className={cn("font-normal text-muted-foreground lg:text-sm", !file && "lg:block")}> {note}</span>}</p>
      <input type="file" accept={IMAGE_ACCEPT} className="sr-only" id={id} aria-label={`Choose a ${what}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void take(prepareImage(f), f); }} />
      {!file ? <><div className="lg:mt-2">{buttons}</div><p className="mt-1.5 text-xs text-muted-foreground max-lg:hidden">or drop it here</p></> : (
        <div className={cn("space-y-2", drawable(file) && "lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:items-start lg:gap-4 lg:space-y-0")}>
          {drawable(file) && (
            <button type="button" aria-label={`Look closer at the ${what}`} className="max-lg:hidden lg:sticky lg:top-6 cursor-zoom-in overflow-hidden rounded-lg bg-background ring-1 ring-foreground/15 outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setZoom(URL.createObjectURL(file))}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img key={`${file.name}-${file.lastModified}-${file.size}`} alt="" className="max-h-72 w-full object-contain" ref={(el) => { if (!el) return; const url = URL.createObjectURL(file); el.src = url; return () => URL.revokeObjectURL(url); }} />
            </button>
          )}
          <div className="min-w-0 space-y-3">
            {buttons}
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Check className="size-3.5" aria-hidden /> {title.split(" (")[0]} photo added. <button type="button" className="underline underline-offset-2" onClick={onRemove}>Remove</button>
              {drawable(file) && <button type="button" className="underline underline-offset-2 max-lg:hidden" disabled={busy} onClick={() => void take(turnPhoto(file, 90), file)}>Turn</button>}</p>
            {children}
          </div>
        </div>
      )}
      {preparing && <p className="text-xs text-muted-foreground" role="status">Getting the photo ready…</p>}
      {zoom && <ImageViewer open onOpenChange={(o) => { if (!o) { URL.revokeObjectURL(zoom); setZoom(null); } }} src={zoom} name={title} />}
    </div>
  );
}
