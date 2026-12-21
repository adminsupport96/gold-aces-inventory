import { describe, expect, it } from "vitest";
import { versionsOf, type Replacement } from "@/lib/docs/versions";

describe("a paper's versions (21 Dec 2026)", () => {
  const r = (oldId: string, newId: string, at: string, oldCopy: Replacement["oldCopy"]): Replacement => ({ at, who: "Ben", oldId, newId, oldCopy, oldBy: "Ana", oldAt: `${at.slice(0, 10)}T01:00:00Z` });
  it("lists the photo now, then each one it replaced, newest first", () => {
    const now = { copy: "original" as const, by: "Ben", at: "2026-12-21T02:00:00Z" };
    expect(versionsOf("c", now, [r("b", "c", "2026-12-21T02:00:00Z", "photocopy"), r("a", "b", "2026-12-17T02:00:00Z", "photocopy"), r("x", "y", "2026-12-01T00:00:00Z", null)])).toEqual([
      { ...now, current: true },
      { copy: "photocopy", by: "Ana", at: "2026-12-21T01:00:00Z", current: false, replacedAt: "2026-12-21T02:00:00Z", replacedBy: "Ben" },
      { copy: "photocopy", by: "Ana", at: "2026-12-17T01:00:00Z", current: false, replacedAt: "2026-12-17T02:00:00Z", replacedBy: "Ben" },
    ]);
  });
  it("is empty for a photo that replaced none, and stops on a loop", () => {
    const now = { copy: null, by: null, at: "2026-12-21T00:00:00Z" };
    expect(versionsOf("a", now, [])).toEqual([]);
    expect(versionsOf("a", now, [r("b", "a", "2026-12-20T00:00:00Z", null), r("a", "b", "2026-12-19T00:00:00Z", null)])).toHaveLength(2);
  });
});
