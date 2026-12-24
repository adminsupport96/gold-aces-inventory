import { mkdir, writeFile } from "node:fs/promises";
import { getCurrentUser } from "@/lib/auth";
import { OcrUnavailable, readLines, type OcrLine } from "@/lib/docs/ocr/client";
import { CarScanError, fakeScan, scanCarPhoto, scanToForm } from "@/lib/cars/car-scan";
import { readSellerId } from "@/lib/docs/seller-id";

const MAX_BYTES = 4 * 1024 * 1024; // every upload is 4 MB at most (some hosts refuse a request over 4.5 MB)
const ALLOWED = /^image\/(jpeg|png|webp)$/;
const fail = (error: string, status: number) => Response.json({ error }, { status });

/**
 * The quick scan of "Add a car": one photo of the CR or OR is read by OCR (no AI) and the car's details come back for the
 * form's boxes; with kind=id, the seller's ID of the chosen `type`: its number, expiry, holder's name and whether it names the CR's owner (`owner`).
 * Nothing is saved: the photo is not filed in Drive, no row is written, no copy is kept.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return fail("Not logged in", 401);
  if (!user.modules.includes("documents")) return fail("You do not have the Documents module.", 403);

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("Choose a photo.", 400);
  if (!ALLOWED.test(file.type)) return fail("Send a JPEG, PNG or WebP photo.", 415);
  if (file.size > MAX_BYTES) return fail("That photo is too large (4 MB at most).", 413);

  if (form?.get("kind") === "id") {
    const owner = String(form.get("owner") ?? "").slice(0, 160), type = String(form.get("type") ?? "").slice(0, 60);
    if (process.env.DOCS_FAKE_READER === "1") return Response.json(readSellerId(["LAND TRANSPORTATION OFFICE", "Last Name, First Name, Middle Name", "DELA CRUZ, JUAN PEREZ", "N01-12-345678", "2031/03/14"], owner, type));
    try {
      return Response.json(readSellerId((await readLines({ base64: Buffer.from(await file.arrayBuffer()).toString("base64"), mime: file.type })).map((l) => l.text), owner, type));
    } catch (err) {
      console.info("[docs] scan-id failed");
      return fail(err instanceof OcrUnavailable ? "The photo reader is off just now. Choose the ID and type its number." : "The ID could not be read just now. Choose it and type its number.", 422);
    }
  }

  let seen: OcrLine[] = [];
  try {
    if (process.env.DOCS_FAKE_READER === "1") {
      const fake = fakeScan(file.name);
      if (!fake.legible) throw new CarScanError("Too blurry or dark to read. Take it again, straight on, with everything in view.");
      return Response.json(scanToForm(fake));
    }
    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    const result = await scanCarPhoto({ base64, mime: file.type }, async (img) => { const got = await readLines(img); if (!seen.length) seen = got; return got; });
    await logScan(seen, result);
    return Response.json(result);
  } catch (err) {
    await logScan(seen, { error: err instanceof Error ? err.message : "unknown" });
    console.info("[docs] scan-car failed");
    return fail(err instanceof CarScanError ? err.message : "The photo could not be read just now. Try again, or type the details.", 422);
  }
}

/**
 * For improving the reader on one machine only: with SCAN_LOG_DIR set (never on the server), each scan's OCR lines and what came of them are
 * written there as one JSON file. No photo is kept. The lines hold the owner's name as printed: the folder stays out of git (.gitignore).
 */
async function logScan(lines: OcrLine[], result: unknown) {
  const dir = process.env.SCAN_LOG_DIR?.trim();
  if (!dir || process.env.NODE_ENV === "production") return;
  try {
    await mkdir(dir, { recursive: true });
    await writeFile(`${dir}/${new Date().toISOString().replace(/[:.]/g, "-")}.json`, JSON.stringify({ lines, result }, null, 1));
  } catch { /* a log that cannot be written never stops the scan */ }
}
