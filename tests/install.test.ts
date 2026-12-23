import { describe, expect, it } from "vitest";
import { installSteps } from "@/lib/install";

describe("the steps to install the app by hand", () => {
  it("says Safari on an iPhone or iPad, Chrome on Android", () => {
    expect(installSteps("Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X)")[0]).toMatch(/Safari/);
    expect(installSteps("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)[0]).toMatch(/Safari/); // an iPad says it is a Mac
    expect(installSteps("Mozilla/5.0 (Linux; Android 15; SM-A556E)", 5)[0]).toMatch(/Chrome/);
  });
});
