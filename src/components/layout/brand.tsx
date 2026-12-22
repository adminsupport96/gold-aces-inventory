import { cn } from "@/lib/utils";

/**
 * The Gold Aces logo (5 Dec 2026, cut from the owner's apple-icon.png): the side menu and the login page show the whole logo, a deeper gold
 * on a light page and the bright gold on a dark one (the page's theme decides); `mark` (the phone header, little room) shows only the spade.
 * `brand` marks what Hide brand hides (hide-brand.tsx, globals.css).
 * The whole logo is 5 times as wide as it is tall: at h-10 it fits the side menu (16rem less its padding).
 */
export function Brand({ className, mark = false }: { className?: string; mark?: boolean }) {
  if (mark) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src="/brand/gold-aces-mark.png" alt="Gold Aces" className={cn("brand h-7 w-auto shrink-0", className)} />;
  }
  return (
    <span className={cn("brand flex shrink-0", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/gold-aces-logo-dark.png" alt="Gold Aces" className="h-10 w-auto shrink-0 dark:hidden" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/gold-aces-logo-light.png" alt="" aria-hidden className="hidden h-10 w-auto shrink-0 dark:block" />
    </span>
  );
}
