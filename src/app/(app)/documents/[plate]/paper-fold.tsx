import { FileSignature } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { CardIcon, FoldMark } from "./card-icon";

/** A paper to print, folded until it is needed. */
export function PaperFold({ id, title, hint, children }: { id: string; title: string; hint: string; children: React.ReactNode }) {
  return (
    <Card id={id} className="gap-0 py-0">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 p-4 font-heading text-base font-medium max-lg:p-3"><CardIcon tint="max-lg:bg-yellow-700" phoneOnly><FileSignature /></CardIcon><span className="max-lg:min-w-0 max-lg:flex-1">{title} <span className="text-sm font-normal text-muted-foreground max-lg:block max-lg:text-xs"><span className="max-lg:hidden">(</span>{hint}<span className="max-lg:hidden">)</span></span></span><FoldMark /></summary>
        <CardContent className="pb-4">{children}</CardContent>
      </details>
    </Card>
  );
}
