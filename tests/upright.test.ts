import { describe, expect, it } from "vitest";
import { agreedTurn } from "@/lib/docs/upright";

// The numbers are what the finder said of real papers (24 Dec 2026).
const d = (turn: number, sure: number) => ({ turn, sure });

describe("turning a photo upright", () => {
  it("turns a sideways CR both halves agree on", () => expect(agreedTurn(d(270, 6), [d(270, 4), d(270, 3)])).toBe(270));
  it("turns a page with text in one half only", () => expect(agreedTurn(d(180, 4.2), [d(0, 0), d(180, 2.5)])).toBe(180));
  it("leaves an upright passport that reads upside down as a whole", () => expect(agreedTurn(d(180, 7.2), [d(90, 3.2), d(180, 7.5)])).toBe(0));
  it("leaves a photo it is not sure about", () => {
    expect(agreedTurn(d(90, 0.4), [d(90, 2)])).toBe(0);
    expect(agreedTurn(d(90, 3), [d(0, 0), d(90, 0.3)])).toBe(0);
  });
});
