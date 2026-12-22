import { describe, expect, it } from "vitest";
import { orcrPapers, type OrcrFile } from "@/lib/docs/orcr";

const file = (id: string, doc_types: string[], more: Partial<OrcrFile> = {}): OrcrFile => ({ id, doc_types, stage: "in", archive: null, duplicate_of: null, copy_chosen: null, details: null, created_at: "2026-12-01", ...more });

describe("the plate search's OR and CR (22 Dec 2026)", () => {
  it("shows the OR first, then the CR, the newest photo of each before the older", () => {
    const papers = orcrPapers([file("cr", ["certificate_of_registration"]), file("old", ["official_receipt"]), file("new", ["official_receipt"], { created_at: "2026-12-20", copy_chosen: "photocopy" }), file("id", ["owner_id"])]);
    expect(papers.map((p) => p.id)).toEqual(["new", "old", "cr"]);
    expect(papers[0]).toMatchObject({ name: "Official receipt (OR)", or: true, copy: "photocopy", rotation: 0 });
  });
  it("one photo of both is shown once", () => {
    expect(orcrPapers([file("both", ["official_receipt", "certificate_of_registration"])]).map((p) => p.name)).toEqual(["OR and CR"]);
  });
  it("leaves out OUT papers, archived ones and a second photo that holds nothing new", () => {
    expect(orcrPapers([file("out", ["official_receipt"], { stage: "out" }), file("gone", ["official_receipt"], { archive: "replaced" })])).toEqual([]);
    const or = file("or", ["official_receipt"]);
    expect(orcrPapers([or, file("again", ["official_receipt"], { duplicate_of: "or" })]).map((p) => p.id)).toEqual(["or"]);
    expect(orcrPapers([or, file("withCr", ["official_receipt", "certificate_of_registration"], { duplicate_of: "or" })]).map((p) => p.id).sort()).toEqual(["or", "withCr"]);
  });
});
