import { expect, it } from "vitest";
import { REPAIR_GROUPS, isRepairKey, repairProblems, searchRepairs } from "@/lib/repairs/checklist";

const mechanical = REPAIR_GROUPS.find((g) => g.key === "mechanical")!;

it("turns the ticks into one report line per group, in checklist order, with the Other text last", () => {
  expect(repairProblems({ keys: ["stabilizer-link", "hood", "front-bumper", "left-fender", "nope"], other: { paint: "  toolbox  pintalan ", "glass-lights": "" } })).toEqual([
    "Paint: Front bumper, Hood, Left fender, toolbox pintalan",
    "Mechanical and interior: Stabilizer link",
  ]);
  expect(repairProblems({ keys: [], other: {} })).toEqual([]);
  // typed rows (21 Dec 2026): one line each after the ticks, list marks off, a leading number kept
  expect(repairProblems({ keys: ["hood"], other: {}, typed: "- Repaint front bumper\n\n2. Aircon  not cold\n4 new tires\n   " })).toEqual(["Paint: Hood", "Repaint front bumper", "Aircon not cold", "4 new tires"]);
});

it("splits a long group so no line is over 300 characters", () => {
  const lines = repairProblems({ keys: mechanical.items.map((i) => i.key), other: {} });
  expect(lines.length).toBeGreaterThan(1);
  expect(lines.length).toBeLessThanOrEqual(10); // reportRepairs keeps 10 problems
  for (const l of lines) { expect(l.length).toBeLessThanOrEqual(300); expect(l.startsWith("Mechanical and interior: ")).toBe(true); }
});

it("finds items by label, alias and section, label hits first", () => {
  expect(searchRepairs("brake", mechanical).map((i) => i.key)[0]).toBe("brakes");
  expect(searchRepairs("preno", mechanical).map((i) => i.key)).toEqual(["brakes"]);
  expect(searchRepairs("kambyo", mechanical).map((i) => i.key)).toEqual(["transmission"]);
  expect(searchRepairs("timing", mechanical).map((i) => i.key)).toEqual(["timing-belt"]);
  expect(searchRepairs("brake", mechanical).length).toBeLessThanOrEqual(8);
  expect(searchRepairs("  ", mechanical)).toEqual([]);
});

it("has every key once", () => {
  const keys = REPAIR_GROUPS.flatMap((g) => g.items.map((i) => i.key));
  expect(new Set(keys).size).toBe(keys.length);
  expect(isRepairKey("left-rear-door")).toBe(true);
  expect(isRepairKey("Hood")).toBe(false);
});
