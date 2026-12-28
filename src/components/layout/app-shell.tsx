import { LiveRefresh } from "@/components/layout/live-refresh";
import { Brand } from "@/components/layout/brand";
import { AddCarButton } from "@/components/layout/add-car-button";
import { BottomTabBar } from "@/components/layout/bottom-tab-bar";
import { SidebarNav } from "@/components/layout/sidebar-nav";
import { TestModeNotice } from "@/components/layout/test-mode-notice";
import { UploadBar } from "@/components/layout/upload-bar";
import type { CurrentUser } from "@/lib/auth";
import { countAwaitingPrice } from "@/lib/cars/read";
import type { ModuleId } from "@/lib/navigation";
import { priceListTestMode } from "@/lib/pricelist/sheet";

/**
 * Wraps every signed-in page. From 1024 px: the sidebar, a rounded panel of its own (22 Dec 2026). Below that: a top bar (the logo
 * and Add a car) and a floating tab bar, with the person's name and settings in its More. The content is centred in a 72 rem column
 * and cleared of the fixed bars; a page with `wide-page` on it takes the whole window beside the sidebar instead. The page left behind
 * stays in the document with display none (cacheComponents), so a hidden `wide-page` must not count: hence `:not([style*=none])`.
 */
export async function AppShell({ user, children }: { user: CurrentUser; children: React.ReactNode }) {
  const name = user.fullName ?? user.email;
  // the number beside a menu entry: how many cars wait for a price
  const badges: Partial<Record<ModuleId, number>> = user.modules.includes("pricing") ? { pricing: await countAwaitingPrice() } : {};

  return (
    <div className="app-shell min-h-svh bg-page">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 p-2.5 pr-0 lg:block print:hidden">
        <SidebarNav role={user.role} modules={user.modules} name={name} badges={badges} />
      </aside>

      <div className="lg:pl-64 print:pl-0">
        <header className="sticky top-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center justify-between gap-3 bg-page/85 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-lg sm:px-6 lg:hidden print:hidden">
          <Brand mark />
          <AddCarButton role={user.role} modules={user.modules} />
        </header>

        <main className="mx-auto w-full max-w-6xl px-4 pt-2 pb-safe-bar sm:px-6 lg:px-8 lg:pt-10 lg:pb-10 lg:has-[.wide-page:not([style*=none])]:max-w-none lg:has-[.wide-page:not([style*=none])]:p-0 print:max-w-none print:p-0">
          <LiveRefresh />
          <UploadBar />
          {priceListTestMode() && <TestModeNotice />}
          {children}
        </main>
      </div>

      <BottomTabBar role={user.role} modules={user.modules} name={name} badges={badges} />
    </div>
  );
}
