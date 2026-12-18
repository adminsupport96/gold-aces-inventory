import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/google/direct", () => ({ googleToken: async () => "t" }));
import { sharedFor } from "@/lib/google/sheets";

describe("one sheet read shared for 10 seconds (many people or other programs on the sheet)", () => {
  afterEach(() => vi.useRealTimers());
  it("reads once for every screen within 10 seconds, again after, and at once after clear", async () => {
    vi.useFakeTimers();
    const load = vi.fn(async () => "rows");
    const read = sharedFor(10_000, load);
    await Promise.all(Array.from({ length: 15 }, read));
    expect(load).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10_001);
    await read();
    expect(load).toHaveBeenCalledTimes(2);
    read.clear();
    await read();
    expect(load).toHaveBeenCalledTimes(3);
  });
  it("does not keep a failed read", async () => {
    const load = vi.fn().mockRejectedValueOnce(new Error("429")).mockResolvedValue("rows");
    const read = sharedFor(10_000, load);
    await expect(read()).rejects.toThrow("429");
    await expect(read()).resolves.toBe("rows");
  });
});
