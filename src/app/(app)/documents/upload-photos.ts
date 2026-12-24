"use client";

import { makeUpright, settled } from "@/lib/docs/upright";

/**
 * What the "choose files" box accepts. These are named types on purpose: with the general "image/*" a phone (Android) opens the camera straight away,
 * with the named ones it opens the gallery and the files, where many photos can be picked at once. The camera has its own button.
 */
export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/heic,image/heif,.jpg,.jpeg,.png,.webp,.heic,.heif";
/** The same, plus PDF scans (deeds and CRs often arrive scanned to PDF). */
export const PAPER_ACCEPT = `${IMAGE_ACCEPT},application/pdf,.pdf`;

export const isHeic = (f: File) => /^image\/hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name);

export async function toJpeg(photo: File): Promise<File> {
  try {
    const { default: heic2any } = await import("heic2any");
    const out = await heic2any({ blob: photo, toType: "image/jpeg", quality: 0.85 });
    const blob = Array.isArray(out) ? out[0] : out;
    return new File([blob], photo.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    throw new Error("This photo could not be converted. Send it as JPEG or PNG.");
  }
}
/** A file sent to the server is 4 MB at most: some hosts (Vercel) refuse a request over 4.5 MB. */
export const MAX_UPLOAD_MB = 4;

const prepared = new WeakSet<File>();

/** A photo ready to send: an iPhone photo (HEIC) becomes JPEG first, then it is made smaller and turned upright in the browser. A PDF is sent as it is. */
export async function prepareImage(original: File): Promise<File> {
  if (prepared.has(original)) return original;
  if (original.type === "application/pdf") {
    if (original.size > MAX_UPLOAD_MB * 1024 * 1024) throw new Error(`This PDF is over ${MAX_UPLOAD_MB} MB: scan it at a lower quality, or send it in parts.`);
    return original;
  }
  const heic = isHeic(original);
  if (!heic && !original.type.startsWith("image/")) throw new Error("Send a photo (JPEG or PNG) or a PDF scan.");
  const { default: imageCompression } = await import("browser-image-compression"); // loaded on the first upload, not with every car page
  const small = await imageCompression(heic ? await toJpeg(original) : original, { maxWidthOrHeight: 2400, initialQuality: 0.85, maxSizeMB: 3, fileType: "image/jpeg", useWebWorker: true });
  if (settled.has(original)) settled.add(small);
  const ready = await makeUpright(small);
  prepared.add(ready);
  return ready;
}
