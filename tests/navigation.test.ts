import { describe, expect, it } from "vitest";
import { ALL_MODULE_IDS, NAV_ITEMS, effectiveModules, addCarButton, isActivePath, navFor, navGroups, roleModules, sideMenu, tabBarItems } from "@/lib/navigation";
import { switchedOffModules } from "@/lib/features";
import { editsCars, editsOut, editsPapers, editsTransfer, isAdmin, isSuper, roleFromDb, ROLES, seesSales, type Role } from "@/lib/roles";
import { tabHint } from "@/app/(app)/documents/[plate]/tabs";

describe("navigation", () => {
  it("each role sees its own pages", () => {
    expect(navFor("super_admin").map((i) => i.href)).toEqual(["/home", "/dashboard", "/activity", "/new", "/deals", "/buyers", "/reminders", "/cars", "/new-cars", "/documents", "/documents/add", "/repairs", "/sold", "/releasing", "/settings", "/admin/users", "/admin/sync"]);
    expect(navFor("admin").map((i) => i.href)).toEqual(["/home", "/activity", "/new", "/deals", "/buyers", "/cars", "/new-cars", "/documents", "/documents/add", "/repairs", "/sold", "/releasing"]); // every module, none of the administration tools; receipts, transactions and reminders are hidden for now
    expect(navFor("buying").map((i) => i.href)).toEqual(["/home", "/new", "/deals", "/buyers", "/cars", "/documents", "/documents/add", "/repairs"]); // Add a car is in the menu for Buying; Buyers & Sellers shows it the sellers (21 Dec 2026)
    expect(navFor("marketing").map((i) => i.href)).toEqual(["/home", "/new", "/deals", "/cars", "/documents", "/repairs"]); // the same pages, looking only (Sold units only if given)
    expect(navFor("sales").map((i) => i.href)).toEqual(["/home", "/new", "/deals", "/cars", "/documents", "/repairs"]);
    expect(navFor("documentation").map((i) => i.href)).toContain("/releasing"); // the document officer's list (19 Dec 2026)
  });

  it("new receipt and transactions are for every role (17 Dec 2026: everyone makes the AR); the Dashboard tab is the Super Admin's", () => {
    for (const r of ROLES) for (const id of ["new", "deals"] as const) expect(roleModules(r)).toContain(id);
    expect(NAV_ITEMS.find((i) => i.id === "dash_buy")?.roles).toEqual(["super_admin"]);
    expect(NAV_ITEMS.find((i) => i.id === "reminders")?.roles).toEqual(["super_admin", "sales_manager"]); // the Sales Manager sees every due deal (17 Dec 2026)
    expect(ALL_MODULE_IDS).not.toContain("dashboard"); // the menu entry is not a module of its own: its tabs are
  });

  it("the Dashboard is given as its Buy tab, and the menu shows it to whoever has it", () => {
    expect(navFor("sales", effectiveModules("sales", ["dash_buy"])).map((i) => i.href)).toContain("/dashboard");
    expect(navFor("sales").map((i) => i.href)).not.toContain("/dashboard");
    // old grants of the removed Sell and Payments tabs are ignored
    expect(effectiveModules("sales", ["dash_sell", "dash_payments"])).toEqual(roleModules("sales"));
    // an old grant of the whole Dashboard (before 30 Nov 2026) is its tab, and an old hide hides it
    expect(effectiveModules("admin", ["dashboard"])).toContain("dash_buy");
    expect(effectiveModules("super_admin", [], ["dashboard"]).filter((m) => m.startsWith("dash_"))).toEqual([]);
    expect(isActivePath("/dashboard", "/dashboard/buy")).toBe(true);
  });

  it("settings, users and sync jobs are for the Super Admin only", () => {
    for (const item of NAV_ITEMS.filter((i) => ["/settings", "/admin/users", "/admin/sync"].includes(i.href))) expect(item.roles).toEqual(["super_admin"]);
  });

  it("groups the sidebar into Overview, Receipts, Cars and Administration (everyone has Receipts since 17 Dec 2026)", () => {
    expect(navGroups("super_admin").map((g) => [g.label, g.items.length])).toEqual([["Overview", 2], ["Cars", 7], ["Receipts", 4], ["Administration", 4]]);
    expect(navGroups("admin").map((g) => g.label)).toEqual(["Overview", "Cars", "Receipts", "Administration"]); // the activity log
    expect(navGroups("sales").map((g) => g.label)).toEqual(["Overview", "Cars", "Receipts"]);
    expect(navGroups("marketing").map((g) => g.label)).toEqual(["Overview", "Cars", "Receipts"]); // Cars first for every role (22 Dec 2026)
    expect(navGroups("buying").map((g) => g.label)).toEqual(["Overview", "Cars", "Receipts"]);
    expect(navGroups("documentation").map((g) => g.label)).toEqual(["Overview", "Cars", "Receipts"]);
  });

  it("the phone tab bar shows four items and puts the rest in More", () => {
    expect(tabBarItems("marketing").tabs.map((i) => i.label)).toEqual(["Home", "Car Inventory", "Car documents", "Sell a car"]);
    expect(tabBarItems("marketing").more.map((i) => i.label)).toEqual(["Repairs", "Transactions"]);
    // the same four for every role (22 Dec 2026); Add a car is the + in the top bar, not a tab
    expect(tabBarItems("buying").tabs.map((i) => i.label)).toEqual(["Home", "Car Inventory", "Car documents", "Sell a car"]);
    expect(tabBarItems("buying").more.map((i) => i.label)).toEqual(["Repairs", "Transactions", "Buyers & Sellers"]);
    expect(tabBarItems("sales").tabs.map((i) => i.label)).toEqual(["Home", "Car Inventory", "Car documents", "Sell a car"]); // the rest is in More
    expect(tabBarItems("sales", roleModules("sales").filter((m) => m !== "home")).tabs.map((i) => i.short ?? i.label)).toEqual(["Cars", "Papers", "Sell", "Deals"]);
    expect(tabBarItems("sales", ["cars", "repairs"]).tabs.map((i) => i.label)).toEqual(["Car Inventory", "Repairs"]); // fewer pages, fewer tabs
    const admin = tabBarItems("super_admin");
    expect(admin.tabs.map((i) => i.label)).toEqual(["Home", "Car Inventory", "Car documents", "Sell a car"]);
    expect(admin.more.map((i) => i.label)).toEqual(["Dashboard", "New cars to price", "Repairs", "Sold units", "Releasing docs", "Transactions", "Buyers & Sellers", "Reminders", "Activity log", "Settings", "Users", "Sync jobs"]);
  });

  it("with Home and the Dashboard off, every role starts on Car Inventory, and on the next page when that is hidden (22 Dec 2026)", () => {
    const off = switchedOffModules({}), start = (r: Role, denies: string[] = []) => navGroups(r, effectiveModules(r, ["dash_buy"], denies).filter((m) => !off.includes(m)))[0].items[0].href;
    for (const r of ROLES) expect(start(r)).toBe("/cars");
    expect(start("sales", ["cars"])).toBe("/documents");
    for (const r of ROLES) expect(navFor(r, roleModules(r).filter((m) => !off.includes(m))).map((i) => i.href)).not.toEqual(expect.arrayContaining(["/home"]));
  });

  it("the computer's sidebar: four big buttons for each team's own work, then the other pages (22 Dec 2026)", () => {
    const off = switchedOffModules({}), big = (r: Role, grants: string[] = []) => sideMenu(r, effectiveModules(r, grants).filter((m) => !off.includes(m))).big.map((i) => i.id);
    for (const r of ["super_admin", "admin"] as const) expect(big(r)).toEqual(["add", "cars", "new", "pricing"]);
    expect(big("buying")).toEqual(["add", "cars", "new", "register"]); // prices are the Admins' and the Marketing Manager's
    expect(big("marketing_manager")).toEqual(["cars", "new", "pricing", "register"]);
    for (const r of ["sales", "sales_manager", "marketing", "documentation"] as const) expect(big(r)).toEqual(["cars", "new", "register", "deals"]);
    // every page of the menu is in the sidebar once, also one given to a single person
    for (const r of ROLES) {
      const mods = effectiveModules(r, ["soldinfo", "activity", "settings", "users", "sync", "reminders", "dash_buy"]), m = sideMenu(r, mods), all = [...m.big, ...m.rows, ...m.more].map((i) => i.href);
      expect([...all].sort()).toEqual(navFor(r, mods).map((i) => i.href).sort());
      expect(m.rows.length).toBeLessThanOrEqual(6);
    }
  });

  it("the phone's Add a car button: for whoever may add a car, not on the Add a car page itself", () => {
    expect(addCarButton("buying", roleModules("buying"), "/cars")).toBe(true);
    expect(addCarButton("documentation", roleModules("documentation"), "/home")).toBe(false); // Buying and the Admins (19 Dec 2026)
    expect(addCarButton("super_admin", roleModules("super_admin"), "/documents/ABC123")).toBe(true);
    expect(addCarButton("admin", roleModules("admin"), "/cars")).toBe(true);
    expect(addCarButton("buying", roleModules("buying"), "/documents/add")).toBe(false);
    expect(addCarButton("sales", roleModules("sales"), "/cars")).toBe(false);
    expect(addCarButton("marketing", roleModules("marketing"), "/cars")).toBe(false);
    expect(addCarButton("sales", ["documents"], "/cars")).toBe(false); // a grant of Car documents does not give it
  });

  it("marks the current page", () => {
    expect(isActivePath("/deals", "/deals")).toBe(true);
    expect(isActivePath("/deals", "/deals/abc")).toBe(true);
    expect(isActivePath("/deals", "/dealsheet")).toBe(false);
    expect(isActivePath("/admin/users", "/admin/sync")).toBe(false);
    expect(isActivePath("/deals", null)).toBe(false);
    // Add a car is lit on its own page, and Car documents is not lit with it
    expect(isActivePath("/documents/add", "/documents/add")).toBe(true);
    expect(isActivePath("/documents", "/documents/add")).toBe(false);
    expect(isActivePath("/documents", "/documents/ABC1234")).toBe(true);
  });

  it("Add a car is the Buying team's and the Admins' only: it follows the Car documents module and cannot be given to another role", () => {
    expect(ALL_MODULE_IDS).not.toContain("add");
    expect(roleModules("buying")).not.toContain("add");
    expect(navFor("sales", effectiveModules("sales", ["documents"])).map((i) => i.href)).not.toContain("/documents/add");
    expect(navFor("documentation").map((i) => i.href)).not.toContain("/documents/add");
    for (const role of ["super_admin", "admin"] as const) expect(navFor(role).map((i) => i.href)).toContain("/documents/add");
    expect(navFor("buying", effectiveModules("buying", [], ["documents"])).map((i) => i.href)).not.toContain("/documents/add");
  });

  it("a person's modules are the role's, plus granted ones, minus hidden ones", () => {
    expect(effectiveModules("sales")).toEqual(roleModules("sales"));
    // extra access
    expect(effectiveModules("sales", ["dash_buy", "documents"])).toEqual(expect.arrayContaining(["dash_buy", "documents", "cars"]));
    // any module can be given, including the powerful ones (the Users page asks to type GRANT for those)
    expect(effectiveModules("sales", ["settings", "users", "sync", "activity"])).toEqual(expect.arrayContaining(["settings", "users", "sync", "activity", "cars"]));
    expect(effectiveModules("marketing", ["deals"])).toContain("deals");
    // hiding works on any module and wins over a grant
    expect(effectiveModules("sales", [], ["reminders"])).not.toContain("reminders");
    expect(effectiveModules("sales", ["dashboard"], ["dashboard"])).not.toContain("dashboard");
    // a Super Admin always keeps Users and Settings
    expect(effectiveModules("super_admin", [], ["users", "settings", "sync"])).toEqual(expect.arrayContaining(["users", "settings"]));
    expect(effectiveModules("super_admin", [], ["users", "settings", "sync"])).not.toEqual(expect.arrayContaining(["sync"]));
    // junk is ignored
    expect(effectiveModules("sales", ["nonsense"], ["alsoNonsense"])).toEqual(roleModules("sales"));
  });

  it("the menu follows the modules a person has", () => {
    const mods = effectiveModules("sales", ["dashboard"], ["reminders"]);
    expect(navFor("sales", mods).map((i) => i.href)).toEqual(["/home", "/dashboard", "/new", "/deals", "/cars", "/documents", "/repairs"]);
  });
});

describe("what each role may do", () => {
  it("Super Admin and Admin oversee; only the Super Admin runs the administration tools", () => {
    expect([isSuper("super_admin"), isSuper("admin")]).toEqual([true, false]);
    for (const r of ["super_admin", "admin"] as const) expect([isAdmin(r), editsPapers(r), editsOut(r), editsCars(r), seesSales(r)]).toEqual([true, true, true, true, true]);
  });
  it("Buying handles the IN documents, Sales and Online Marketing add the OUT documents, Documentation does every tab", () => {
    expect([editsPapers("buying"), editsOut("buying"), editsTransfer("buying"), editsCars("buying"), seesSales("buying"), isAdmin("buying")]).toEqual([true, false, false, false, true, false]);
    expect([editsPapers("documentation"), editsOut("documentation"), editsTransfer("documentation"), editsCars("documentation"), seesSales("documentation"), isAdmin("documentation")]).toEqual([true, true, true, false, true, false]);
    expect([editsPapers("sales"), editsOut("sales"), editsCars("sales"), seesSales("sales"), isAdmin("sales")]).toEqual([false, true, true, true, false]);
    expect([editsPapers("marketing"), editsOut("marketing"), editsTransfer("marketing"), editsCars("marketing"), seesSales("marketing"), isAdmin("marketing")]).toEqual([false, true, false, false, false, false]);
    expect([editsTransfer("sales"), editsTransfer("admin"), editsTransfer("super_admin")]).toEqual([false, true, true]);
  });
  it("the modules behind the tabs: IN for Buying and Documentation, OUT for Sales, Online Marketing and Documentation, Sale and transfer for Documentation", () => {
    const has = (r: Parameters<typeof roleModules>[0], m: string) => (roleModules(r) as string[]).includes(m);
    expect(["buying", "documentation", "sales", "marketing"].map((r) => has(r as never, "documents"))).toEqual([true, true, false, false]);
    expect(["buying", "documentation", "sales", "marketing"].map((r) => has(r as never, "upload"))).toEqual([false, true, true, true]);
    expect(["buying", "documentation", "sales", "marketing", "admin"].map((r) => has(r as never, "transfer"))).toEqual([false, true, false, false, true]);
    // Sold units (17 Dec 2026): the Sales Manager and the Admins by default; the Users page can still give it to one person or hide it
    expect(["buying", "documentation", "sales", "marketing", "sales_manager", "admin", "super_admin"].map((r) => has(r as never, "soldinfo"))).toEqual([false, false, false, false, true, true, true]);
    expect(effectiveModules("sales", ["soldinfo"])).toContain("soldinfo");
    expect(effectiveModules("sales_manager", [], ["soldinfo"])).not.toContain("soldinfo");
  });
  it("every tab says in a line what it is and what this person does there", () => {
    const buying = { editsIn: true, editsOut: false, seesSales: true }, sales = { editsIn: false, editsOut: true, seesSales: true }, marketing = { editsIn: false, editsOut: true, seesSales: false };
    expect(tabHint("documents", buying)).toMatch(/Upload and check them here/);
    expect(tabHint("documents", sales)).toMatch(/Read only/);
    expect(tabHint("payments", sales)).toMatch(/upload the buyer's ID, the signed deed and the physical AR/);
    expect(tabHint("overview", marketing)).toMatch(/add the OUT documents/);
    expect(tabHint("sale", { ...sales, editsTransfer: true, receiver: "Maria Santos" })).toMatch(/hand them to Maria Santos,/); // the name set in Settings
    expect(tabHint("sale", sales)).toMatch(/Read only/);
    for (const t of ["overview", "documents", "payments", "sale", "receipts", "details"] as const) for (const w of [buying, sales, marketing]) expect(tabHint(t, w).length).toBeGreaterThan(20);
  });
  it("what the database held before the roles still reads correctly", () => {
    expect(roleFromDb("approver")).toBe("admin");
    expect(roleFromDb("documentation")).toBe("documentation");
    expect(roleFromDb("super_admin")).toBe("super_admin");
    expect(roleFromDb("nonsense")).toBe("sales");
    expect(roleFromDb(undefined)).toBe("sales");
  });
});
