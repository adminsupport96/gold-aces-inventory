import { describe, expect, it } from "vitest";
import { progressText, uploadProgress, whyStay } from "@/lib/docs/upload-progress";

describe("Add a car's uploads: the floating bar and the warning before leaving", () => {
  it("counts what is done, what goes by itself and what needs the person", () => {
    expect(uploadProgress(["done", "working", "queued", "checking", "needs_pick", "error"])).toEqual({ total: 6, done: 1, going: 3, stuck: 2 });
  });
  it("warns while photos upload, and when one failed or waits for an answer", () => {
    const going = uploadProgress(["done", "working", "error"]), stuck = uploadProgress(["done", "error"]);
    expect(progressText(going)).toBe("Uploading: 1 of 3 done");
    expect(whyStay(going, null)?.text).toContain("1 photo is still uploading");
    expect(progressText(stuck)).toBe("1 photo needs you");
    expect(whyStay(stuck, null)?.text).toContain("1 photo is not uploaded yet");
  });
  it("lets the person go once every photo is in, or when nothing was started", () => {
    const all = uploadProgress(["done", "done"]);
    expect(progressText(all)).toBe("All 2 photos uploaded");
    expect(whyStay(all, null)).toBeNull();
    expect(whyStay(uploadProgress([]), null)).toBeNull();
  });
  it("warns about a car not saved yet", () => {
    expect(whyStay(uploadProgress([]), "This car is not saved yet.")).toEqual({ title: "Not saved yet", text: "This car is not saved yet." });
  });
});
