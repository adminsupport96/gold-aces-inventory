"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CarFront } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { openFromSheetAction } from "../actions";

/** A car on the sheet with nothing saved in the app yet: its record is made from its row, then the page shows it. */
export function FromSheet({ plate }: { plate: string }) {
  const router = useRouter();
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    openFromSheetAction(plate).then((r) => { if (r.ok) router.refresh(); else setFailed(r.message); }, () => setFailed("Try again in a moment."));
  }, [plate, router]);
  return <EmptyState icon={CarFront} title={failed ? `${plate} could not be opened` : `Opening ${plate}…`} description={failed ?? "Getting it from the sheet."} />;
}
