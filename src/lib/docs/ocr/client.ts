import "server-only";
import sharp from "sharp";

// The OCR service (ocr/server.py, the `ocr` container): it returns every line of text on a photo with its box and how sure it is.
// It knows nothing about papers; src/lib/docs/ocr/orcr.ts finds the OR/CR details in the lines.

export interface OcrLine { text: string; score: number; x0: number; y0: number; x1: number; y1: number }

/** OCR is turned off (no OCR_URL), down, too slow or answered with an error. The OR/CR check form then opens empty. */
export class OcrUnavailable extends Error {}

const FIVE_MINUTES = 300_000;

type ReadOpts = { url?: string; spaceKey?: string; timeoutMs?: number; fetchImpl?: typeof fetch };

/** OCR.space (OCR_SPACE_KEY) when its key is set, else the OCR container (OCR_URL). */
export async function readLines(image: { base64: string; mime: string }, opts: ReadOpts = {}): Promise<OcrLine[]> {
  const spaceKey = (opts.spaceKey ?? process.env.OCR_SPACE_KEY ?? "").trim();
  if (spaceKey) return readWithOcrSpace(image, spaceKey, opts);
  const base = (opts.url ?? process.env.OCR_URL ?? "").trim().replace(/\/$/, "");
  if (!base) throw new OcrUnavailable("OCR is turned off (no OCR_URL).");
  const doFetch = opts.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await doFetch(`${base}/read`, {
      method: "POST", headers: { "content-type": image.mime }, body: new Uint8Array(Buffer.from(image.base64, "base64")),
      signal: AbortSignal.timeout(opts.timeoutMs ?? FIVE_MINUTES),
    });
  } catch (err) {
    throw new OcrUnavailable(`The OCR service could not be reached: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (!res.ok) throw new OcrUnavailable(`The OCR service answered ${res.status}.`);
  const body = (await res.json().catch(() => null)) as { lines?: unknown } | null;
  if (!body || !Array.isArray(body.lines)) throw new OcrUnavailable("The OCR service sent an answer that could not be read.");
  return body.lines.flatMap((l): OcrLine[] => {
    const line = l as { text?: unknown; score?: unknown; box?: unknown };
    const box = Array.isArray(line.box) ? line.box : [];
    if (typeof line.text !== "string" || !line.text.trim() || typeof line.score !== "number" || box.length !== 4 || !box.every((v) => typeof v === "number")) return [];
    const [x0, y0, x1, y1] = box as number[];
    return [{ text: line.text, score: line.score, x0, y0, x1, y1 }];
  });
}

// OCR.space's free key takes files up to 1 MB: a bigger or non-JPEG/PNG photo is turned into a smaller JPEG first.
const SPACE_URL = "https://api.ocr.space/parse/image";
const SPACE_LIMIT = 1_000_000;
const STEPS: [number, number][] = [[2400, 85], [2000, 80], [1600, 75], [1280, 70]]; // longest side in pixels, JPEG quality

export async function forOcrSpace(bytes: Buffer, mime: string): Promise<{ bytes: Buffer; mime: string }> {
  if ((mime === "image/jpeg" || mime === "image/png") && bytes.length <= SPACE_LIMIT) return { bytes, mime };
  for (const [side, quality] of STEPS) {
    const out = await sharp(bytes, { limitInputPixels: 100_000_000 }).rotate().resize(side, side, { fit: "inside", withoutEnlargement: true }).jpeg({ quality }).toBuffer()
      .catch(() => { throw new OcrUnavailable("The photo could not be opened for OCR."); });
    if (out.length <= SPACE_LIMIT) return { bytes: out, mime: "image/jpeg" };
  }
  throw new OcrUnavailable("The photo is too big for OCR.space even after shrinking.");
}

type SpaceWord = { Left?: unknown; Top?: unknown; Width?: unknown; Height?: unknown };
type SpaceAnswer = { IsErroredOnProcessing?: boolean; ErrorMessage?: unknown; ParsedResults?: { TextOverlay?: { Lines?: { LineText?: unknown; Words?: SpaceWord[] }[] } }[] };

async function readWithOcrSpace(image: { base64: string; mime: string }, key: string, opts: ReadOpts): Promise<OcrLine[]> {
  const photo = await forOcrSpace(Buffer.from(image.base64, "base64"), image.mime);
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(photo.bytes)], { type: photo.mime }), photo.mime === "image/png" ? "photo.png" : "photo.jpg");
  for (const [k, v] of Object.entries({ language: "eng", OCREngine: "2", isOverlayRequired: "true", scale: "true", detectOrientation: "true" })) form.append(k, v);
  let res: Response;
  try {
    res = await (opts.fetchImpl ?? fetch)(SPACE_URL, { method: "POST", headers: { apikey: key }, body: form, signal: AbortSignal.timeout(opts.timeoutMs ?? FIVE_MINUTES) });
  } catch (err) {
    throw new OcrUnavailable(`OCR.space could not be reached: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (!res.ok) throw new OcrUnavailable(`OCR.space answered ${res.status}.`);
  const body = (await res.json().catch(() => null)) as SpaceAnswer | null;
  if (!body || body.IsErroredOnProcessing || !Array.isArray(body.ParsedResults)) {
    const why = Array.isArray(body?.ErrorMessage) ? body.ErrorMessage.join(" ") : String(body?.ErrorMessage ?? "an answer that could not be read");
    throw new OcrUnavailable(`OCR.space: ${why}`);
  }
  const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
  return body.ParsedResults.flatMap((r) => r?.TextOverlay?.Lines ?? []).flatMap((line): OcrLine[] => {
    const text = typeof line.LineText === "string" ? line.LineText.trim() : "";
    const words = (line.Words ?? []).filter((w) => num(w.Left) && num(w.Top) && num(w.Width) && num(w.Height)) as { Left: number; Top: number; Width: number; Height: number }[];
    if (!text || !words.length) return [];
    // shortcut: OCR.space gives no confidence, so every line counts as sure; the person who checks the form is the safety net. Upgrade if a provider with scores is used.
    return [{ text, score: 1, x0: Math.min(...words.map((w) => w.Left)), y0: Math.min(...words.map((w) => w.Top)), x1: Math.max(...words.map((w) => w.Left + w.Width)), y1: Math.max(...words.map((w) => w.Top + w.Height)) }];
  });
}
