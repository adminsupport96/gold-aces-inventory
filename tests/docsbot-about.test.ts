import { describe, expect, it } from "vitest";
import { mergeAbout, parseAboutFields } from "@/lib/docs/bot-about";
import { EMPTY_DETAILS } from "@/lib/docs/details";

describe("About the car fields from DocsBot", () => {
  it("maps yes/no, ignores a blank, and skips the electric-car boxes (removed 21 Dec 2026)", () => {
    const r = parseAboutFields({ spare_key: "YES", casa_maintained: "n", ev_type: "PH EV", owner_no: "1", battery_when: "June 2026", note: "  ", wall_charger: "Yes" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.written).toEqual(["spare_key", "casa_maintained", "battery_when", "owner_no"]);
    expect(r.patch).toEqual({ spareKey: "yes", casaMaintained: "no", ownerNo: "1", batteryWhen: "June 2026" });
  });

  it("names the field when the value is not one the form offers", () => {
    const bad = parseAboutFields({ spare_key: "maybe", ev_type: "hybrid", owner_no: "0", battery_when: "x".repeat(61) });
    expect(bad.ok).toBe(false);
    if (bad.ok) return;
    expect(bad.errors).toEqual({ spare_key: expect.stringMatching(/yes or no/), owner_no: expect.stringMatching(/1 to 30/), battery_when: expect.stringMatching(/too long/) });
  });

  it("replaces only the sent answers and keeps a saved electric-car answer", () => {
    const existing = { ...EMPTY_DETAILS, spareKey: "yes" as const, evType: "ev" as const, isEv: true, wallCharger: "yes" as const, batteryWhen: "May 2026", ownerNo: "2" };
    expect(mergeAbout(existing, { batteryWhen: "June 2026" })).toMatchObject({ spareKey: "yes", batteryWhen: "June 2026", ownerNo: "2", evType: "ev", wallCharger: "yes", isEv: true });
  });
});
