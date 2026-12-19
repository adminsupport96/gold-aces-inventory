"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { markReleasedAction } from "./actions";

/** "Papers given to <salesperson>": one press, after the originals are in the salesperson's hands. */
export function GivenButton({ id, plate, to }: { id: string; plate: string; to: string }) {
  const [error, setError] = useState<string | null>(null), [busy, start] = useTransition();
  const router = useRouter();
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button size="sm" disabled={busy} onClick={() => start(async () => { const r = await markReleasedAction({ id, plate }); if (r.ok) router.refresh(); else setError(r.error); })}>{busy ? "Saving…" : `Papers given to ${to}`}</Button>
      {error && <span role="alert" className="text-sm text-destructive">{error}</span>}
    </span>
  );
}
