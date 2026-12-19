import "server-only";
import { Readable } from "node:stream";
import { google, type drive_v3 } from "googleapis";
import { manilaToday } from "@/lib/dates";
import { scriptError } from "./apps-script";

// Google Drive reached directly as the owner's Google account (OAuth client + refresh token), in place of the Apps Script
// bridge. It answers the same actions as apps-script/Code.gs, with the same limits: car documents only inside the Available and Sold
// folders, receipt copies only inside the receipts folder. No Google Sheet is read or written here: the price list sheet has its own narrow client (src/lib/pricelist/sheet.ts). Env: GOOGLE_CLIENT_ID,
// GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN (granted the drive scope), plus DOC_AVAILABLE_ID and DOC_SOLD_ID (or DOC_ROOT_ID) and
// RECEIPTS_FOLDER_ID, which were script properties before.

const TIMEOUT_MS = 25_000;
const FOLDER = "application/vnd.google-apps.folder";
const MAX_BYTES = 10 * 1024 * 1024;
const PREVIEW_MAX_BYTES = 4 * 1024 * 1024;
const DIRECT_TYPES = /^image\/(jpeg|png|webp)$/;
const env = (k: string) => process.env[k]?.trim() || "";

export const directConfigured = () => Boolean(env("GOOGLE_CLIENT_ID") && env("GOOGLE_CLIENT_SECRET") && env("GOOGLE_REFRESH_TOKEN"));

export interface Google { drive: drive_v3.Drive; token: () => Promise<string> }

let made: Google | null = null;
function connect(): Google {
  if (made) return made;
  const auth = new google.auth.OAuth2(env("GOOGLE_CLIENT_ID"), env("GOOGLE_CLIENT_SECRET"));
  auth.setCredentials({ refresh_token: env("GOOGLE_REFRESH_TOKEN") });
  made = {
    drive: google.drive({ version: "v3", auth, timeout: TIMEOUT_MS }),
    token: async () => (await auth.getAccessToken()).token ?? "",
  };
  return made;
}

/** An access token of the owner's Google account, for the Sheets calls of the price list (src/lib/pricelist/sheet.ts). */
export const googleToken = () => connect().token();

// One at a time for what creates or moves (two uploads of one car must not make two folders), as the script's lock did.
// shortcut: per server process; enough for the one container this app runs in, upgrade to a database lock if it ever runs twice.
let chain: Promise<unknown> = Promise.resolve();
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn);
  chain = run.catch(() => undefined);
  return run;
}

const q = (s: string) => s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
const normPlate = (t: unknown) => String(t ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const cleanName = (t: unknown) => String(t ?? "").replace(/[/\\\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 100);
const folderUrl = (id: string) => `https://drive.google.com/drive/folders/${id}`;
const fileUrl = (id: string) => `https://drive.google.com/file/d/${id}/view`;

export function directActions(g: Google) {
  const getMeta = async (id: string) =>
    (await g.drive.files.get({ fileId: id, fields: "id, name, mimeType, size, parents, createdTime, thumbnailLink", supportsAllDrives: true })).data;

  async function list(query: string, fields: string, max: number) {
    const out: drive_v3.Schema$File[] = [];
    let pageToken: string | undefined;
    do {
      const r = await g.drive.files.list({ q: `${query} and trashed = false`, fields: `nextPageToken, files(${fields})`, pageSize: 1000, pageToken, supportsAllDrives: true, includeItemsFromAllDrives: true });
      out.push(...(r.data.files ?? []));
      pageToken = r.data.nextPageToken ?? undefined;
    } while (pageToken && out.length < max);
    return out.slice(0, max);
  }
  const subFolders = (parent: string, extra = "") => list(`'${q(parent)}' in parents and mimeType = '${FOLDER}'${extra}`, "id, name", 3000);
  // Car folders sit in a folder per year inside Available and Sold ("2026"), the year it was made or sold (5 Dec 2026).
  // Older ones straight inside Available or Sold stay there and are still found.
  const YEAR = /^\d{4}$/;
  const isYear = (f: drive_v3.Schema$File) => YEAR.test(f.name ?? "");
  async function carFolders(root: string, extra = "") {
    const top = await subFolders(root);
    const here = extra ? await subFolders(root, extra) : top;
    const inYears = await Promise.all(top.filter(isYear).map((y) => subFolders(y.id!, extra)));
    return [...here.filter((f) => !isYear(f)), ...inYears.flat()];
  }

  const roots = new Map<string, string>();
  async function docRoot(which: "available" | "sold"): Promise<string> {
    const own = env(which === "sold" ? "DOC_SOLD_ID" : "DOC_AVAILABLE_ID");
    if (own) return own;
    if (roots.has(which)) return roots.get(which)!;
    const root = env("DOC_ROOT_ID");
    if (!root) throw scriptError(`Set the ${which === "sold" ? "DOC_SOLD_ID" : "DOC_AVAILABLE_ID"} setting (or DOC_ROOT_ID, the folder that holds both)`, 400);
    const found = (await subFolders(root)).filter((f) => (which === "sold" ? /sold/i : /available/i).test(f.name ?? ""));
    if (found.length !== 1) throw scriptError(`Inside DOC_ROOT_ID there must be exactly one folder with "${which}" in its name (found ${found.length})`, 400);
    roots.set(which, found[0].id!);
    return found[0].id!;
  }

  /** Which root a folder sits under (up to 4 levels deep), or null. */
  async function rootOf(folderId: string): Promise<"available" | "sold" | null> {
    const [available, sold] = [await docRoot("available"), await docRoot("sold")];
    let id: string | undefined = folderId;
    for (let depth = 0; depth < 5 && id; depth++) {
      if (id === available) return "available";
      if (id === sold) return "sold";
      id = (await getMeta(id).catch(() => null))?.parents?.[0] ?? undefined; // a parent Google will not show is outside, not an error
    }
    return null;
  }
  async function carFolder(folderId: unknown) {
    const id = String(folderId ?? "");
    const root = id ? await rootOf(id) : null;
    if (!root) throw scriptError("That folder is not inside the Available or Sold folder", 403);
    return { id, root };
  }
  /** A file whose folder is inside Available or Sold. */
  async function carFile(fileId: unknown, message: string) {
    const meta = await getMeta(String(fileId ?? ""));
    const parent = meta.parents?.[0];
    if (!parent || !(await rootOf(parent))) throw scriptError(message, 403);
    return meta;
  }
  const row = (f: drive_v3.Schema$File, root: string) => ({ id: f.id!, name: f.name ?? "", url: folderUrl(f.id!), root });

  async function upload(folderId: string, name: string, mimeType: string, base64: string) {
    if (!base64) throw scriptError("The file is empty", 400);
    const bytes = Buffer.from(base64, "base64");
    if (bytes.length > MAX_BYTES) throw scriptError("The file is too large", 413);
    const r = await g.drive.files.create({ requestBody: { name, parents: [folderId] }, media: { mimeType, body: Readable.from(bytes) }, fields: "id", supportsAllDrives: true });
    return { id: r.data.id!, url: fileUrl(r.data.id!) };
  }
  const createFolder = async (parent: string, name: string) =>
    (await g.drive.files.create({ requestBody: { name, mimeType: FOLDER, parents: [parent] }, fields: "id, name", supportsAllDrives: true })).data;
  const childFolder = async (parent: string, name: string) =>
    (await subFolders(parent, ` and name = '${q(name)}'`))[0] ?? (await createFolder(parent, name));
  const trash = (id: string) => g.drive.files.update({ fileId: id, requestBody: { trashed: true }, supportsAllDrives: true });

  async function findFolder(plateRaw: unknown) {
    const plate = normPlate(plateRaw);
    if (plate.length < 5) throw scriptError("That plate is too short to search", 400);
    const digits = (plate.match(/\d+/g) ?? []).sort((a, b) => b.length - a.length)[0] ?? "";
    const out: ReturnType<typeof row>[] = [];
    for (const which of ["available", "sold"] as const) {
      const found = await carFolders(await docRoot(which), digits.length >= 3 ? ` and name contains '${digits}'` : "");
      for (const f of found) if (normPlate(f.name).includes(plate) && !/^SOLD BEFORE\b/i.test((f.name ?? "").trim())) out.push(row(f, which)); // a bought-back car's first folder: skipped
    }
    return out.slice(0, 10);
  }

  const actions: Record<string, (p: Record<string, unknown>) => Promise<unknown>> = {
    ping: async () => { await g.drive.about.get({ fields: "user(emailAddress)" }); return "pong"; },

    // ---- car documents ----
    "docs.listFolders": async (p) => {
      const which = p.root === "sold" ? "sold" : "available";
      return (await carFolders(await docRoot(which))).map((f) => row(f, which));
    },
    "docs.findFolder": async (p) => findFolder(p.plate),
    "docs.listFiles": async (p) => {
      const car = await carFolder(p.folderId);
      const fields = "id, name, mimeType, size, createdTime";
      const file = (f: drive_v3.Schema$File, prefix: string) => ({ id: f.id!, name: prefix + (f.name ?? ""), mimeType: f.mimeType ?? "", size: Number(f.size ?? 0), createdAt: f.createdTime ?? "", url: fileUrl(f.id!) });
      const out = (await list(`'${q(car.id)}' in parents and mimeType != '${FOLDER}'`, fields, 300)).map((f) => file(f, ""));
      for (const sub of await subFolders(car.id)) {
        if (out.length >= 300) break;
        out.push(...(await list(`'${q(sub.id!)}' in parents and mimeType != '${FOLDER}'`, fields, 300 - out.length)).map((f) => file(f, `${sub.name}/`)));
      }
      return { root: car.root, files: out };
    },
    "docs.upload": async (p) => {
      const car = await carFolder(p.folderId);
      return upload(car.id, String(p.name ?? ""), String(p.mimeType || "image/jpeg"), String(p.base64 ?? ""));
    },
    "docs.preview": async (p) => {
      const meta = await carFile(p.fileId, "That file is not inside the Available or Sold folder");
      if (DIRECT_TYPES.test(meta.mimeType ?? "") && Number(meta.size ?? 0) <= PREVIEW_MAX_BYTES) {
        const r = await g.drive.files.get({ fileId: meta.id!, alt: "media", supportsAllDrives: true }, { responseType: "arraybuffer" });
        return { mimeType: meta.mimeType, base64: Buffer.from(r.data as ArrayBuffer).toString("base64"), via: "file" };
      }
      if (!meta.thumbnailLink) throw scriptError("Google has no preview for this file (yet)", 422);
      const size = Math.max(600, Math.min(2000, Number(p.size) || 1600));
      const image = await fetch(meta.thumbnailLink.replace(/=s\d+$/, `=s${size}`), { headers: { Authorization: `Bearer ${await g.token()}` }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!image.ok) throw scriptError("Could not get a preview of this file", 422);
      return { mimeType: "image/jpeg", base64: Buffer.from(await image.arrayBuffer()).toString("base64"), via: "preview" };
    },
    "docs.trashFile": (p) => locked(async () => {
      const meta = await carFile(p.fileId, "Only a file inside the Available or Sold folder can be removed");
      await trash(meta.id!);
      return { id: meta.id, trashed: true };
    }),
    // a removed car's whole folder (19 Dec 2026): only a folder inside Available or Sold whose name carries that car's plate, never a root or a year folder
    "docs.trashFolder": (p) => locked(async () => {
      const car = await carFolder(p.folderId);
      if (car.id === await docRoot("available") || car.id === await docRoot("sold")) throw scriptError("The Available or Sold folder itself cannot be removed", 403);
      const meta = await getMeta(car.id);
      const plate = normPlate(p.plate);
      const named = [...String(meta.name ?? "").matchAll(/\(([^()]+)\)/g)].some((m) => normPlate(m[1]) === plate);
      if (plate.length < 5 || !named) throw scriptError("That folder is not this car's: its name does not end with the plate in brackets", 403);
      await trash(car.id);
      return { id: car.id, trashed: true };
    }),
    "docs.createFolder": (p) => locked(async () => {
      const name = cleanName(p.name);
      const plate = normPlate(/\(([^()]+)\)$/.exec(name)?.[1]);
      if (plate.length < 5) throw scriptError("The folder name must end with the plate in brackets, like (AAX-3622)", 400);
      const found = await findFolder(plate);
      if (found.length > 1) throw scriptError("More than one folder already has this plate", 409);
      if (found.length === 1) return { ...found[0], created: false };
      const year = await childFolder(await docRoot("available"), manilaToday().slice(0, 4));
      return { ...row(await createFolder(year.id!, name), "available"), created: true };
    }),
    // the folder of a car Gold Aces bought back: renamed "SOLD BEFORE · …" (no other name can be given), it stays where it is
    "docs.renameFolder": (p) => locked(async () => {
      const car = await carFolder(p.folderId);
      const name = cleanName(p.name);
      if (!/^SOLD BEFORE · /.test(name)) throw scriptError('Only a "SOLD BEFORE · " name can be given', 400);
      const r = await g.drive.files.update({ fileId: car.id, requestBody: { name }, fields: "id, name", supportsAllDrives: true });
      return row(r.data, car.root);
    }),
    "docs.move": (p) => locked(async () => {
      const car = await carFolder(p.folderId);
      if (car.root !== "available") throw scriptError("That folder is already in Sold", 409);
      const [available, sold] = [await docRoot("available"), await docRoot("sold")];
      const meta = await getMeta(car.id);
      const parent = meta.parents?.[0] ?? "";
      const inYear = parent !== available && await getMeta(parent).then((f) => f.parents?.[0] === available && isYear(f)).catch(() => false);
      if (parent !== available && !inYear) throw scriptError("Only a car folder of Available (or of its year folder) can be moved", 409);
      const to = await childFolder(sold, manilaToday().slice(0, 4));
      if ((await subFolders(to.id!, ` and name = '${q(meta.name ?? "")}'`)).length) throw scriptError(`Sold already has a folder named "${meta.name}"`, 409);
      await g.drive.files.update({ fileId: car.id, addParents: to.id!, removeParents: parent, supportsAllDrives: true });
      return row(meta, "sold");
    }),

    // ---- receipt audit copies ----
    "receipts.save": (p) => locked(async () => {
      const root = env("RECEIPTS_FOLDER_ID");
      if (!root) throw scriptError("Set the RECEIPTS_FOLDER_ID setting (the Drive folder for the receipt copies)", 400);
      const month = String(p.month ?? "").replace(/[^0-9-]/g, "").slice(0, 7);
      const name = cleanName(p.name);
      if (!month || !name) throw scriptError("The receipt needs a month and a name", 400);
      const folder = await childFolder((await childFolder(root, month)).id!, name);
      const have = new Set((await list(`'${q(folder.id!)}' in parents`, "name", 1000)).map((f) => f.name));
      for (const f of (Array.isArray(p.files) ? p.files : []).slice(0, 12) as { name?: string; mimeType?: string; base64?: string }[]) {
        const fileName = cleanName(f.name);
        if (!f.base64) throw scriptError("A file is empty or too large", 413);
        if (!fileName || have.has(fileName)) continue;
        await upload(folder.id!, fileName, String(f.mimeType || "application/octet-stream"), f.base64);
      }
      return { id: folder.id, url: folderUrl(folder.id!) };
    }),
    "receipts.trash": (p) => locked(async () => {
      const root = env("RECEIPTS_FOLDER_ID");
      if (!root) throw scriptError("Set the RECEIPTS_FOLDER_ID setting (the Drive folder for the receipt copies)", 400);
      const id = String(p.folderId ?? "");
      if (id === root) throw scriptError("The receipts folder itself cannot be removed", 403);
      let at: string | undefined = id;
      for (let depth = 0; depth < 4 && at; depth++) {
        if (at === root) { await trash(id); return { id, trashed: true }; }
        at = (await getMeta(at).catch(() => null))?.parents?.[0] ?? undefined;
      }
      throw scriptError("That folder is not inside the receipts folder", 403);
    }),
  };
  return actions;
}

let actions: ReturnType<typeof directActions> | null = null;

/** The same answer the Apps Script would give for this action, done directly with the Google APIs. */
export async function directCall<T>(action: string, params: Record<string, unknown>): Promise<T> {
  actions ??= directActions(connect());
  const run = actions[action];
  if (!run) throw scriptError("Unknown action", 400);
  try {
    return (await run(params)) as T;
  } catch (e) {
    if (e instanceof Error && typeof (e as { code?: unknown }).code === "number" && !("response" in e)) throw e; // our own refusal
    const status = (e as { status?: number; code?: number | string }).status ?? Number((e as { code?: unknown }).code) ?? 500;
    const message = e instanceof Error ? e.message : String(e);
    if (/invalid_grant/i.test(message)) throw scriptError("Google refused the refresh token (GOOGLE_REFRESH_TOKEN): it expired or was revoked. Make a new one.", 401);
    throw scriptError(`Google: ${message}`, Number.isFinite(status) ? status : 500);
  }
}
