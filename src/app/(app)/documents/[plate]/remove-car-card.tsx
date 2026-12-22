"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { removeUnitAction } from "../actions";
import { CardIcon, FoldMark } from "./card-icon";

/** Admin only. A car entered by mistake leaves Gold Aces: its record is archived (kept, with who and when), the Drive folder is never touched. */
export function RemoveCarCard({ plate, name }: { plate: string; name: string }) {
  const router = useRouter();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  async function remove() {
    setBusy(true);
    const r = await removeUnitAction(plate); // on success the server opens Car documents itself: only a refusal, or a folder left in Drive, comes back
    setBusy(false);
    if (r && !r.ok) { toast.error(r.message); setSure(false); }
    else if (r?.ok) { toast.warning(r.message, { duration: 15_000 }); router.push("/documents"); }
  }
  return (
    <Card id="remove-car" className="gap-0 py-0">
      <details className="group">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-3 font-heading text-base font-medium transition-colors hover:bg-muted max-lg:p-3"><CardIcon tint="bg-rose-600"><Trash2 /></CardIcon>Remove this car (Admin)<FoldMark /></summary>
      <CardContent className="pb-4 space-y-3 text-sm">
        <p className="text-muted-foreground">For a car added by mistake or twice. It leaves every list, and its photos stay in the Drive trash for 30 days. A car with an AR can&apos;t be removed.</p>
        {sure ? (
          <div className="space-y-2 rounded-lg bg-red-50 p-3 text-red-900 dark:bg-red-500/10 dark:text-red-200">
            <p className="font-medium">Remove {name} ({plate}) from the app? Its folder and photos go to the Drive trash.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive" disabled={busy} onClick={remove}>{busy ? "Removing…" : "Yes, remove this car"}</Button>
              <Button variant="ghost" disabled={busy} onClick={() => setSure(false)}>Keep it</Button>
            </div>
          </div>
        ) : <Button variant="outline" onClick={() => setSure(true)}><Trash2 /> Remove this car</Button>}
      </CardContent>
      </details>
    </Card>
  );
}
