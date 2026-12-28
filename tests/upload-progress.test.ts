import { describe, expect, it } from "vitest";
import { followedUploads, followUploads, forgetSettled, onFollowedUploads } from "@/lib/docs/upload-follow";
import { progressText, uploadProgress, whyKeepOpen, whyStay } from "@/lib/docs/upload-progress";

describe("Add a car's uploads: the floating bar and the questions before leaving", () => {
  it("counts what is done, what goes by itself and what needs the person", () => {
    expect(uploadProgress(["done", "working", "queued", "checking", "needs_pick", "error"])).toEqual({ total: 6, done: 1, going: 3, checking: 1, stuck: 2, failed: 1 });
  });
  it("lets the person open other pages while photos upload, but not close the app", () => {
    const going = uploadProgress(["done", "working", "queued"]);
    expect(progressText(going)).toBe("Uploading: 1 of 3 done");
    expect(whyStay(going, null)).toBeNull();
    expect(whyKeepOpen(going)?.text).toContain("2 photos are still uploading");
  });
  it("asks to stay while a photo is being checked or needs the person", () => {
    expect(whyStay(uploadProgress(["checking", "working"]), null)?.title).toBe("Still checking your photos");
    const stuck = uploadProgress(["working", "needs_pick"]);
    expect(whyStay(stuck, null)?.text).toContain("1 photo is not uploaded yet");
    expect(progressText(uploadProgress(["done", "error"]))).toBe("1 photo needs you");
  });
  it("names the car of a photo that failed after its page was left", () => {
    const failed = uploadProgress(["done", "error"]);
    expect(progressText(failed, "ABC1234")).toBe("ABC1234: 1 photo was not uploaded");
    expect(whyKeepOpen(failed)?.text).toContain("Try again");
  });
  it("lets the person go once every photo is in, or when nothing was started", () => {
    const all = uploadProgress(["done", "done"]);
    expect(progressText(all)).toBe("All 2 photos uploaded");
    for (const p of [all, uploadProgress([])]) { expect(whyStay(p, null)).toBeNull(); expect(whyKeepOpen(p)).toBeNull(); }
  });
  it("warns about a car not saved yet", () => {
    expect(whyStay(uploadProgress([]), "This car is not saved yet.")).toEqual({ title: "Not saved yet", text: "This car is not saved yet." });
  });
});

describe("the uploads followed on every page", () => {
  const batch = (id: number, ...statuses: Parameters<typeof uploadProgress>[0]) => ({ id, plate: `CAR${id}`, statuses, retry: () => undefined });
  const ids = () => followedUploads().batches.map((b) => b.id);
  it("keeps two cars apart, tells the bar, and closing it keeps only what still goes", () => {
    let told = 0;
    const stop = onFollowedUploads(() => told++);
    followUploads(batch(1, "working"));
    followUploads(batch(2, "queued"));
    expect(ids()).toEqual([1, 2]);
    followUploads(batch(1, "error"));
    forgetSettled();
    expect(ids()).toEqual([2]);
    expect(told).toBe(4);
    stop();
  });
  it("drops a car that is done when the next one starts, and a queue that was emptied", () => {
    followUploads(batch(2, "done"));
    followUploads(batch(3, "checking"));
    expect(ids()).toEqual([3]);
    followUploads(batch(3));
    expect(ids()).toEqual([]);
  });
});
