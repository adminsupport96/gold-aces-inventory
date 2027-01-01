import Link from "next/link";
import { TriangleAlert } from "lucide-react";
import { docsProblems } from "@/lib/bible/sheet";

const warn = "space-y-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-500/10 dark:text-amber-200";
const title = "flex items-center gap-2 font-medium";

/** Car documents and the DOCS tab (31 Dec 2026): the owner's other app adds the cars there, so a car on it twice, or not on it, needs a person. */
export async function DocsSheetProblems() {
  const got = await docsProblems().catch((e: unknown) => ({ error: e instanceof Error ? e.message : "unknown" }));
  if (!got) return null;
  if ("error" in got) return <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">The DOCS tab could not be read ({got.error}).</p>;
  return (
    <>
      {got.repeated.length > 0 && (
        <div id="docs-twice" role="alert" className={warn}>
          <p className={title}><TriangleAlert className="size-4" aria-hidden /> On {got.tab} more than once</p>
          <p>Keep one row for each car.</p>
          <ul className="space-y-1">{got.repeated.map((r) => <li key={`${r.plate}-${r.rows[0]}`}><Link className="font-mono font-medium underline underline-offset-2" href={`/documents/${r.plate}`}>{r.plate}</Link> rows {r.rows.join(", ")}</li>)}</ul>
        </div>
      )}
      {got.missing.length > 0 && (
        <div id="docs-missing" role="alert" className={warn}>
          <p className={title}><TriangleAlert className="size-4" aria-hidden /> Not on {got.tab} yet</p>
          <p>Add them in the other app, or fix the arrival date.</p>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">{got.missing.map((plate) => <li key={plate}><Link className="font-mono font-medium underline underline-offset-2" href={`/documents/${plate}`}>{plate}</Link></li>)}</ul>
        </div>
      )}
    </>
  );
}
