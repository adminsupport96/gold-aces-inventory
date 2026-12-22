import {
  BadgeCheck,
  Bell,
  Plus,
  BookOpenCheck,
  Car,
  Contact,
  Tag,
  CarFront,
  FolderCheck,
  History,
  House,
  Key,
  LayoutDashboard,
  Wrench,
  RefreshCw,
  Settings,
  Upload,
  Users,
  type LucideIcon,
} from "lucide-react";

import { addsCars, type Role } from "@/lib/roles";
export { ROLE_LABELS, type Role } from "@/lib/roles";

export type ModuleId = "home" | "dashboard" | "dash_buy" | "cars" | "register" | "new" | "deals" | "reminders" | "documents" | "repairs" | "upload" | "activity" | "settings" | "users" | "sync" | "add" | "pricing" | "transfer" | "soldinfo" | "releasing" | "buyers";

export interface NavItem {
  id: ModuleId;
  href: string;
  label: string;
  /** one word for the phone's tab bar, when the label is longer */
  short?: string;
  /** its name in the computer's sidebar, when that is shorter than the label */
  side?: string;
  icon: LucideIcon;
  group: "Overview" | "Receipts" | "Cars" | "Administration";
  roles: Role[];
  /** false: the module exists (it can be given or hidden, and its pages check it) but has no menu entry of its own */
  menu?: false;
  /** Which live count (if any) is shown beside the item. */
  badge?: "reminders" | "pricing";
  /** where the link goes when that is not the item's own address (the Dashboard opens straight on Buy, with no redirect in between) */
  to?: string;
  /** a menu entry that is not a module of its own: it is shown to whoever has this other module (so it cannot be given or hidden alone) */
  via?: ModuleId;
  /** and only for the roles this says (a grant of the module does not give it) */
  onlyFor?: (role: Role) => boolean;
  /** a menu entry that is not a module of its own: it is shown to whoever has ANY of these modules (the Dashboard and its three tabs) */
  anyOf?: ModuleId[];
}

const ALL: Role[] = ["super_admin", "admin", "buying", "documentation", "marketing", "marketing_manager", "sales", "sales_manager"];
const ADMINS: Role[] = ["super_admin", "admin"];
const SUPER: Role[] = ["super_admin"];

// Menus are data, not markup: the sidebar, the phone tab bar and its "More" sheet all read this.
export const NAV_ITEMS: NavItem[] = [
  { id: "home", href: "/home", label: "Home", icon: House, group: "Overview", roles: ALL }, // each person's own home: what they are working on and what needs them
  { id: "dashboard", href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, group: "Overview", roles: [], anyOf: ["dash_buy"] }, // opens on its Buy tab
  // the Dashboard's tab, given or hidden on the Users page (Sell and Payments read Google Sheets and were removed, 7 Dec 2026)
  { id: "dash_buy", href: "/dashboard/buy", label: "Dashboard: Buy", icon: LayoutDashboard, group: "Overview", roles: SUPER, menu: false },
  { id: "activity", href: "/activity", label: "Activity log", short: "Activity", icon: History, group: "Administration", roles: ADMINS },
  { id: "new", href: "/new", label: "Sell a car", short: "Sell", icon: Key, group: "Receipts", roles: ALL }, // every role makes the AR (17 Dec 2026)
  { id: "deals", href: "/deals", label: "Transactions", short: "Deals", side: "Deals", icon: Car, group: "Receipts", roles: ALL },
  // 19 Dec 2026: registered buyers, contact details and promotions consent; Sales only search them from Sell a car
  // 21 Dec 2026: Buyers & Sellers, one page for the clients (the sellers tab for those who handle the papers: roles.ts seesSellers)
  { id: "buyers", href: "/buyers", label: "Buyers & Sellers", short: "Clients", icon: Contact, group: "Receipts", roles: [...ADMINS, "sales_manager", "buying", "documentation"] },
  { id: "reminders", href: "/reminders", label: "Reminders", icon: Bell, group: "Receipts", roles: [...SUPER, "sales_manager"], badge: "reminders" },
  { id: "cars", href: "/cars", label: "Car Inventory", short: "Cars", side: "Inventory", icon: CarFront, group: "Cars", roles: ALL },
  { id: "pricing", href: "/new-cars", label: "New cars to price", short: "To price", side: "Prices", icon: Tag, group: "Cars", roles: [...ADMINS, "marketing_manager"], badge: "pricing" }, // a new car waits here until an Admin sets its price; then it goes into Car Inventory
  { id: "documents", href: "/documents", label: "Car documents (act)", icon: FolderCheck, group: "Cars", roles: ["super_admin", "admin", "buying", "documentation"], menu: false }, // the IN documents: scan, check, approve: the menu entry is "register" below
  { id: "register", href: "/documents", label: "Car documents", short: "Papers", side: "Documents", icon: BookOpenCheck, group: "Cars", roles: ALL },
  { id: "add", href: "/documents/add", label: "Add a car", icon: Plus, group: "Cars", roles: [], via: "documents", onlyFor: addsCars }, // Buying and the Admins (19 Dec 2026): the way in to add a car and its IN documents
  { id: "repairs", href: "/repairs", label: "Repairs", icon: Wrench, group: "Cars", roles: ALL },
  // the sold units sheet, read only (15 Dec 2026): buyers, prices and payments; Online Marketing only if given on the Users page
  { id: "soldinfo", href: "/sold", label: "Sold units", short: "Sold", side: "Sold", icon: BadgeCheck, group: "Cars", roles: [...ADMINS, "sales_manager"] },
  // the document officer's list (19 Dec 2026): sold cars whose releasing docs a salesperson asked for, then the ones given
  { id: "releasing", href: "/releasing", label: "Releasing docs", short: "Releasing", icon: FolderCheck, group: "Cars", roles: [], via: "transfer" },
  { id: "upload", href: "/upload-documents", label: "Sold papers (add)", icon: Upload, group: "Cars", roles: ["super_admin", "admin", "documentation", "sales", "sales_manager", "marketing", "marketing_manager"], menu: false }, // the OUT documents: the module that lets someone add the sold papers on a car page of Car documents
  { id: "transfer", href: "/documents", label: "Sale and transfer (act)", icon: FolderCheck, group: "Cars", roles: ["super_admin", "admin", "documentation"], menu: false }, // hand the originals to the transfer liaison, take them back, release them to the buyer
  { id: "settings", href: "/settings", label: "Settings", icon: Settings, group: "Administration", roles: SUPER },
  { id: "users", href: "/admin/users", label: "Users", icon: Users, group: "Administration", roles: SUPER },
  { id: "sync", href: "/admin/sync", label: "Sync jobs", icon: RefreshCw, group: "Administration", roles: SUPER },
];

/**
 * Every module can be given to a person whose role does not include it, or hidden from a person whose role does.
 * Three of them carry real power: Settings, Users and Sync jobs. Giving those asks for an extra typed confirmation.
 */
export const SENSITIVE: ModuleId[] = ["settings", "users", "sync"];
/** A Super Admin can never lose these two, so someone always stays in charge. */
export const ADMIN_FLOOR: ModuleId[] = ["users", "settings"];

export const ALL_MODULE_IDS = NAV_ITEMS.filter((i) => !i.via && !i.anyOf).map((i) => i.id);
/** The Dashboard's tabs. */
export const DASHBOARD_TABS = ["dash_buy"] as const satisfies readonly ModuleId[];
/** Before 30 Nov 2026 the whole Dashboard was one module: an old "dashboard" grant or hide is its tab. */
const expand = (list: readonly string[]) => list.flatMap((m) => (m === "dashboard" ? [...DASHBOARD_TABS] : [m]));
export const GRANTABLE: ModuleId[] = ALL_MODULE_IDS;
export const isModuleId = (v: unknown): v is ModuleId => typeof v === "string" && (ALL_MODULE_IDS as string[]).includes(v);

/** What a role includes with no changes. */
export const roleModules = (role: Role): ModuleId[] => NAV_ITEMS.filter((i) => !i.via && !i.anyOf && i.roles.includes(role)).map((i) => i.id);

/** The modules a person has: their role's, plus what the Admin granted (only grantable ones), minus what was hidden. Hiding wins. */
export function effectiveModules(role: Role, grants: readonly string[] = [], denies: readonly string[] = []): ModuleId[] {
  const set = new Set<ModuleId>(roleModules(role));
  for (const g of expand(grants)) if (isModuleId(g) && GRANTABLE.includes(g)) set.add(g);
  for (const d of expand(denies)) if (isModuleId(d) && !(role === "super_admin" && ADMIN_FLOOR.includes(d))) set.delete(d);
  return ALL_MODULE_IDS.filter((id) => set.has(id));
}


/** The menu items this role may see. (The pages and the database enforce access too.) */
export const navFor = (role: Role, modules: readonly ModuleId[] = roleModules(role)): NavItem[] =>
  NAV_ITEMS.filter((item) => item.menu !== false && (!item.onlyFor || item.onlyFor(role)) && (item.anyOf ? item.anyOf.some((m) => modules.includes(m)) : modules.includes(item.via ?? item.id)));

/** The menu's groups, in order, each with its items: the cars before the receipts for every role (22 Dec 2026). */
export function navGroups(role: Role, modules?: readonly ModuleId[]): { label: NavItem["group"]; items: NavItem[] }[] {
  const items = navFor(role, modules);
  return (["Overview", "Cars", "Receipts", "Administration"] as const)
    .map((label) => ({ label, items: items.filter((i) => i.group === label) }))
    .filter((group) => group.items.length > 0);
}

/** The computer's sidebar: the four big buttons are the first four of these the person has (22 Dec 2026: Prices only for who has it, so Buying gets Documents). */
const BIG: ModuleId[] = ["add", "cars", "new", "pricing", "register", "deals"];
/** The rows under them, in this order; when there are more than six, the ones after the fifth are in More. */
const ROWS: ModuleId[] = ["home", "dashboard", "register", "repairs", "soldinfo", "deals", "buyers", "releasing", "reminders", "pricing", "new", "cars", "activity", "settings", "users", "sync"];
export function sideMenu(role: Role, modules?: readonly ModuleId[]): { big: NavItem[]; rows: NavItem[]; more: NavItem[] } {
  const items = navFor(role, modules);
  const pick = (ids: ModuleId[]) => ids.flatMap((id) => items.filter((i) => i.id === id));
  const big = pick(BIG).slice(0, 4), rest = pick(ROWS).filter((i) => !big.includes(i));
  return rest.length > 6 ? { big, rows: rest.slice(0, 5), more: rest.slice(5) } : { big, rows: rest, more: [] };
}

/** The phone's four tabs, in this order when the person has them; then the rest of their menu fills the places left. */
const PHONE_TABS: ModuleId[] = ["home", "cars", "register", "new", "deals"];
/** Phone tab bar: four tabs; anything beyond goes in the "More" sheet, in the sidebar's order. Add a car is the + in the top bar instead (addCarButton). */
export function tabBarItems(role: Role, modules?: readonly ModuleId[]): { tabs: NavItem[]; more: NavItem[] } {
  const items = navGroups(role, modules).flatMap((g) => g.items).filter((i) => i.id !== "add");
  const tabs = [...PHONE_TABS.flatMap((id) => items.filter((i) => i.id === id)), ...items.filter((i) => !PHONE_TABS.includes(i.id))].slice(0, 4);
  return { tabs, more: items.filter((i) => !tabs.includes(i)) };
}

/** Whether the phone's Add a car button shows: for whoever may add a car, everywhere but the Add a car page. */
export const addCarButton = (role: Role, modules: readonly ModuleId[], pathname: string | null): boolean =>
  navFor(role, modules).some((i) => i.id === "add") && !isActivePath("/documents/add", pathname);

/** Whether a menu item is the current page. */
export function isActivePath(href: string, pathname: string | null): boolean {
  if (!pathname) return false;
  const on = (h: string) => pathname === h || pathname.startsWith(`${h}/`);
  // the longest matching menu address wins: Add a car (/documents/add) is lit on its own page, not Car documents (/documents) as well
  // (only menu entries count: the Dashboard stays lit on its tabs, which are modules with no menu entry of their own)
  return on(href) && !NAV_ITEMS.some((i) => i.menu !== false && i.href !== href && i.href.length > href.length && i.href.startsWith(`${href}/`) && on(i.href));
}
