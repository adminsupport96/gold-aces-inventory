import { Card, CardContent } from "@/components/ui/card";

/** A paper to print, folded until it is needed. */
export function PaperFold({ id, title, hint, children }: { id: string; title: string; hint: string; children: React.ReactNode }) {
  return (
    <Card id={id} className="gap-0 py-0">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 p-4 font-heading text-base font-medium"><span>{title} <span className="text-sm font-normal text-muted-foreground">({hint})</span></span>
          <span className="ml-auto text-xs font-normal text-muted-foreground group-open:hidden">Show</span></summary>
        <CardContent className="pb-4">{children}</CardContent>
      </details>
    </Card>
  );
}
