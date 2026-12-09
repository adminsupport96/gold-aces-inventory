import { mkdir, writeFile } from "node:fs/promises";
import { getCurrentUser } from "@/lib/auth";
import { readLines, type OcrLine } from "@/lib/docs/ocr/client";
import { CarScanError, fakeScan, scanCarPhoto, scanToForm } from "@/lib/cars/car-scan";

const MAX_BYTES = 4 * 1024 * 1024; // every upload is 4 MB at most (some hosts refuse a request over 4.5 MB)
const ALLOWED = /^image\/(jpeg|png|webp)$/;
const fail = (error: string, status: number) => Response.json({ error }, { status });

/**
 * The quick scan of "Add a car": one photo of the CR or OR is read by OCR (no AI) and the car's details come back for the
 * form's boxes. Nothing is saved: the photo is not filed in Drive, no row is written, no copy is kept.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return fail("Not logged in", 401);
  if (!user.modules.includes("documents")) return fail("You do not have the Car documents module.", 403);

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("Choose a photo.", 400);
  if (!ALLOWED.test(file.type)) return fail("Send a JPEG, PNG or WebP photo.", 415);
  if (file.size > MAX_BYTES) return fail("That photo is too large (4 MB at most).", 413);

  let seen: OcrLine[] = [];
  try {
    if (process.env.DOCS_FAKE_READER === "1") {
      const fake = fakeScan(file.name);
      if (!fake.legible) throw new CarScanError("The photo is too blurry or dark to read. Take it again, straight on and with the whole screen or paper in view.");
      return Response.json(scanToForm(fake));
    }
    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    const result = await scanCarPhoto({ base64, mime: file.type }, async (img) => (seen = await readLines(img)));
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
