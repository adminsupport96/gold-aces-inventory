import { afterEach, expect, it, vi } from "vitest";
import { addCarButton, navFor, roleModules, sideMenu } from "@/lib/navigation";
import { addsCars } from "@/lib/roles";

// New cars are added in the owner's other app (31 Dec 2026): without NEXT_PUBLIC_ADD_CARS=on this one adds none.
vi.mock("@/lib/docsbible/review-server", () => ({ docsDb: () => { throw new Error("the database was asked"); } }));
afterEach(() => vi.unstubAllEnvs());

it("nobody has Add a car, and a car sent another way (the DocsBot) is refused before anything is saved", async () => {
  vi.stubEnv("NEXT_PUBLIC_ADD_CARS", "");
  for (const r of ["super_admin", "admin", "buying"] as const) {
    expect(addsCars(r)).toBe(false); expect(navFor(r).map((i) => i.id)).not.toContain("add"); expect(addCarButton(r, roleModules(r), "/cars")).toBe(false); expect(sideMenu(r).big).toHaveLength(4);
  }
  const { addUnit } = await import("@/lib/docsbible/add-unit-server");
  expect(await addUnit("NKF4771", {} as never, "u1", false)).toEqual({ ok: false, message: "New cars are added in the other app." });
});
it("no row is put on PRICELIST", async () => {
  vi.stubEnv("NEXT_PUBLIC_ADD_CARS", ""); vi.stubEnv("PRICELIST_SHEET_ID", "prices");
  const { sendToPriceList } = await import("@/lib/pricelist/send");
  expect(await sendToPriceList("NKF4771")).toBeNull();
}, 30_000); // its first import is slow on a busy Mac
