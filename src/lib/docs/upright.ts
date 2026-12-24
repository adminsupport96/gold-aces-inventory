import type { Worker } from "tesseract.js";

// Every photo is sent upright (the owner, 24 Dec 2026). The way the text runs is found on the phone itself: the photo goes nowhere for it. The
// finder's files are served from /osd (copied there by next.config.ts) and fetched with the first photo.

type Turn = 0 | 90 | 180 | 270;
/** `turn`: degrees clockwise that make it upright; `sure`: how sure the finder is */
export interface Direction { turn: number; sure: number }

const SURE = 1; // below it the finder guessed (local samples, 24 Dec 2026)
const LONGEST = 1800; // at 1200 px the small print of an ID was guessed wrong
const PATIENCE = 15_000; // a slow connection never holds an upload back: the photo goes as it was taken

/** Turned only when the whole page is sure and no half of it says otherwise: an upright passport reads upside down as a whole, not in both halves. */
export function agreedTurn(whole: Direction, halves: Direction[]): Turn {
  const sure = halves.filter((h) => h.sure >= SURE);
  return whole.sure >= SURE && sure.length > 0 && sure.every((h) => h.turn === whole.turn) ? (whole.turn as Turn) : 0;
}

/** Photos whose direction is settled (found already, or turned by hand): never turned again by itself. */
export const settled = new WeakSet<File>();

let finder: Promise<Worker> | null = null;
/** Fetches the finder ahead of the first photo. */
export function warmUp(): Promise<Worker> {
  finder ??= (import(/* turbopackIgnore: true */ /* webpackIgnore: true */ `${location.origin}/osd/tesseract.esm.min.js`) as Promise<{ default: typeof import("tesseract.js") }>)
    .then(({ default: t }) => t.createWorker("osd", 0, { legacyCore: true, legacyLang: true, workerPath: "/osd/worker.min.js", corePath: "/osd", langPath: "/osd", errorHandler: () => undefined }))
    .catch((e) => { finder = null; throw e; }); // tried again with the next photo
  return finder;
}

/** A part of a picture (all of it by default) on a canvas, turned clockwise and no longer than `longest`. */
function draw(img: ImageBitmap, turn = 0, longest = Infinity, part = { x: 0, y: 0, w: img.width, h: img.height }): HTMLCanvasElement {
  const scale = Math.min(1, longest / Math.max(img.width, img.height)), w = Math.round(part.w * scale), h = Math.round(part.h * scale);
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = turn % 180 ? [h, w] : [w, h];
  const ctx = canvas.getContext("2d")!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((turn * Math.PI) / 180);
  ctx.drawImage(img, part.x, part.y, part.w, part.h, -w / 2, -h / 2, w, h);
  return canvas;
}

async function directionOf(canvas: HTMLCanvasElement): Promise<Direction> {
  const { data } = await (await warmUp()).detect(canvas);
  return { turn: data.orientation_degrees ?? 0, sure: data.orientation_confidence ?? 0 };
}

async function findTurn(img: ImageBitmap): Promise<Turn> {
  const whole = await directionOf(draw(img, 0, LONGEST));
  if (!whole.turn || whole.sure < SURE) return 0;
  const { width: w, height: h } = img, tall = h >= w;
  const parts = tall ? [{ x: 0, y: 0, w, h: h / 2 }, { x: 0, y: h / 2, w, h: h / 2 }] : [{ x: 0, y: 0, w: w / 2, h }, { x: w / 2, y: 0, w: w / 2, h }];
  const halves: Direction[] = [];
  for (const p of parts) halves.push(await directionOf(draw(img, 0, LONGEST, p)).catch(() => ({ turn: 0, sure: 0 }))); // a half with no text has no direction
  return agreedTurn(whole, halves);
}

/** The photo turned clockwise by hand. */
export async function turnPhoto(photo: File, turn: number): Promise<File> {
  const img = await createImageBitmap(photo);
  const canvas = draw(img, turn);
  img.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
  if (!blob) throw new Error("This photo could not be turned.");
  const out = new File([blob], photo.name, { type: "image/jpeg" });
  settled.add(out);
  return out;
}

/** The photo upright. One the finder is not sure about, or cannot read in time, comes back as it was: an upload never fails for it. */
export async function makeUpright(photo: File): Promise<File> {
  if (settled.has(photo)) return photo;
  let turn: Turn = 0;
  try {
    const img = await createImageBitmap(photo);
    const found = findTurn(img).finally(() => img.close());
    found.catch(() => undefined); // it may still fail after the wait is over
    turn = await Promise.race([found, new Promise<Turn>((_, no) => setTimeout(() => no(new Error("too slow")), PATIENCE))]);
    if (turn) return await turnPhoto(photo, turn);
    settled.add(photo);
  } catch { /* sent as it was taken */ }
  return photo;
}
