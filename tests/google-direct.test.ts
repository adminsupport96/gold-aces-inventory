import { beforeEach, describe, expect, it } from "vitest";
import { directActions, type Google } from "@/lib/google/direct";
import { manilaToday } from "@/lib/dates";

const YEAR = manilaToday().slice(0, 4);

// A small in-memory Drive, answering the few query forms direct.ts sends.
type Item = { id: string; name: string; mimeType: string; parents: string[]; trashed?: boolean; size?: string };
const FOLDER = "application/vnd.google-apps.folder";
function fakeGoogle(items: Item[]) {
  let n = 0;
  const byId = (id: string) => { const f = items.find((i) => i.id === id); if (!f) throw Object.assign(new Error("File not found"), { status: 404, response: {} }); return f; };
  const matches = (i: Item, q: string) =>
    !i.trashed &&
    [...q.matchAll(/'([^']+)' in parents/g)].every((m) => i.parents.includes(m[1])) &&
    (!q.includes(`mimeType = '${FOLDER}'`) || i.mimeType === FOLDER) &&
    (!q.includes(`mimeType != '${FOLDER}'`) || i.mimeType !== FOLDER) &&
    [...q.matchAll(/name contains '([^']+)'/g)].every((m) => i.name.includes(m[1])) &&
    [...q.matchAll(/name = '([^']+)'/g)].every((m) => i.name === m[1]);
  const g = {
    drive: {
      files: {
        get: async ({ fileId }: { fileId: string }) => ({ data: byId(fileId) }),
        list: async ({ q }: { q: string }) => ({ data: { files: items.filter((i) => matches(i, q)) } }),
        create: async ({ requestBody }: { requestBody: { name: string; parents: string[]; mimeType?: string } }) => {
          const item = { id: `new${++n}`, name: requestBody.name, parents: requestBody.parents, mimeType: requestBody.mimeType ?? "image/jpeg" };
          items.push(item);
          return { data: item };
        },
        update: async ({ fileId, addParents, removeParents, requestBody }: { fileId: string; addParents?: string; removeParents?: string; requestBody?: { trashed?: boolean } }) => {
          const f = byId(fileId);
          if (addParents) f.parents = [...f.parents.filter((p) => p !== removeParents), addParents];
          if (requestBody?.trashed) f.trashed = true;
          return { data: f };
        },
      },
    },
    token: async () => "t",
  };
  return { g: g as unknown as Google };
}

const base = (): Item[] => [
  { id: "avail", name: "Available units", mimeType: FOLDER, parents: ["root"] },
  { id: "sold", name: "Sold units", mimeType: FOLDER, parents: ["root"] },
  { id: "car1", name: "14 Toyota Vios (AAX-3622)", mimeType: FOLDER, parents: ["avail"] },
  { id: "sub1", name: "OUT", mimeType: FOLDER, parents: ["car1"] },
  { id: "p1", name: "or.jpg", mimeType: "image/jpeg", parents: ["car1"], size: "100" },
  { id: "p2", name: "deed.pdf", mimeType: "application/pdf", parents: ["sub1"], size: "200" },
  { id: "other", name: "Private (ABC-1234)", mimeType: FOLDER, parents: ["root"] },
  { id: "secret", name: "secret.jpg", mimeType: "image/jpeg", parents: ["other"] },
];

describe("Google directly with the OAuth credentials (the Apps Script's actions)", () => {
  beforeEach(() => {
    process.env.DOC_AVAILABLE_ID = "avail";
    process.env.DOC_SOLD_ID = "sold";
    delete process.env.DOC_ROOT_ID;
  });

  it("finds a car folder by plate, however the plate is written", async () => {
    const a = directActions(fakeGoogle(base()).g);
    expect(await a["docs.findFolder"]({ plate: "aax 3622" })).toEqual([{ id: "car1", name: "14 Toyota Vios (AAX-3622)", url: "https://drive.google.com/drive/folders/car1", root: "available" }]);
  });

  it("lists a car folder's files with its sub-folder one level down", async () => {
    const a = directActions(fakeGoogle(base()).g);
    const got = (await a["docs.listFiles"]({ folderId: "car1" })) as { root: string; files: { name: string; size: number }[] };
    expect(got.root).toBe("available");
    expect(got.files.map((f) => [f.name, f.size])).toEqual([["or.jpg", 100], ["OUT/deed.pdf", 200]]);
  });

  it("refuses anything outside Available and Sold, and the receipts folder", async () => {
    const a = directActions(fakeGoogle(base()).g);
    await expect(a["docs.listFiles"]({ folderId: "other" })).rejects.toThrow(/not inside the Available or Sold/);
    await expect(a["docs.upload"]({ folderId: "other", name: "x.jpg", base64: "AAAA" })).rejects.toThrow(/not inside/);
    await expect(a["docs.trashFile"]({ fileId: "secret" })).rejects.toThrow(/Only a file inside/);
    process.env.RECEIPTS_FOLDER_ID = "rec";
    await expect(a["receipts.trash"]({ folderId: "other" })).rejects.toThrow(/not inside the receipts folder/);
    await expect(a["receipts.trash"]({ folderId: "rec" })).rejects.toThrow(/cannot be removed/);
  });

  it("makes a car folder once: the second time it answers the one already there", async () => {
    const items = base();
    const a = directActions(fakeGoogle(items).g);
    const first = (await a["docs.createFolder"]({ name: "15 Honda City (NBC-1234)" })) as { created: boolean; root: string };
    expect(first).toMatchObject({ created: true, root: "available" });
    const year = items.find((i) => i.name === YEAR)!; // made in this year's folder of Available
    expect(year.parents).toEqual(["avail"]);
    expect(items.find((i) => i.name.includes("NBC"))!.parents).toEqual([year.id]);
    expect(await a["docs.createFolder"]({ name: "15 Honda City (NBC 1234)" })).toMatchObject({ created: false });
    expect(items.filter((i) => i.name.includes("NBC")).length).toBe(1);
    await expect(a["docs.createFolder"]({ name: "no plate here" })).rejects.toThrow(/plate in brackets/);
  });

  it("moves a car folder from Available to Sold, and only once", async () => {
    const items = base();
    const a = directActions(fakeGoogle(items).g);
    expect(await a["docs.move"]({ folderId: "car1" })).toMatchObject({ id: "car1", root: "sold" });
    const soldYear = items.find((i) => i.name === YEAR && i.parents[0] === "sold")!;
    expect(items.find((i) => i.id === "car1")!.parents).toEqual([soldYear.id]);
    await expect(a["docs.move"]({ folderId: "car1" })).rejects.toThrow(/already in Sold/);
  });

  it("finds, lists and moves a car folder inside a year folder too", async () => {
    const items = base();
    items.push({ id: "y25", name: "2025", mimeType: FOLDER, parents: ["avail"] }, { id: "car9", name: "19 Nissan Terra (GAI 1212)", mimeType: FOLDER, parents: ["y25"] });
    const a = directActions(fakeGoogle(items).g);
    expect(await a["docs.findFolder"]({ plate: "GAI1212" })).toMatchObject([{ id: "car9", root: "available" }]);
    const names = ((await a["docs.listFolders"]({ root: "available" })) as { name: string }[]).map((f) => f.name);
    expect(names).toContain("19 Nissan Terra (GAI 1212)");
    expect(names).not.toContain("2025");
    expect(await a["docs.move"]({ folderId: "car9" })).toMatchObject({ id: "car9", root: "sold" });
    expect(items.find((i) => i.id === items.find((x) => x.id === "car9")!.parents[0])).toMatchObject({ name: YEAR, parents: ["sold"] });
  });
});

describe("a removed car's Drive folder goes to the trash (19 Dec 2026)", () => {
  beforeEach(() => { process.env.DOC_AVAILABLE_ID = "avail"; process.env.DOC_SOLD_ID = "sold"; delete process.env.DOC_ROOT_ID; });

  it("trashes only that car's own folder, with its files, never a root, another car's or one outside", async () => {
    const items = base();
    const a = directActions(fakeGoogle(items).g);
    await expect(a["docs.trashFolder"]({ folderId: "avail", plate: "AAX3622" })).rejects.toThrow(/cannot be removed|not inside/);
    await expect(a["docs.trashFolder"]({ folderId: "car1", plate: "ABC1234" })).rejects.toThrow(/not this car's/);
    await expect(a["docs.trashFolder"]({ folderId: "other", plate: "ABC1234" })).rejects.toThrow(/not inside/);
    expect(items.some((i) => i.trashed)).toBe(false);
    await a["docs.trashFolder"]({ folderId: "car1", plate: "AAX 3622" });
    expect(items.find((i) => i.id === "car1")?.trashed).toBe(true); // Drive trashes what is inside with it
    expect(items.filter((i) => i.trashed).map((i) => i.id)).toEqual(["car1"]);
  });
});
