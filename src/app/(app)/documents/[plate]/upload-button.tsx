"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { Button } from "@/components/ui/button";
import { DOC_LABELS, type DocType } from "@/lib/docs/types";
import { finishAddAction } from "../actions";
import { photoNoteOf, UploadDropzone, useUploadQueue, type QueueItem } from "./bulk-upload";

let n = 0;
const savedAs = (i: QueueItem) => <p className="text-muted-foreground">Saved as: {i.pick ? (DOC_LABELS[i.pick as DocType] ?? i.pick) : "?"}{i.pick === "official_receipt" || i.pick === "certificate_of_registration" ? ". You'll check its details next." : "."}</p>;

/**
 * Upload the papers the car came with: drop or choose as many photos as you have (or take them on a phone). They go into this car's Drive folder one
 * after the other. The uploader says what each paper is; the OR and CR are then read and checked.
 */
export function UploadButton({ plate, className }: { plate: string; className?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const queue = useUploadQueue({
    concurrency: 2, screen: "in",
    process: async (file, item) => {
      const body = new FormData();
      body.set("plate", plate);
      body.set("file", file, "photo.jpg");
      body.set("label", `doc${++n}`);
      body.set("type", item.pick!);
      if (item.copy) body.set("copy", item.copy);
      const note = photoNoteOf(item);
      if (note) body.set("photo_note", note);
      const res = await fetch("/api/docs/add", { method: "POST", body });
      const json = (await res.json().catch(() => ({}))) as { result?: { types: string[]; flags: string[]; readStatus: string }; error?: string };
      if (!res.ok || !json.result) throw new Error(json.error ?? `The upload failed (error ${res.status}). Try again.`);
      return { types: json.result.types, flags: json.result.flags, message: json.result.readStatus === "failed" ? "Saved. It could not be read yet, so it will be read again." : undefined };
    },
    onFinished: async (saved) => {
      if (saved > 0) { await finishAddAction(plate).catch(() => undefined); toast.success(`${saved} ${saved === 1 ? "photo" : "photos"} put in the car's folder.`); }
      router.refresh();
    },
  });

  return (
    <>
      <Button size="sm" className={className} onClick={() => setOpen(true)}><Camera /> Upload documents</Button>
      <ResponsiveDialog open={open} onOpenChange={setOpen} size="lg" title="Upload the IN documents" description="The OR, the CR, the seller's ID, the deed of sale, the stencil. One photo per paper.">
        <UploadDropzone queue={queue} label="photos of the papers" inputId="car-upload" lines={savedAs} />
      </ResponsiveDialog>
    </>
  );
}
