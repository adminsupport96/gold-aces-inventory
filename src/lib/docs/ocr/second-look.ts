import "server-only";
import sharp from "sharp";
import type { OcrLine } from "./client";
import type { OrcrField } from "./fields";
import { readOrcr, type OrcrReading } from "./orcr";

// A CR that came back with a gap is looked at twice more, smaller and in gray (24 Dec 2026): on a stamped photocopy the gray one gave the CR number
// right and the small one the series the first look missed. A CR read whole is read once.

type Photo = { base64: string; mime: string };
const EXPECTED: OrcrField[] = ["documentNumber", "make", "series", "yearModel", "chassisNo", "motorNo"];
/** what a second look may fill: never the names, the address or the bank, where a smudge reads like words */
const FILLS: OrcrField[] = [...EXPECTED, "fileNo", "plate", "bodyType", "fuel"];
const SIDE = 1600;

/** The first reading with its gaps filled from the others. An empty box only one of them could fill, or that they read differently, is marked to be checked. */
export function fillGaps(first: OrcrReading, others: OrcrReading[]): OrcrReading {
  const values = { ...first.values };
  let unsure = [...first.unsure];
  for (const f of FILLS) {
    if (values[f] && !unsure.includes(f)) continue;
    const found = others.filter((o) => o.values[f] && !o.unsure.includes(f)).map((o) => o.values[f]!);
    if (found.length) {
      const alone = !values[f] && found.length === 1;
      values[f] = found[0];
      unsure = unsure.filter((u) => u !== f);
      if (alone || found.some((v) => v !== found[0])) unsure.push(f);
    }
    else if (!values[f]) { const guess = others.find((o) => o.values[f]); if (guess) { values[f] = guess.values[f]; unsure.push(f); } }
  }
  return { ...first, values, unsure };
}

/** The CR's reading, with the second looks when the first one has gaps. A look that fails is left out: the first reading stands. */
export async function lookAgain(first: OrcrReading, photo: Photo, lines: (photo: Photo) => Promise<OcrLine[]>): Promise<OrcrReading> {
  if (first.layout !== "cr_old" || EXPECTED.every((f) => first.values[f] && !first.unsure.includes(f))) return first;
  const small = () => sharp(Buffer.from(photo.base64, "base64"), { limitInputPixels: 100_000_000 }).autoOrient().resize(SIDE, SIDE, { fit: "inside", withoutEnlargement: true });
  const looks = await Promise.allSettled([true, false].map(async (gray) =>
    readOrcr("cr", await lines({ base64: (await (gray ? small().grayscale().normalise() : small()).jpeg({ quality: 85 }).toBuffer()).toString("base64"), mime: "image/jpeg" }))));
  return fillGaps(first, looks.flatMap((l) => (l.status === "fulfilled" && l.value.layout === "cr_old" ? [l.value] : [])));
}
