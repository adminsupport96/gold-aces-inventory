"use client";

import { useEffect } from "react";

/** Registers the small service worker that shows an offline page. Production only. */
export function RegisterServiceWorker() {
  useEffect(() => {
    // not on the seller's page: its offline page would show the company's name (18 Dec 2026)
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator) || location.pathname.startsWith("/f/")) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // Not installable here (for example an unsupported browser). The app works the same without it.
    });
  }, []);
  return null;
}
