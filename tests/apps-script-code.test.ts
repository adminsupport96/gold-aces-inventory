import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";

// Runs the real apps-script/Code.gs against fake Google services.

const SECRET = "test-secret";
const FOLDER_ID = "folder-1";

type Reply = { ok: boolean; data?: unknown; code?: number; message?: string };

function setup(props: Record<string, string> = {}) {
  const folderFiles = new Map<string, string>([["existing.jpg", "file-existing"]]);
  const created: { name: string; mime: string; bytes: number[] }[] = [];
  let locks = 0;

  const properties: Record<string, string> = {
    SECRET,
    ALLOWED_FOLDER_IDS: FOLDER_ID,
    ...props,
  };

  const sandbox: Record<string, unknown> = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => properties[k] ?? null }) },
    ContentService: {
      MimeType: { JSON: "json" },
      createTextOutput: (text: string) => ({ text, setMimeType() { return this; } }),
    },
    LockService: {
      getScriptLock: () => ({ waitLock: () => locks++, releaseLock: () => locks-- }),
    },
    DriveApp: {
      getFolderById: () => ({
        getFilesByName: (name: string) => {
          const id = folderFiles.get(name);
          return { hasNext: () => !!id, next: () => ({ getId: () => id }) };
        },
        createFile: (blob: { name: string }) => {
          folderFiles.set(blob.name, "file-new");
          return { getId: () => "file-new" };
        },
      }),
    },
    Utilities: {
      base64Decode: (s: string) => [...Buffer.from(s, "base64")],
      newBlob: (bytes: number[], mime: string, name: string) => {
        created.push({ name, mime, bytes });
        return { name };
      },
    },
  };
  runInNewContext(readFileSync(fileURLToPath(new URL("../apps-script/Code.gs", import.meta.url)), "utf8"), sandbox);

  const call = (body: Record<string, unknown>): Reply =>
    JSON.parse(
      (sandbox.doPost as (e: unknown) => { text: string })({
        postData: { contents: JSON.stringify({ secret: SECRET, ...body }) },
      }).text,
    );
  return { call, created, locksHeld: () => locks, sandbox, properties };
}

let s: ReturnType<typeof setup>;
beforeEach(() => {
  s = setup();
});

describe("access control", () => {
  it("refuses a missing or wrong secret", () => {
    for (const secret of [undefined, "", "nope", SECRET + "x"]) {
      expect(s.call({ secret, action: "ping" })).toMatchObject({ ok: false, code: 401 });
    }
    expect(s.call({ action: "ping" })).toEqual({ ok: true, data: "pong" });
  });

  it("refuses everything when no SECRET is configured", () => {
    const open = setup({ SECRET: "" });
    expect(open.call({ secret: "", action: "ping" })).toMatchObject({ ok: false, code: 401 });
  });

  it("only reaches allow-listed folders, and reads or writes no Google Sheet (7 Dec 2026)", () => {
    expect(s.call({ action: "drive.find", folderId: "other-folder", name: "x.jpg" })).toMatchObject({ ok: false, code: 403 });
    const none = setup({ ALLOWED_FOLDER_IDS: "" });
    expect(none.call({ action: "drive.find", folderId: FOLDER_ID, name: "x.jpg" })).toMatchObject({ code: 403 });
    for (const action of ["sheets.get", "sheets.getMany", "sheets.tabs", "sheets.update", "sheets.append"])
      expect(s.call({ action, spreadsheetId: "sheet-1", range: "'Inventory'!A1", values: [["x"]] })).toMatchObject({ ok: false, code: 400 });
  });

  it("rejects unknown actions and garbage bodies", () => {
    expect(s.call({ action: "sheets.delete" })).toMatchObject({ ok: false, code: 400 });
    const raw = JSON.parse((s.sandbox.doPost as (e: unknown) => { text: string })({ postData: { contents: "not json" } }).text);
    expect(raw.ok).toBe(false);
    expect(JSON.parse((s.sandbox.doGet as () => { text: string })().text)).toEqual({
      ok: true,
      data: expect.stringContaining("MAD Receipts bridge is running"),
    });
  });
});

describe("drive", () => {
  it("finds an existing file by name, or null", () => {
    expect(s.call({ action: "drive.find", folderId: FOLDER_ID, name: "existing.jpg" })).toEqual({ ok: true, data: "file-existing" });
    expect(s.call({ action: "drive.find", folderId: FOLDER_ID, name: "missing.jpg" })).toEqual({ ok: true, data: null });
  });

  it("uploads decoded bytes with the given name and type", () => {
    const base64 = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");
    expect(
      s.call({ action: "drive.upload", folderId: FOLDER_ID, name: "2556_NKF4771.jpg", mimeType: "image/jpeg", base64 }),
    ).toEqual({ ok: true, data: "file-new" });
    expect(s.created).toEqual([{ name: "2556_NKF4771.jpg", mime: "image/jpeg", bytes: [0xff, 0xd8, 0xff, 0xd9] }]);
  });

  it("rejects empty and oversized files", () => {
    expect(s.call({ action: "drive.upload", folderId: FOLDER_ID, name: "a.jpg", base64: "" })).toMatchObject({ code: 400 });
    expect(
      s.call({ action: "drive.upload", folderId: FOLDER_ID, name: "a.jpg", base64: "A".repeat(15 * 1024 * 1024) }),
    ).toMatchObject({ code: 413 });
  });
});
