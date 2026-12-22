import { describe, expect, it } from "vitest";
import { featureOn, switchedOffModules } from "@/lib/features";

// Modules the owner switched off (2 Dec 2026): the voice receipt and Repairs. Each comes back with one setting.
describe("the on/off switches", () => {
  it("are off unless the setting says on", () => {
    expect(featureOn("VOICE_RECEIPT", {})).toBe(false);
    expect(featureOn("VOICE_RECEIPT", { VOICE_RECEIPT: "" })).toBe(false);
    expect(featureOn("VOICE_RECEIPT", { VOICE_RECEIPT: "no" })).toBe(false);
    expect(featureOn("VOICE_RECEIPT", { VOICE_RECEIPT: " On " })).toBe(true);
    expect(featureOn("REPAIRS", { REPAIRS: "on" })).toBe(true);
  });
  it("hide the Repairs module while it is off; Home and the Dashboard are off for everyone (22 Dec 2026)", () => {
    expect(switchedOffModules({})).toEqual(["home", "dash_buy", "repairs"]);
    expect(switchedOffModules({ REPAIRS: "on" })).toEqual(["home", "dash_buy"]);
  });
});
