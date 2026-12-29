import { beforeEach, expect, it, vi } from "vitest";

let row: Record<string, string | null>;
let saved: Record<string, string> | null;
vi.mock("server-only", () => ({}));
vi.mock("@/lib/docsbible/review-server", () => ({
  docsDb: () => ({ from: () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row }) }) }),
    update: (patch: Record<string, string>) => { saved = patch; return { eq: async () => ({ error: null }) }; },
  }) }),
}));
import { fillFoundPapers } from "@/lib/docsbible/fill-papers";

const car = (copies: string[]) => ({ folder: { plate_no: "ABC1234" }, caseType: "clean", coOwner: false,
  analysis: { files: [{ types: ["certificate_of_registration"] }, { types: ["official_receipt"] }] },
  checklist: { items: ["certificate_of_registration", "official_receipt"].map((type) => ({ type, ...(copies.includes(type) ? { toFollow: true } : {}) })) } }) as unknown as Parameters<typeof fillFoundPapers>[0];
beforeEach(() => { row = { id: "u", cr: null, or_receipt: null }; saved = null; });

it("a photocopy is noted on an empty box, an original is Yes", async () => {
  await fillFoundPapers(car(["certificate_of_registration"]));
  expect(saved).toMatchObject({ cr: "No - Photocopy Only", or_receipt: "Yes" });
});
it("turns to Yes once the original is in", async () => {
  row = { id: "u", cr: "No - Photocopy Only", or_receipt: "Yes" };
  await fillFoundPapers(car([]));
  expect(saved).toMatchObject({ cr: "Yes" }); expect(saved).not.toHaveProperty("or_receipt");
});
it("what a person chose stays", async () => {
  row = { id: "u", cr: "Yes", or_receipt: "To follow" };
  await fillFoundPapers(car(["certificate_of_registration", "official_receipt"]));
  expect(saved).toBeNull();
});
