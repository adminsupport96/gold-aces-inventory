import { LiveRefresh } from "@/components/layout/live-refresh";
import { Brand } from "@/components/layout/brand";
import { AddCarButton } from "@/components/layout/add-car-button";
import { BottomTabBar } from "@/components/layout/bottom-tab-bar";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { Badge } from "@/components/ui/badge";
import type { CurrentUser } from "@/lib/auth";
import { countAwaitingPrice } from "@/lib/cars/read";
import { ROLE_LABELS, addCarButton, type ModuleId } from "@/lib/navigation";
import { isAdmin } from "@/lib/roles";
import { priceListTestMode } from "@/lib/pricelist/sheet";

/**
 * Wraps every signed-in page. From 1024 px: a fixed sidebar. Below that: a top bar and a bottom
 * tab bar. The content is centred in a 72 rem column and cleared of the fixed bars.
 */
export async function AppShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  const name = user.fullName ?? user.email;
  // the number beside a menu entry: how many cars wait for a price
  const badges: Partial<Record<ModuleId, number>> = user.modules.includes("pricing") ? { pricing: await countAwaitingPrice() } : {};
  // room under the page for the floating Add a car button
  const fab = addCarButton(user.role, user.modules, null);

  return (
    <div className="min-h-svh bg-background">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r bg-sidebar lg:block print:hidden">
        <SidebarNav role={user.role} modules={user.modules} name={name} badges={badges} />
      </aside>

      <div className="lg:pl-64 print:pl-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b bg-background/95 px-4 backdrop-blur sm:px-6 lg:hidden print:hidden">
          <Brand mark />
          <div className="flex min-w-0 items-center gap-1">
            <span className="max-w-32 truncate text-sm font-medium sm:max-w-48">{name}</span>
            <Badge variant={isAdmin(user.role) ? "default" : "secondary"}>{ROLE_LABELS[user.role]}</Badge>
            <ThemeToggle />
          </div>
        </header>

        <main className={`mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-10 print:max-w-none print:p-0 ${fab ? "pb-[calc(9rem+env(safe-area-inset-bottom))] lg:pb-24" : "pb-safe-bar lg:pb-10"}`}>
          <LiveRefresh />
          {priceListTestMode() && <p className="mb-4 rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-950 dark:bg-amber-500/15 dark:text-amber-100 print:hidden" role="status">Test mode: the app is on a test copy of the price list sheet. New rows and prices go there, and the sheet changes no car here.</p>}
          {children}
        </main>
      </div>

      <AddCarButton role={user.role} modules={user.modules} />
      <BottomTabBar role={user.role} modules={user.modules} name={name} badges={badges} />
    </div>
  );
}
