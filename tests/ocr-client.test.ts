import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { forOcrSpace, OcrUnavailable, readLines } from "@/lib/docs/ocr/client";

const image = { base64: Buffer.from("fake-jpeg").toString("base64"), mime: "image/jpeg" };
const answer = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

describe("the OCR client", () => {
  it("returns the lines", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return answer(200, { lines: [{ text: "MAKE", score: 0.99, box: [1, 2, 3, 4] }] })();
    }) as unknown as typeof fetch;
    const lines = await readLines(image, { url: "http://ocr:8000", fetchImpl });
    expect(lines).toEqual([{ text: "MAKE", score: 0.99, x0: 1, y0: 2, x1: 3, y1: 4 }]);
    expect(calls[0].url).toBe("http://ocr:8000/read");
    expect(calls[0].init.method).toBe("POST");
    expect(new Headers(calls[0].init.headers).get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(calls[0].init.body as Uint8Array).toString()).toBe("fake-jpeg");
  });

  it("is unavailable without OCR_URL", async () => {
    await expect(readLines(image, { url: "" })).rejects.toBeInstanceOf(OcrUnavailable);
  });

  it("is unavailable on a server error", async () => {
    await expect(readLines(image, { url: "http://ocr:8000", fetchImpl: answer(500, { error: "boom" }) as unknown as typeof fetch })).rejects.toBeInstanceOf(OcrUnavailable);
  });

  it("is unavailable when the service cannot be reached", async () => {
    const down = (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
    await expect(readLines(image, { url: "http://ocr:8000", fetchImpl: down })).rejects.toBeInstanceOf(OcrUnavailable);
  });

  it("drops malformed lines", async () => {
    const fetchImpl = answer(200, { lines: [{ text: "", score: 1, box: [1, 2, 3, 4] }, { text: "X", score: 1, box: ["a", 2, 3, 4] }, { text: "OK", score: 0.5, box: [0, 0, 5, 5] }] }) as unknown as typeof fetch;
    expect(await readLines(image, { url: "http://ocr:8000", fetchImpl })).toEqual([{ text: "OK", score: 0.5, x0: 0, y0: 0, x1: 5, y1: 5 }]);
  });
});

describe("OCR.space (OCR_SPACE_KEY)", () => {
  const spaceAnswer = {
    IsErroredOnProcessing: false,
    ParsedResults: [{ TextOverlay: { Lines: [
      { LineText: "PLATE NO.", Words: [{ WordText: "PLATE", Left: 10, Top: 20, Width: 40, Height: 12 }, { WordText: "NO.", Left: 55, Top: 21, Width: 20, Height: 12 }] },
      { LineText: "  ", Words: [{ Left: 0, Top: 0, Width: 1, Height: 1 }] },
      { LineText: "ABC1234", Words: [{ Left: "x", Top: 0, Width: 1, Height: 1 }] },
    ] } }],
  };

  it("wins over OCR_URL and turns each line's words into one box", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return answer(200, spaceAnswer)(); }) as unknown as typeof fetch;
    const lines = await readLines(image, { url: "http://ocr:8000", spaceKey: "k-123", fetchImpl });
    expect(lines).toEqual([{ text: "PLATE NO.", score: 1, x0: 10, y0: 20, x1: 75, y1: 33 }]);
    expect(calls[0].url).toBe("https://api.ocr.space/parse/image");
    expect(new Headers(calls[0].init.headers).get("apikey")).toBe("k-123");
    const form = calls[0].init.body as FormData;
    expect(form.get("OCREngine")).toBe("2");
    expect(form.get("isOverlayRequired")).toBe("true");
    expect(Buffer.from(await (form.get("file") as Blob).arrayBuffer()).toString()).toBe("fake-jpeg");
  });

  it("is unavailable when OCR.space reports an error (it answers 200)", async () => {
    const fetchImpl = answer(200, { IsErroredOnProcessing: true, ErrorMessage: ["You may only perform this action upto maximum 500 number of times within 1 day(s)"] }) as unknown as typeof fetch;
    await expect(readLines(image, { spaceKey: "k", fetchImpl })).rejects.toThrow(/500 number of times/);
  });

  it("is unavailable on a refused key or when unreachable", async () => {
    await expect(readLines(image, { spaceKey: "k", fetchImpl: answer(403, {}) as unknown as typeof fetch })).rejects.toBeInstanceOf(OcrUnavailable);
    const down = (async () => { throw new TypeError("fetch failed"); }) as unknown as typeof fetch;
    await expect(readLines(image, { spaceKey: "k", fetchImpl: down })).rejects.toBeInstanceOf(OcrUnavailable);
  });

  it("shrinks a photo over 1 MB into a JPEG under it, and keeps a small JPEG as it is", async () => {
    const big = await sharp({ create: { width: 1200, height: 1200, channels: 3, background: "#888", noise: { type: "gaussian", mean: 128, sigma: 40 } } }).png().toBuffer();
    expect(big.length).toBeGreaterThan(1_000_000);
    const out = await forOcrSpace(big, "image/png");
    expect(out.mime).toBe("image/jpeg");
    expect(out.bytes.length).toBeLessThanOrEqual(1_000_000);
    const small = Buffer.from("fake-jpeg");
    expect((await forOcrSpace(small, "image/jpeg")).bytes).toBe(small);
  }, 20_000);

  describe("a photo that is not upright", () => {
    const words = (x: number, y: number, dx: number, dy: number) => [0, 1, 2].map((i) => ({ Left: x + i * dx, Top: y + i * dy, Width: 10, Height: 10 }));
    const page = (dx: number, dy: number, text: string) => ({ ParsedResults: [{ TextOverlay: { Lines: [{ LineText: text, Words: words(200, 200, dx, dy) }, { LineText: "1", Words: words(5, 5, 0, 0).slice(0, 1) }] } }] });
    /** answers `first`, then `second`; keeps the size of each photo sent */
    const reader = (first: unknown, second: unknown, status = 200) => {
      const sent: string[] = [];
      const fetchImpl = (async (_: string, init: RequestInit) => {
        const m = await sharp(Buffer.from(await ((init.body as FormData).get("file") as Blob).arrayBuffer())).metadata();
        sent.push(`${m.width}x${m.height}`);
        return sent.length === 1 ? answer(200, first)() : answer(status, second)();
      }) as unknown as typeof fetch;
      return { sent, fetchImpl };
    };
    const photo = async (orientation?: number) => {
      const img = sharp({ create: { width: 60, height: 40, channels: 3, background: "#888" } }).jpeg();
      return { base64: (await (orientation ? img.withMetadata({ orientation }) : img).toBuffer()).toString("base64"), mime: "image/jpeg" };
    };

    it.each([["down", 0, 50, "40x60"], ["up", 0, -50, "40x60"], ["backwards", -50, 0, "60x40"]])("is turned and read again when its lines run %s", async (_, dx, dy, size) => {
      const { sent, fetchImpl } = reader(page(dx, dy, "SIDEWAYS"), page(50, 0, "UPRIGHT"));
      expect((await readLines(await photo(), { spaceKey: "k", fetchImpl })).map((l) => l.text)).toEqual(["UPRIGHT", "1"]);
      expect(sent).toEqual(["60x40", size]);
    });

    it("is read once when upright", async () => {
      const { sent, fetchImpl } = reader(page(50, 3, "UPRIGHT"), page(50, 0, "AGAIN"));
      await readLines(await photo(), { spaceKey: "k", fetchImpl });
      expect(sent).toEqual(["60x40"]);
    });

    it("keeps the first read when the second one fails", async () => {
      const { sent, fetchImpl } = reader(page(0, 50, "SIDEWAYS"), {}, 500);
      expect((await readLines(await photo(), { spaceKey: "k", fetchImpl }))[0].text).toBe("SIDEWAYS");
      expect(sent).toHaveLength(2);
    });

    it("is sent upright from the start when the camera marked how it was held", async () => {
      const { sent, fetchImpl } = reader(page(50, 0, "UPRIGHT"), page(50, 0, "AGAIN"));
      await readLines(await photo(6), { spaceKey: "k", fetchImpl });
      expect(sent).toEqual(["40x60"]);
    });
  });

  it("is unavailable for a file that is not a picture", async () => {
    await expect(forOcrSpace(Buffer.from("not an image"), "application/pdf")).rejects.toBeInstanceOf(OcrUnavailable);
  });
});
