"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Tag } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CarName } from "@/components/shared/car-name";
import { Pill } from "@/components/shared/status-badge";
import type { AwaitingCar } from "@/lib/cars/read";
import { formatDate } from "@/lib/dates";
import type { DocsTone } from "@/lib/docs/summary";
import { CardIcon } from "../documents/[plate]/card-icon";
import { setFirstPriceAction } from "./actions";

/** Prices show with commas as they are typed: 458000 becomes 458,000. */
const fmt = (v: string) => { const d = v.replace(/\D/g, ""); return d === "" ? "" : Number(d).toLocaleString("en-PH"); };
const toNum = (v: string): number | null => { const t = v.replace(/[₱,\s]/g, ""); return /^\d+$/.test(t) && Number(t) > 0 ? Number(t) : null; };

type Papers = Record<string, { label: string; tone: DocsTone }>;

export function PriceBoard({ cars, papers = {}, bodies = {} }: { cars: AwaitingCar[]; papers?: Papers; bodies?: Record<string, string> }) {
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-3"><CardIcon tint="bg-orange-600"><Tag /></CardIcon> Waiting for a price <Pill tone="amber">{cars.length}</Pill></CardTitle></CardHeader>
      <CardContent><ul className="divide-y">{cars.map((c) => <li key={c.plate}><Row car={c} papers={papers[c.plate]} body={bodies[c.plate] ?? ""} /></li>)}</ul></CardContent>
    </Card>
  );
}

function Row({ car, papers, body }: { car: AwaitingCar; papers?: Papers[string]; body: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [price, setPrice] = useState("");
  const [target, setTarget] = useState("");
  const name = [car.year, car.make, car.model].filter(Boolean).join(" ");
  const tooHigh = toNum(price) !== null && toNum(target) !== null && toNum(target)! > toNum(price)!;
  const ready = toNum(price) !== null && (target.trim() === "" || toNum(target) !== null) && !tooHigh;
  const save = () => start(async () => {
    const r = await setFirstPriceAction({ plate: car.plate, listPrice: toNum(price) ?? 0, targetPrice: toNum(target) });
    if (r.ok) { toast.success(r.message); router.refresh(); } else toast.error(r.error);
  });
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1">
        <CarName body={body} name={name} plate={car.plateDisplay} href={`/documents/${car.plate}`} />
        <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground sm:pl-14">{[car.color, car.mileage, car.arrived && `Arrived ${formatDate(car.arrived)}`].filter(Boolean).join(" · ")}{papers && <Pill tone={papers.tone}>{papers.label}</Pill>}</p>
      </div>
      <div className="space-y-1 sm:w-40"><Label htmlFor={`p-${car.plate}`}>Price</Label><Input id={`p-${car.plate}`} inputMode="numeric" value={price} onChange={(e) => setPrice(fmt(e.target.value))} placeholder="₱ 458,000" /></div>
      <div className="space-y-1 sm:w-40"><Label htmlFor={`t-${car.plate}`}>Target (optional)</Label><Input id={`t-${car.plate}`} inputMode="numeric" value={target} onChange={(e) => setTarget(fmt(e.target.value))} placeholder="₱ 450,000" aria-invalid={tooHigh} /></div>
      <Button onClick={save} disabled={!ready || pending}>{pending && <Loader2 className="animate-spin" />} Set price</Button>
    </div>
  );
}
