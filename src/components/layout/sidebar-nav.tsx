"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { ChevronRight, ChevronsUpDown, Ellipsis, Eye, EyeOff, KeyRound, LogOut, Moon, Send, Sun, type LucideIcon } from "lucide-react";
import { Brand } from "@/components/layout/brand";
import { ChangePasswordButton } from "@/components/layout/change-password-button";
import { useHideBrand } from "@/components/layout/hide-brand";
import { TINT } from "@/components/layout/nav-tint";
import { PlateFinder } from "@/components/layout/plate-finder";
import { InstallButton } from "@/components/pwa/install-button";
import { logout } from "@/lib/auth-actions";
import { isActivePath, ROLE_LABELS, sideMenu, type ModuleId, type NavItem, type Role } from "@/lib/navigation";
import { cn } from "@/lib/utils";

interface Props {
  role: Role;
  /** the menu items this person has: their role's, plus or minus what the Admin changed */
  modules: ModuleId[];
  name: string;
  /** a number to show beside a menu entry (how many are waiting) */
  badges?: Partial<Record<ModuleId, number>>;
}

/** The computer's sidebar (from 1024 px): the plate search, the four big buttons, a short list, and the signed-in person with their settings. */
export function SidebarNav(props: Props) {
  // usePathname needs a Suspense boundary so pages can still be prepared ahead of time.
  return (
    <Suspense fallback={<View {...props} pathname={null} />}>
      <ActiveView {...props} />
    </Suspense>
  );
}

function ActiveView(props: Props) {
  return <View {...props} pathname={usePathname()} />;
}

const focus = "outline-none focus-visible:ring-3 focus-visible:ring-ring/60";
const row = cn("flex h-10 w-full items-center gap-2.5 rounded-xl px-2 text-left text-[15px] font-medium transition-colors hover:bg-foreground/5 aria-[current=page]:bg-foreground/10", focus);
const Dot = ({ icon: Icon, tint, small }: { icon: LucideIcon; tint: string; small?: boolean }) => (
  <span className={cn("grid shrink-0 place-items-center rounded-full text-white", small ? "size-7" : "size-8", tint)}><Icon className={small ? "size-4" : "size-4.5"} aria-hidden /></span>
);
const Count = ({ n }: { n: number }) => <span className="ml-auto min-w-5 rounded-full bg-red-600 px-1.5 text-center text-xs leading-5 font-semibold text-white tabular-nums">{n}<span className="sr-only"> waiting</span></span>;

function View({ role, modules, name, badges = {}, pathname }: Props & { pathname: string | null }) {
  const { big, rows, more } = sideMenu(role, modules);
  const [open, setOpen] = useState<"more" | "me" | null>(null);
  const { resolvedTheme, setTheme } = useTheme();
  const [brandHidden, toggleBrand] = useHideBrand();
  const showMore = open === "more" || more.some((i) => isActivePath(i.href, pathname));
  const waiting = more.reduce((n, i) => n + (badges[i.id] ?? 0), 0);
  const link = (i: NavItem) => (
    <li key={i.href}>
      <Link href={i.to ?? i.href} aria-current={isActivePath(i.href, pathname) ? "page" : undefined} className={row}>
        <Dot small icon={i.icon} tint={TINT[i.id] ?? "bg-zinc-500"} />{i.side ?? i.label}{!!badges[i.id] && <Count n={badges[i.id]!} />}
      </Link>
    </li>
  );
  const mine = "flex h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm font-medium hover:bg-foreground/5 [&_svg]:size-4 [&_svg]:text-muted-foreground";

  return (
    <div className="flex h-full flex-col rounded-[18px] border border-black/5 bg-[#f5f5f7] shadow-[0_1px_2px_rgb(0_0_0/0.03),0_8px_24px_rgb(0_0_0/0.04)] dark:border-white/10 dark:bg-[#1c1c1e]">
      <div className="px-3 pt-4 pb-3">
        <Brand className="mb-3 px-1.5 [&_img]:h-9" />
        {modules.includes("register") && <PlateFinder />}
      </div>

      <nav aria-label="Primary" className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        <ul className="grid grid-cols-2 gap-2 pt-0.5">
          {big.map((i) => {
            const on = isActivePath(i.href, pathname), tint = TINT[i.id] ?? "bg-zinc-500", dark = i.id === "add";
            return (
              <li key={i.href}>
                <Link href={i.to ?? i.href} aria-current={on ? "page" : undefined}
                  className={cn("flex h-19.5 flex-col justify-between rounded-[13px] p-2.5 text-sm font-semibold shadow-[0_0_0_1px_rgb(0_0_0/0.04),0_1px_3px_rgb(0_0_0/0.07)] transition-transform active:scale-[0.98]", focus,
                    on ? `${tint} ${dark ? "text-[#2b1f00]" : "text-white"}` : "bg-white dark:bg-[#2c2c2e]")}>
                  <span className="flex items-center justify-between">
                    <span className={cn("grid size-8 place-items-center rounded-full", on ? (dark ? "bg-[#2b1f00] text-[#f5b800]" : "bg-white/25 text-white") : `${tint} ${dark ? "text-[#2b1f00]" : "text-white"}`)}><i.icon className="size-4.5" aria-hidden /></span>
                    {!!badges[i.id] && <span className="pr-0.5 text-xl leading-none font-bold tabular-nums">{badges[i.id]}<span className="sr-only"> waiting</span></span>}
                  </span>
                  {i.side ?? i.label}
                </Link>
              </li>
            );
          })}
        </ul>
        <ul className="mt-3 space-y-0.5">
          {rows.map(link)}
          {more.length > 0 && (
            <li>
              <button type="button" aria-expanded={showMore} onClick={() => setOpen(open === "more" ? null : "more")} className={row}>
                <Dot small icon={Ellipsis} tint="bg-zinc-500" />More{waiting > 0 && !showMore && <Count n={waiting} />}
                <ChevronRight className={cn("size-4 text-muted-foreground transition-transform motion-reduce:transition-none", (waiting === 0 || showMore) && "ml-auto", showMore && "rotate-90")} aria-hidden />
              </button>
              {showMore && <ul className="mt-0.5 space-y-0.5 pl-3">{more.map(link)}</ul>}
            </li>
          )}
        </ul>
      </nav>

      <div className="shrink-0 p-2">
        {open === "me" && (
          <div id="my-app" className="mb-1.5 rounded-xl bg-white p-1.5 shadow-[0_0_0_1px_rgb(0_0_0/0.05)] dark:bg-[#2c2c2e]">
            <button type="button" className={cn(mine, focus)} onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>{resolvedTheme === "dark" ? <><Sun aria-hidden />Light mode</> : <><Moon aria-hidden />Dark mode</>}</button>
            <button type="button" className={cn(mine, focus)} onClick={toggleBrand}>{brandHidden ? <><Eye aria-hidden />Show brand</> : <><EyeOff aria-hidden />Hide brand</>}</button>
            <Link href="/telegram" className={cn(mine, focus)}><Send aria-hidden />My Telegram</Link>
            <ChangePasswordButton trigger={(show) => <button type="button" className={cn(mine, focus)} onClick={show}><KeyRound aria-hidden />Change my password</button>} />
            <form action={logout}><button type="submit" data-leaves="app" className={cn(mine, focus)}><LogOut aria-hidden />Log out</button></form>
          </div>
        )}
        <InstallButton className="mb-1.5 w-full" />
        <button type="button" aria-expanded={open === "me"} aria-controls="my-app" aria-label={`${name}, ${ROLE_LABELS[role]}: my settings`} onClick={() => setOpen(open === "me" ? null : "me")} className={cn("flex w-full items-center gap-2.5 rounded-xl p-2 text-left hover:bg-foreground/5", focus)}>
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#e3bf63] text-xs font-bold text-[#2b1f00]" aria-hidden>{name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("")}</span>
          <span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-[13px] font-semibold">{name}</span><span className="block truncate text-[13px] text-muted-foreground">{ROLE_LABELS[role]}</span></span>
          <ChevronsUpDown className="size-4 text-muted-foreground" aria-hidden />
        </button>
      </div>
    </div>
  );
}
