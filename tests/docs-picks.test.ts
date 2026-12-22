import { describe, expect, it } from "vitest";
import { asksCopy, isOrcrPick, isPick, photoNoteOf, picksFor, readyToSend, sendsByItself } from "@/lib/docs/picks";
import { TRANSFER_TAGS } from "@/lib/docs/transfer-papers";

const values = (s: Parameters<typeof picksFor>[0]) => picksFor(s).map((p) => p.value);

describe("what an uploader can say a paper is", () => {
  it("offers the IN papers", () => {
    const v = values("in");
    for (const t of ["official_receipt", "certificate_of_registration", "owner_id", "deed_closed"]) expect(v).toContain(t);
    expect(v).not.toContain("buyer_id");
    expect(v).not.toContain("acknowledgement_receipt");
  });
  it("offers the OUT papers", () => {
    expect(values("out")).toEqual(["buyer_id", "deed_to_buyer", "acknowledgement_receipt", "other"]);
  });
  it("offers the transfer papers", () => {
    expect(values("transfer")).toEqual(TRANSFER_TAGS);
  });
  it("gives every pick a label", () => {
    for (const s of ["in", "out", "transfer"] as const) for (const p of picksFor(s)) expect(p.label.length).toBeGreaterThan(1);
  });
  it("knows the OR and CR", () => {
    expect(isOrcrPick("in", "certificate_of_registration")).toBe("cr");
    expect(isOrcrPick("in", "official_receipt")).toBe("or");
    expect(isOrcrPick("transfer", "OR")).toBe("or");
    expect(isOrcrPick("transfer", "CR")).toBe("cr");
    expect(isOrcrPick("in", "owner_id")).toBeNull();
  });
  it("asks Original or Photocopy for every paper whose original is wanted, not for an ID (17 Dec 2026)", () => {
    for (const p of ["official_receipt", "certificate_of_registration", "or_transfer", "deed_owner_to_dealer", "chattel_cancellation", "board_resolution", "secretary_certificate"]) expect([p, asksCopy("in", p)]).toEqual([p, true]);
    for (const p of ["owner_id", "representative_id", "stencil", "other"]) expect([p, asksCopy("in", p)]).toEqual([p, false]);
    expect(asksCopy("transfer", "OR")).toBe(true);
    expect(readyToSend({ pick: "deed_owner_to_dealer" }, "in")).toBe(true); // asked, but only the OR and CR wait for the answer
  });
  it("refuses a pick from another screen", () => {
    expect(isPick("out", "owner_id")).toBe(false);
    expect(isPick("in", "owner_id")).toBe(true);
    expect(isPick("in", "nonsense")).toBe(false);
  });
  it("sends a photo only when it is said what it is, ticked for an OR or CR, and checked", () => {
    expect(readyToSend({}, "in")).toBe(false);
    expect(readyToSend({ pick: "owner_id" }, "in")).toBe(true);
    expect(readyToSend({ pick: "certificate_of_registration" }, "in")).toBe(false);
    expect(readyToSend({ pick: "certificate_of_registration", copy: "original" }, "in")).toBe(true);
    expect(readyToSend({ pick: "owner_id", problems: ["blurry"] }, "in")).toBe(false);
    expect(readyToSend({ pick: "owner_id", problems: ["blurry"], asIs: true }, "in")).toBe(true);
  });
  it("sends Add a car's OR and CR by themselves once original or photocopy was said, unless the photo check warns", () => {
    const cr = { pick: "certificate_of_registration", copy: "original" as const, auto: true };
    expect(sendsByItself(cr, "in")).toBe(true);
    expect(sendsByItself({ ...cr, copy: undefined }, "in")).toBe(false);
    expect(sendsByItself({ ...cr, problems: ["blurry"] }, "in")).toBe(false); // waits for Retake or Upload as it is
    expect(sendsByItself({ ...cr, auto: false }, "in")).toBe(false); // a photo added on the car's page always waits for the uploader
    expect(readyToSend({ pick: "CR" }, "transfer")).toBe(false);
  });
  it("sends the seller's ID by itself: it is never asked original or photocopy (22 Dec 2026)", () => {
    expect(sendsByItself({ pick: "owner_id", auto: true }, "in")).toBe(true);
    expect(sendsByItself({ pick: "owner_id", auto: true, problems: ["glare"] }, "in")).toBe(false);
  });
  it("notes a photo uploaded as it is", () => {
    expect(photoNoteOf({ asIs: true, problems: ["blurry", "glare"] })).toBe("Uploaded as it is: blurry, glare");
    expect(photoNoteOf({ problems: ["blurry"] })).toBeNull();
    expect(photoNoteOf({ asIs: true, problems: [] })).toBeNull();
  });
});
