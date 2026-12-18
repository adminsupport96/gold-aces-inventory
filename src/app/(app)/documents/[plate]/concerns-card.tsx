import { MessageSquareWarning } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatManilaDateTime } from "@/lib/dates";
import { fixesConcerns, openConcerns } from "@/lib/docs/concerns";
import type { Role } from "@/lib/roles";
import { FixConcern, RaiseConcernForm } from "./concern-buttons";

/** "Raise a concern" (18 Dec 2026): a detail of this car looks wrong. The Buying team is told on Telegram; open concerns show here until fixed. */
export async function ConcernsCard({ plate, role }: { plate: string; role: Role }) {
  const open = await openConcerns(plate).catch(() => null);
  return (
    <Card id="concerns">
      <CardHeader><CardTitle className="flex items-center gap-2"><MessageSquareWarning className="size-5" aria-hidden /> Concerns{open?.length ? ` (${open.length})` : ""}</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">
        {open === null && <p className="text-muted-foreground">Concerns cannot be shown just now (the database change 20261218000200 may not be applied yet).</p>}
        {open?.map((c) => (
          <div key={c.id} className="space-y-1 rounded-lg bg-amber-50 p-3 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
            <p>{c.note}</p>
            <p className="text-xs">Raised by {c.raisedBy}, {formatManilaDateTime(c.raisedAt)}.</p>
            {fixesConcerns(role) && <FixConcern id={c.id} plate={plate} />}
          </div>
        ))}
        {open !== null && <RaiseConcernForm plate={plate} />}
      </CardContent>
    </Card>
  );
}
