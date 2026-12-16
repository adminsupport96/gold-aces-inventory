import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The cars' daily backup (Car documents → Saved copies): one CSV a day in the private docs-backups storage, 30 days kept.
const store = { files: [] as { name: string }[], uploads: [] as string[], removed: [] as string[], failUpload: false, lists: 0 };
let cars: Record<string, unknown>[] = [];
const query = (table: string) => {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "is", "order", "limit", "range", "eq"]) q[m] = () => q;
  q.then = (ok: (v: unknown) => unknown) => ok({ data: table === "docs_units" ? cars : [], error: null });
  return q;
};
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: query,
    storage: { from: () => ({
      list: async () => { store.lists++; return { data: store.files.map((f) => ({ ...f, created_at: null, metadata: { size: 10 } })), error: null }; },
      remove: async (names: string[]) => { store.removed.push(...names); return { error: null }; },
      upload: async (name: string) => { if (store.failUpload) return { error: { message: "storage down" } }; store.uploads.push(name); return { error: null }; },
    }) },
  }),
}));

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-16T02:00:00Z")); // 10 AM in Manila
  Object.assign(store, { files: [], uploads: [], removed: [], failUpload: false, lists: 0 });
  cars = [{ id: "u1", plate_no: "GAI9513", make: "NISSAN" }];
});
afterEach(() => vi.useRealTimers());

describe("the daily copy of the cars", () => {
  it("saves today's copy and removes the ones older than 30 days", async () => {
    store.files = [{ name: "docs-bible-2026-11-01.csv" }, { name: "docs-bible-2026-12-01.csv" }];
    const { saveDailyCopy } = await import("@/lib/docsbible/export-server");
    expect(await saveDailyCopy()).toMatchObject({ saved: true, name: "docs-bible-2026-12-16.csv", count: 1, removed: 1 });
    expect(store.uploads).toEqual(["docs-bible-2026-12-16.csv"]);
    expect(store.removed).toEqual(["docs-bible-2026-11-01.csv"]);
  });

  it("saves nothing when today's copy is there, or when there are no cars", async () => {
    const { saveDailyCopy } = await import("@/lib/docsbible/export-server");
    store.files = [{ name: "docs-bible-2026-12-16.csv" }];
    expect((await saveDailyCopy()).saved).toBe(false);
    store.files = []; cars = [];
    expect((await saveDailyCopy()).saved).toBe(false);
    expect(store.uploads).toEqual([]);
  });

  it("checks once a day per server, and after a failure tries again 10 minutes later", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { saveDailyCopyOnce } = await import("@/lib/docsbible/export-server");
    store.failUpload = true;
    const t = Date.now();
    await saveDailyCopyOnce(t);
    await saveDailyCopyOnce(t + 60_000); // a minute later: not tried again
    expect(store.lists).toBe(1);
    expect(err).toHaveBeenCalledWith("daily copy:", "Could not save the copy: storage down");
    store.failUpload = false;
    await saveDailyCopyOnce(t + 11 * 60_000);
    expect(store.uploads).toEqual(["docs-bible-2026-12-16.csv"]);
    await saveDailyCopyOnce(t + 20 * 60_000); // saved: nothing more today
    expect(store.lists).toBe(2);
  });
});
