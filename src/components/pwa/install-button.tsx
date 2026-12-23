"use client";

import { useSyncExternalStore } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

declare global { interface Window { /** kept by INSTALL_SCRIPT */ installPrompt?: { prompt: () => Promise<unknown> } | null } }

const listen = (changed: () => void) => { window.addEventListener("installable", changed); return () => window.removeEventListener("installable", changed); };
const isInstalled = () => matchMedia("(display-mode: standalone)").matches || !!(navigator as { standalone?: boolean }).standalone;

/** `installed`: this is the installed app already. `install`: opens the phone's own install question; null when the browser has none to open. */
export function useInstall(): { installed: boolean; install: (() => Promise<void>) | null } {
  const prompt = useSyncExternalStore(listen, () => window.installPrompt ?? null, () => null);
  const installed = useSyncExternalStore(listen, isInstalled, () => true);
  return { installed, install: prompt && (async () => { window.installPrompt = null; window.dispatchEvent(new Event("installable")); await prompt.prompt(); }) };
}

/** "Install app" on a computer: appears only when the browser says the app can be installed. */
export function InstallButton({ className }: { className?: string }) {
  const { install } = useInstall();
  if (!install) return null;
  return <Button type="button" variant="outline" className={className} onClick={install}><Download /> Install app</Button>;
}
