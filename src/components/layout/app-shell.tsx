import { LiveRefresh } from "@/components/layout/live-refresh";
import { Brand } from "@/components/layout/brand";
import { AddCarButton } from "@/components/layout/add-car-button";
import { BottomTabBar } from "@/components/layout/bottom-tab-bar";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { TestModeNotice } from "@/components/layout/test-mode-notice";
import type { CurrentUser } from "@/lib/auth";
import { countAwaitingPrice } from "@/lib/cars/read";
import { addCarButton, type ModuleId } from "@/lib/navigation";
import { priceListTestMode } from "@/lib/pricelist/sheet";

/**
 * Wraps every signed-in page. From 1024 px: a fixed sidebar. Below that: a top bar (the logo
 * and Add a car) and a floating tab bar, with the person's name and settings in its More. The
 * content is centred in a 72 rem column and cleared of the fixed bars.
 */
export async function AppShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  const name = user.fullName ?? user.email;
  // the number beside a menu entry: how many cars wait for a price
  const badges: Partial<Record<ModuleId, number>> = user.modules.includes("pricing") ? { pricing: await countAwaitingPrice() } : {};
  // room under the page for the floating Add a car button
  const fab = addCarButton(user.role, user.modules, null);

  return (
    <div className="app-shell min-h-svh bg-page">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r bg-sidebar lg:block print:hidden">
        <SidebarNav role={user.role} modules={user.modules} name={name} badges={badges} />
      </aside>

      <div className="lg:pl-64 print:pl-0">
        <header className="sticky top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between gap-3 bg-page/85 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-lg sm:px-6 lg:hidden print:hidden">
          <Brand mark />
          <AddCarButton role={user.role} modules={user.modules} inHeader />
        </header>

        <main className={`mx-auto w-full max-w-6xl px-4 pt-2 sm:px-6 lg:px-8 lg:pt-10 print:max-w-none print:p-0 pb-safe-bar ${fab ? "lg:pb-24" : "lg:pb-10"}`}>
          <LiveRefresh />
          {priceListTestMode() && <TestModeNotice />}
          {children}
        </main>
      </div>

      <AddCarButton role={user.role} modules={user.modules} />
      <BottomTabBar role={user.role} modules={user.modules} name={name} badges={badges} />
    </div>
  );
}
