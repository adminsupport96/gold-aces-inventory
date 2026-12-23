"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Download, FileX, Loader2, Printer, Search, X } from "lucide-react";
import { CarOutline } from "@/app/(app)/cars/car-art";
import { ImageViewer } from "@/components/shared/image-viewer";
import { Button } from "@/components/ui/button";
import type { OrcrPaper } from "@/lib/docs/orcr";

interface Found { cars: { plate: string; plateDisplay: string; name: string; color: string; body: string }[]; papers: { plate: string; orExpiry: string | null; files: OrcrPaper[] } | null }
const EVENT = "find-plate";
/** Shows a car's OR and CR from anywhere in the app (Car Inventory's side panel). */
export const findPlate = (plate: string) => window.dispatchEvent(new CustomEvent(EVENT, { detail: plate }));

const src = (id: string) => `/api/docs/file/${id}`;
/** Prints one photo by itself, turned upright, through a hidden page. */
function print(f: OrcrPaper) {
  const page = document.createElement("iframe");
  page.style.cssText = "position:fixed;width:0;height:0;border:0";
  document.body.append(page);
  const doc = page.contentDocument!, img = doc.createElement("img");
  doc.body.style.cssText = "margin:0;height:100vh;display:grid;place-items:center";
  img.style.cssText = f.rotation % 180 ? `max-width:100vh;max-height:100vw;transform:rotate(${f.rotation}deg)` : `max-width:100vw;max-height:100vh;transform:rotate(${f.rotation}deg)`;
  img.onload = () => { page.contentWindow!.focus(); page.contentWindow!.print(); setTimeout(() => page.remove(), 60_000); };
  img.onerror = () => page.remove();
  img.src = src(f.id);
  doc.body.append(img);
}
const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

/** Type a plate, see its OR and CR at once (the owner, 22 Dec 2026). The answer covers the page beside the sidebar until the box is cleared. */
export function PlateFinder() {
  const [q, setQ] = useState("");
  const [answer, setAnswer] = useState<{ q: string; found: Found | null } | null>(null);
  const [zoom, setZoom] = useState<OrcrPaper | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const pathname = usePathname(), [page, setPage] = useState(pathname);
  if (page !== pathname) { setPage(pathname); setQ(""); } // another page was opened: the answer goes
  const already = (plate: string) => () => { if (pathname === `/documents/${plate}`) setQ(""); }; // that car is the page behind: only the answer goes
  const asked = q.trim().length >= 2;

  useEffect(() => {
    const show = (e: Event) => setQ((e as CustomEvent<string>).detail);
    window.addEventListener(EVENT, show);
    return () => window.removeEventListener(EVENT, show);
  }, []);
  useEffect(() => {
    if (q.trim().length < 2) return;
    const stop = new AbortController();
    const wait = setTimeout(async () => {
      try {
        const r = await fetch(`/api/docs/find?q=${encodeURIComponent(q.trim())}`, { signal: stop.signal });
        setAnswer({ q, found: r.ok ? await r.json() as Found : null });
      } catch { if (!stop.signal.aborted) setAnswer({ q, found: null }); }
    }, 250);
    return () => { clearTimeout(wait); stop.abort(); };
  }, [q]);

  const ready = answer?.q === q ? answer : null, found = ready?.found;
  const car = found?.papers ? found.cars.find((c) => c.plate === found.papers!.plate) : undefined;
  const late = found?.papers?.orExpiry ? found.papers.orExpiry.slice(0, 10) < new Date().toLocaleDateString("en-CA") : false;

  return (
    <div onKeyDown={(e) => { if (e.key === "Escape" && q && !zoom) { setQ(""); box.current?.focus(); } }}>
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <input ref={box} type="text" autoComplete="off" spellCheck={false} aria-label="Type a plate to see its OR and CR" placeholder="Plate, for OR and CR" value={q} onChange={(e) => setQ(e.target.value)}
          className="h-9.5 w-full rounded-xl border bg-white pr-9 pl-9 text-[15px] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-[#2c2c2e]" />
        {q && <button type="button" aria-label="Clear the plate" onClick={() => { setQ(""); box.current?.focus(); }} className="absolute top-1/2 right-1.5 grid size-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-foreground/5"><X className="size-4" /></button>}
      </div>

      {asked && (
        <section aria-label="OR and CR" className="fixed inset-y-0 right-0 left-64 overflow-y-auto overscroll-contain bg-background text-base">
          {!ready ? <p role="status" className="flex items-center gap-2 p-8 text-muted-foreground"><Loader2 className="size-5 animate-spin" aria-hidden /> Looking for {q.trim().toUpperCase()}…</p>
            : !found ? <p role="alert" className="p-8">The search did not work. Try again in a moment.</p>
            : found.cars.length === 0 ? <div className="p-6"><h2 className="text-2xl font-bold tracking-tight">No car found</h2><p className="text-sm text-muted-foreground">Check the plate number.</p></div> : (
              <>
                {car && (
                  <header className="flex flex-wrap items-center gap-3 border-b px-6 py-5">
                    <div className="min-w-0 flex-1"><h2 className="text-2xl leading-8 font-bold tracking-tight">{car.plateDisplay}</h2><p className="text-sm text-muted-foreground">{[car.name, car.color].filter(Boolean).join(", ")}</p></div>
                    <Button variant="outline" nativeButton={false} render={<Link href={`/documents/${car.plate}`} onClick={already(car.plate)} />}>Open car</Button>
                  </header>
                )}
                <div className="mx-auto max-w-6xl p-6">
                  {found.cars.length > 1 && (
                    <div className="mb-6">
                      {!car && <h2 className="mb-3 text-xl font-bold tracking-tight">Which car?</h2>}
                      <div role="group" aria-label="Cars that match" className="flex flex-wrap gap-2">
                        {found.cars.map((c) => (
                          <button key={c.plate} type="button" aria-pressed={c.plate === car?.plate} onClick={() => setQ(c.plate)} className="flex items-center gap-3 rounded-xl bg-muted px-3.5 py-2 text-left text-sm outline-none hover:bg-secondary focus-visible:ring-3 focus-visible:ring-ring/60 aria-pressed:ring-2 aria-pressed:ring-foreground">
                            <CarOutline body={c.body} className="w-12" /><span><b className="block font-semibold">{c.plateDisplay}</b><span className="text-muted-foreground">{c.name}</span></span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {found.papers && (found.papers.files.length === 0 ? (
                    <div className="grid justify-items-center gap-3 rounded-2xl bg-muted px-6 py-16 text-center">
                      <FileX className="size-9 text-muted-foreground" strokeWidth={1.6} aria-hidden /><p className="text-lg font-semibold">No documents available</p>
                      <Button variant="outline" nativeButton={false} render={<Link href={`/documents/${found.papers.plate}?tab=documents`} onClick={already(found.papers.plate)} />}>Open its documents</Button>
                    </div>
                  ) : (
                    <div className="grid gap-6 xl:grid-cols-2">
                      {found.papers.files.map((f) => (
                        <figure key={f.id}>
                          <figcaption className="mb-2.5 flex items-end gap-2">
                            <span className="min-w-0 flex-1 text-sm text-muted-foreground"><b className="block text-base font-semibold text-foreground">{f.name}</b>
                              {f.or && found.papers!.orExpiry && <span className={`font-medium ${late ? "text-red-700 dark:text-red-400" : "text-green-800 dark:text-green-400"}`}>{late ? "Expired" : "Valid until"} {day(found.papers!.orExpiry)}</span>}{f.or && found.papers!.orExpiry && f.copy && ", "}{f.copy === "photocopy" ? "photocopy" : f.copy === "original" ? "original" : ""}</span>
                            <Button variant="outline" onClick={() => print(f)}><Printer /> Print</Button>
                            <Button variant="outline" nativeButton={false} render={<a href={`${src(f.id)}?download=1`} download />}><Download /> Download</Button>
                          </figcaption>
                          <button type="button" aria-label={`Look closer at the ${f.name}`} onClick={() => setZoom(f)} className="grid h-[62vh] w-full cursor-zoom-in place-items-center overflow-hidden rounded-2xl border-[1rem] border-secondary bg-secondary outline-none [container-type:size] focus-visible:ring-3 focus-visible:ring-ring/60">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={src(f.id)} alt={f.name} className={`object-contain ${f.rotation % 180 ? "size-[100cqmin]" : "h-[100cqh] w-[100cqw]"}`} style={{ rotate: `${f.rotation}deg` }} />
                          </button>
                        </figure>
                      ))}
                    </div>
                  ))}
                  {found.papers && found.papers.files.length > 0 && !found.papers.files.some((f) => /OR/.test(f.name)) && <p className="mt-5 text-sm text-muted-foreground">No OR yet.</p>}
                  {found.papers && found.papers.files.length > 0 && !found.papers.files.some((f) => /CR/.test(f.name)) && <p className="mt-5 text-sm text-muted-foreground">No CR yet.</p>}
                </div>
              </>
            )}
        </section>
      )}
      {zoom && <ImageViewer open onOpenChange={(o) => { if (!o) setZoom(null); }} src={src(zoom.id)} name={`${car?.plateDisplay ?? ""} ${zoom.name}`.trim()} rotation={zoom.rotation} />}
    </div>
  );
}
