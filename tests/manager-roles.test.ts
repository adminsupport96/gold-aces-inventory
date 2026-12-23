import { describe, expect, it } from "vitest";
import * as R from "@/lib/roles";
import { roleModules } from "@/lib/navigation";
import { categoriesForRole } from "@/lib/notify/categories";

// The owner, 17 Dec 2026: a Marketing Manager is Online Marketing plus the pricing page and the new-unit messages; a Sales Manager is Sales plus
// the Reminders page and every due or overdue deal. Everywhere else each behaves as its base role.
const HELPERS = ["isSuper", "isAdmin", "editsPapers", "editsOut", "approvesOut", "movesToSold", "editsTransfer", "editsCars", "marketsCars", "seesSales", "seesBuyingPrice"] as const;

describe("the two manager roles", () => {
  it("exist, with their names", () => {
    expect(R.ROLES).toEqual(expect.arrayContaining(["marketing_manager", "sales_manager"]));
    expect(R.ROLE_LABELS.marketing_manager).toBe("Marketing Manager");
    expect(R.ROLE_LABELS.sales_manager).toBe("Sales Manager");
  });
  it("do what their base role does", () => {
    for (const h of HELPERS) {
      expect([h, (R[h] as (r: R.Role) => boolean)("marketing_manager")]).toEqual([h, (R[h] as (r: R.Role) => boolean)("marketing")]);
      expect([h, (R[h] as (r: R.Role) => boolean)("sales_manager")]).toEqual([h, (R[h] as (r: R.Role) => boolean)("sales")]);
    }
  });
  it("open their base role's pages, plus their own", () => {
    expect(roleModules("marketing_manager").sort()).toEqual([...roleModules("marketing"), "pricing"].sort());
    expect(roleModules("sales_manager").sort()).toEqual([...roleModules("sales"), "reminders", "soldinfo", "buyers"].sort()); // Sold units: the Sales Manager and the Admins (17 Dec 2026)
  });
  it("get their base role's messages, plus their own", () => {
    const ids = (r: R.Role) => categoriesForRole(r).map((c) => c.id);
    expect(ids("sales_manager")).toEqual(expect.arrayContaining([...ids("sales"), "overdue_digest"]));
    expect(ids("marketing_manager")).toEqual(expect.arrayContaining(ids("marketing")));
  });
});

describe("sold units to move (17 Dec 2026)", () => {
  it("Sales, Marketing, both managers and the Admins tell the Sales Manager a car is sold; Buying and Documentation do not", () => {
    expect(R.ROLES.filter(R.reportsSold).sort()).toEqual(["admin", "marketing", "marketing_manager", "sales", "sales_manager", "super_admin"]);
  });
  it("the Sales Manager and the Admins see the list, and the Sales Manager hears of each report", () => {
    expect(R.ROLES.filter(R.movesSoldUnits).sort()).toEqual(["admin", "sales_manager", "super_admin"]);
    expect(categoriesForRole("sales_manager").map((c) => c.id)).toContain("sold_reported");
    expect(categoriesForRole("sales").map((c) => c.id)).not.toContain("sold_reported");
  });
});

describe("cancel, change unit and back on sale (23 Dec 2026)", () => {
  it("the Sales team and the Admins cancel; only the two managers and the Admins change the unit", () => {
    expect(R.ROLES.filter(R.cancelsDeals).sort()).toEqual(["admin", "sales", "sales_manager", "super_admin"]);
    expect(R.ROLES.filter(R.changesUnits).sort()).toEqual(["admin", "marketing_manager", "sales_manager", "super_admin"]);
  });
  it("only the two managers are told to put the car back on PRICELIST", () => {
    expect(R.ROLES.filter((r) => categoriesForRole(r).some((c) => c.id === "back_on_sale")).sort()).toEqual(["marketing_manager", "sales_manager"]);
  });
});
