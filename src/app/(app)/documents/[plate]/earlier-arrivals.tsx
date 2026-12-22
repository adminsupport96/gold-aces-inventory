import { ExternalLink, History } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { loadEarlierArrivals } from "@/lib/docs/rebuy";
import { DOC_LABELS, type DocType } from "@/lib/docs/types";

const day = (iso: string | null) => (iso ? new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }) : null);

/** A car Gold Aces sold and bought back, or that came back without a sale: its earlier time round (the folder, the papers, the approval, the buyer), read only. Nothing when there is none. */
export async function EarlierArrivals({ plate, seesSales }: { plate: string; seesSales: boolean }) {
  const list = await loadEarlierArrivals(plate);
  if (!list.length) return null;
  return (
    <>
      {list.map((a) => {
        const files = a.files.filter((f) => seesSales || !f.payment); // the first sale's payment papers: the roles that see sales
        return (
          <Card key={a.id} id={`earlier-${a.id}`}>
            <CardHeader><CardTitle className="flex items-center gap-2"><History className="size-5" aria-hidden /> Earlier arrival{a.soldOn ? ` · sold ${day(a.soldOn)}` : ""}</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-muted-foreground">{a.soldOn || a.buyer ? "Gold Aces sold this car before and bought it back. This is its first time round, kept as it was: read only." : "This car left Gold Aces and came back. This is its earlier time round, kept as it was: read only."}</p>
              <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-3">
                {seesSales && <div><dt className="text-xs text-muted-foreground">Sold to</dt><dd>{a.buyer || "—"}</dd></div>}
                <div><dt className="text-xs text-muted-foreground">Papers approved</dt><dd>{day(a.approvedAt) ?? "—"}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Its folder</dt><dd>{a.folderUrl ? <a href={a.folderUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2">{a.folderName ?? "Open in Drive"} <ExternalLink className="size-3.5" aria-hidden /></a> : (a.folderName ?? "—")}</dd></div>
              </dl>
              <details open={files.length <= 12}>
                <summary className="cursor-pointer font-medium">{files.length} {files.length === 1 ? "paper" : "papers"}</summary>
                {files.length === 0 ? <p className="mt-2 text-muted-foreground">No papers were in its folder.</p> : (
                  <ul className="mt-2 divide-y rounded-lg ring-1 ring-foreground/10">
                    {files.map((f) => (
                      <li key={f.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                        <span className="min-w-0 flex-1 break-all">{f.url ? <a href={f.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">{f.filename}</a> : f.filename}</span>
                        <span className="text-xs text-muted-foreground">{f.types.map((t) => DOC_LABELS[t as DocType] ?? t).join(", ") || "Not sorted"}{f.payment ? " · payment" : ""}{f.at ? ` · ${day(f.at)}` : ""}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </details>
            </CardContent>
          </Card>
        );
      })}
    </>
  );
}
