"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { ChevronRight, Download, Ellipsis, EyeOff, KeyRound, LogOut, Moon, Send, type LucideIcon } from "lucide-react";
import { TINT } from "@/components/layout/nav-tint";
import { ChangePasswordButton } from "@/components/layout/change-password-button";
import { useHideBrand } from "@/components/layout/hide-brand";
import { useInstall } from "@/components/pwa/install-button";
import { installSteps } from "@/lib/install";
import { ResponsiveDialog } from "@/components/shared/responsive-dialog";
import { logout } from "@/lib/auth-actions";
import { isActivePath, ROLE_LABELS, tabBarItems, type ModuleId, type Role } from "@/lib/navigation";
import { cn } from "@/lib/utils";

interface Props {
  role: Role;
  /** the menu items this person has: their role's, plus or minus what the Admin changed */
  modules: ModuleId[];
  name: string;
  /** a number to show beside a menu entry (how many are waiting) */
  badges?: Partial<Record<ModuleId, number>>;
}

/**
 * The phone and tablet tab bar (below 1024 px): a floating bar with four tabs, each with its icon and one word, and a "More" sheet for the
 * rest, the person and their settings. It keeps clear of the iPhone home indicator.
 */
export function BottomTabBar(props: Props) {
  return (
    <Suspense fallback={<View {...props} pathname={null} />}>
      <ActiveView {...props} />
    </Suspense>
  );
}

function ActiveView(props: Props) {
  return <View {...props} pathname={usePathname()} />;
}

const tab = "relative flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-semibold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring";
const tabOn = (on: boolean) => cn(tab, on && "bg-primary/30");
const count = "min-w-4.5 rounded-full bg-red-600 px-1 text-center text-[11px] leading-4.5 font-semibold text-white tabular-nums";

const row = "flex w-full items-center gap-3 pl-3 text-left text-base outline-none focus-visible:bg-muted active:bg-muted";
/** What a row of More shows: a colored icon, its name, and what is at its end. */
function Row({ icon: Icon, tint, label, end }: { icon: LucideIcon; tint: string; label: string; end?: React.ReactNode }) {
  return (
    <>
      <span className={cn("grid size-8 shrink-0 place-items-center rounded-[0.55rem] text-white", tint)}><Icon className="size-4.5" aria-hidden /></span>
      <span className="flex min-h-12 flex-1 items-center gap-2 border-b pr-3 group-last/row:border-transparent"><span className="flex-1 font-medium">{label}</span>{end}</span>
    </>
  );
}
const Chevron = () => <ChevronRight className="size-4.5 text-muted-foreground/70" aria-hidden />;
function SwitchRow({ on, onToggle, ...rest }: { icon: LucideIcon; tint: string; label: string; on: boolean; onToggle: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={rest.label} onClick={onToggle} className={row}>
      <Row {...rest} end={<span className={cn("flex h-7 w-12 items-center rounded-full p-0.5 transition-colors", on ? "bg-green-600" : "bg-zinc-300 dark:bg-zinc-600")} aria-hidden><span className={cn("size-6 rounded-full bg-white shadow transition-transform motion-reduce:transition-none", on && "translate-x-5")} /></span>} />
    </button>
  );
}
function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return <section><h3 className="mb-1.5 ml-3 text-sm font-semibold text-muted-foreground">{title}</h3><ul className="overflow-hidden rounded-xl bg-card">{children}</ul></section>;
}
const item = "group/row";

/** Install app: the phone's own question where it has one (Chrome on Android), else the steps. Gone once installed. */
function InstallRow() {
  const { installed, install } = useInstall();
  const [steps, setSteps] = useState<string[] | null>(null);
  if (installed) return null;
  return (
    <li className={item}>
      <button type="button" className={row} aria-expanded={!!steps} onClick={install ?? (() => setSteps(steps ? null : installSteps(navigator.userAgent, navigator.maxTouchPoints)))}><Row icon={Download} tint="bg-emerald-600" label="Install app" end={<Chevron />} /></button>
      {steps && <ol className="list-decimal space-y-1 pr-4 pb-3 pl-18 text-sm">{steps.map((s) => <li key={s}>{s}</li>)}</ol>}
    </li>
  );
}

function View({ role, modules, name, badges = {}, pathname }: Props & { pathname: string | null }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  const [brandHidden, toggleBrand] = useHideBrand();
  const { tabs, more } = tabBarItems(role, modules);
  const moreActive = more.some((i) => isActivePath(i.href, pathname));
  const waiting = more.reduce((n, i) => n + (badges[i.id] ?? 0), 0);
  const groups = [...new Set(more.map((i) => i.group))];
  const close = () => setMoreOpen(false);

  return (
    <>
      <nav
        aria-label="Primary"
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom)/2)] z-40 mx-auto max-w-xl rounded-full border border-white/70 bg-card/80 shadow-[0_10px_30px_rgb(0_0_0/0.18)] backdrop-blur-xl backdrop-saturate-150 lg:hidden dark:border-white/10 print:hidden"
      >
        <ul className="flex h-16 items-stretch p-1">
          {tabs.map((i) => {
            const active = isActivePath(i.href, pathname);
            return (
              <li key={i.href} className="min-w-0 flex-1">
                <Link href={i.to ?? i.href} aria-current={active ? "page" : undefined} className={tabOn(active)}>
                  <span className="relative"><i.icon className="size-5.5" aria-hidden />{!!badges[i.id] && <span className={cn(count, "absolute -top-1.5 -right-3")}>{badges[i.id]}</span>}</span>
                  {i.short ?? i.label}
                </Link>
              </li>
            );
          })}
          <li className="min-w-0 flex-1">
            <button type="button" onClick={() => setMoreOpen(true)} className={tabOn(moreActive)}>
              <span className="relative"><Ellipsis className="size-5.5" aria-hidden />{waiting > 0 && <span className={cn(count, "absolute -top-1.5 -right-3")}>{waiting}<span className="sr-only"> waiting</span></span>}</span>
              More
            </button>
          </li>
        </ul>
      </nav>

      <ResponsiveDialog open={moreOpen} onOpenChange={setMoreOpen} title={name} description={ROLE_LABELS[role]} className="bg-page">
        <div className="space-y-5 pb-[env(safe-area-inset-bottom)]">
          {groups.map((g) => (
            <Group key={g} title={g}>
              {more.filter((i) => i.group === g).map((i) => (
                <li key={i.href} className={item}>
                  <Link href={i.to ?? i.href} onClick={close} aria-current={isActivePath(i.href, pathname) ? "page" : undefined} className={row}>
                    <Row icon={i.icon} tint={TINT[i.id] ?? "bg-zinc-500"} label={i.label} end={<>{!!badges[i.id] && <span className={cn(count, "min-w-6 text-sm leading-6")}>{badges[i.id]}</span>}<Chevron /></>} />
                  </Link>
                </li>
              ))}
            </Group>
          ))}
          <Group title="My app">
            <InstallRow />
            <li className={item}><SwitchRow icon={EyeOff} tint="bg-purple-600" label="Hide brand" on={brandHidden} onToggle={toggleBrand} /></li>
            <li className={item}><SwitchRow icon={Moon} tint="bg-indigo-600" label="Dark mode" on={resolvedTheme === "dark"} onToggle={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} /></li>
            <li className={item}><Link href="/telegram" onClick={close} className={row}><Row icon={Send} tint="bg-sky-600" label="My Telegram" end={<Chevron />} /></Link></li>
            <li className={item}><ChangePasswordButton trigger={(open) => <button type="button" onClick={open} className={row}><Row icon={KeyRound} tint="bg-zinc-500" label="Change my password" end={<Chevron />} /></button>} /></li>
            <li className={item}><form action={logout}><button type="submit" data-leaves="app" className={row}><Row icon={LogOut} tint="bg-rose-600" label="Log out" /></button></form></li>
          </Group>
        </div>
      </ResponsiveDialog>
    </>
  );
}
