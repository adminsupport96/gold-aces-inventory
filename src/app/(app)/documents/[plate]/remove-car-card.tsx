"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { removeUnitAction } from "../actions";
import { CardIcon, FoldMark } from "./card-icon";

/** Admin only. Clears what the app saved on the car and its papers. A car on the sheet stays, with only what its row says; any other leaves the app. */
export function RemoveCarCard({ plate, name }: { plate: string; name: string }) {
  const router = useRouter();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  async function remove() {
    setBusy(true);
    const r = await removeUnitAction(plate); // a car that left the app: the server opens Documents itself, unless its Drive folder is still there
    setBusy(false); setSure(false);
    if (r && !r.ok) toast.error(r.message);
    else if (r?.ok) { (r.folderLeft ? toast.warning : toast.success)(r.message, { duration: 15_000 }); if (r.stays) router.refresh(); else router.push("/documents"); }
  }
  return (
    <Card id="remove-car" className="gap-0 py-0">
      <details className="group">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-3 font-heading text-base font-medium transition-colors hover:bg-muted max-lg:p-3"><CardIcon tint="bg-rose-600"><Trash2 /></CardIcon>Clear this car&apos;s data (Admin)<FoldMark /></summary>
      <CardContent className="pb-4 space-y-3 text-sm">
        <p className="text-muted-foreground">Deletes what is saved here. A car still on the sheet stays; to remove it fully, delete its rows there too. Sold cars and cars with an AR can&apos;t be cleared.</p>
        {sure ? (
          <div className="space-y-2 rounded-lg bg-red-50 p-3 text-red-900 dark:bg-red-500/10 dark:text-red-200">
            <p className="font-medium">Clear {name} ({plate})? Its details, seller and documents go. Its Drive folder stays in the trash for 30 days.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive" disabled={busy} onClick={remove}>{busy ? "Clearing…" : "Yes, clear it"}</Button>
              <Button variant="ghost" disabled={busy} onClick={() => setSure(false)}>Keep it</Button>
            </div>
          </div>
        ) : <Button variant="outline" onClick={() => setSure(true)}><Trash2 /> Clear this car&apos;s data</Button>}
      </CardContent>
      </details>
    </Card>
  );
}
