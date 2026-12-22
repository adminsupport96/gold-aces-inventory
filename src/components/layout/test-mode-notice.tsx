"use client";

import { useEffect } from "react";
import { toast } from "sonner";

/** Test mode, said for 2 seconds when the app opens (the owner, 22 Dec 2026), not on every page. */
export function TestModeNotice() {
  useEffect(() => { toast.info("Test mode: using a copy of the price list sheet.", { id: "test-mode", duration: 2000 }); }, []);
  return null;
}
