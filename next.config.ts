import { cpSync, existsSync, mkdirSync } from "node:fs";
import { basename } from "node:path";
import type { NextConfig } from "next";

// The photo direction finder (src/lib/docs/upright.ts) runs in the browser from our own address: its files are copied out of node_modules here,
// so they always match the installed version.
const OSD = ["tesseract.js/dist/tesseract.esm.min.js", "tesseract.js/dist/worker.min.js", "@tesseract.js-data/osd/4.0.0/osd.traineddata.gz",
  ...["", "-simd", "-relaxedsimd"].map((k) => `tesseract.js-core/tesseract-core${k}.wasm.js`)].map((f) => `node_modules/${f}`);
if (OSD.every((f) => existsSync(f))) { mkdirSync("public/osd", { recursive: true }); for (const f of OSD) cpSync(f, `public/osd/${basename(f)}`); }

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next", // the browser tests use their own folder so they can run beside `npm run dev`
  /* config options here */
  poweredByHeader: false,
  allowedDevOrigins: ["*.ngrok-free.dev", "*.ngrok-free.app", "192.168.*.*"], // dev only: a page opened through ngrok or from a phone on the same Wi-Fi must reach the dev server's live connection, or its scripts never start

  serverExternalPackages: ["heic-decode", "libheif-js"], // DocsBot's HEIC photos: loaded by Node at run time (with its WebAssembly), not bundled
  output: "standalone", // a small self-contained server for the Docker image
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    staleTimes: { dynamic: 30, static: 180 }, // a page opened again within 30 s (Back, hopping between menu pages) comes from the browser's copy; a save (revalidatePath) or router.refresh still reads it fresh
    authInterrupts: true, // enables forbidden() for admin-only pages
  },
  async headers() {
    // Safe defaults for every page. The microphone is allowed for the voice note; the camera for photos of documents.
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "microphone=(self), camera=(self), geolocation=(), payment=(), usb=()" },
        { key: "Strict-Transport-Security", value: "max-age=15552000; includeSubDomains" },
      ],
    }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
