import { MessageSquareWarning } from "lucide-react";
import { CardContent } from "@/components/ui/card";
import { formatManilaDateTime } from "@/lib/dates";
import { fixesConcerns, openConcerns } from "@/lib/docs/concerns";
import type { Role } from "@/lib/roles";
import { FixConcern, RaiseConcernForm } from "./concern-buttons";
import { FoldCard } from "./fold-card";

/** "Raise a concern" (18 Dec 2026): a detail of this car looks wrong. The Buying team is told on Telegram; open concerns show here until fixed. */
export async function ConcernsCard({ plate, role }: { plate: string; role: Role }) {
  const open = await openConcerns(plate).catch(() => null);
  return (
    <FoldCard id="concerns" icon={<MessageSquareWarning />} tint="bg-orange-600" title={`Concerns${open?.length ? ` (${open.length})` : ""}`} open={!!open?.length} className={open?.length ? "order-first" : "max-lg:order-first"}>
      <CardContent className="space-y-3 text-sm">
        {open === null && <p className="text-muted-foreground">Concerns can&apos;t be shown just now. Try again later.</p>}
        {open?.map((c) => (
          <div key={c.id} className="space-y-1 rounded-lg bg-amber-50 p-3 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
            <p>{c.note}</p>
            <p className="text-xs">Raised by {c.raisedBy}, {formatManilaDateTime(c.raisedAt)}.</p>
            {fixesConcerns(role) && <FixConcern id={c.id} plate={plate} />}
          </div>
        ))}
        {open !== null && <RaiseConcernForm plate={plate} />}
      </CardContent>
    </FoldCard>
  );
}
