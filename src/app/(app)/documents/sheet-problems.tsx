import type { SheetProblem } from "@/lib/pricelist/sheet-rows";

/** Cells of the new units tab not in its format, each with what it should look like. The app does not take their values until they are fixed. */
export function SheetProblems({ problems, plate }: { problems: SheetProblem[]; plate?: string }) {
  return (
    <ul className="space-y-1">
      {problems.map((p) => (
        <li key={p.cell}>
          {plate && <span className="font-mono font-medium">{plate} </span>}
          <span className="font-medium">{p.tab ? `${p.tab} ` : ""}{p.cell}</span> ({p.heading}) says &ldquo;{p.value}&rdquo;: should be {p.expected}.
        </li>
      ))}
    </ul>
  );
}
