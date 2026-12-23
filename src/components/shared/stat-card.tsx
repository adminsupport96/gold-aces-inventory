import { CardIcon } from "@/app/(app)/documents/[plate]/card-icon";

/** One number at the top of a page: its colored icon, its name, the number and a short line. `onClick`: it filters the list below. */
export function StatCard({ icon, tint, label, value, sub, tone = "", onClick }: { icon: React.ReactNode; tint: string; label: string; value: string | number; sub: React.ReactNode; tone?: string; onClick?: () => void }) {
  const Box = onClick ? "button" : "div";
  return (
    <Box {...(onClick ? { type: "button" as const, onClick } : {})} className="flex min-w-0 flex-col gap-1.5 rounded-xl p-3 text-left ring-1 ring-foreground/10 enabled:hover:bg-muted sm:p-4">
      <span className="flex items-center gap-2 text-sm text-muted-foreground"><CardIcon tint={tint}>{icon}</CardIcon><span className="min-w-0">{label}</span></span>
      <span className={`text-xl font-semibold tracking-tight tabular-nums sm:text-2xl ${tone}`}>{value}</span>
      <span className="text-xs text-muted-foreground">{sub}</span>
    </Box>
  );
}
