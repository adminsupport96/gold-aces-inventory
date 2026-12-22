"use client";

import { useEffect, useSyncExternalStore } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { HIDE_BRAND_KEY, titleWithoutBrand } from "@/lib/hide-brand";

const EVENT = "hide-brand";
const root = () => document.documentElement;
const isHidden = () => "hideBrand" in root().dataset;
const show = (hidden: boolean) => { if (hidden) root().dataset.hideBrand = ""; else delete root().dataset.hideBrand; };
function subscribe(cb: () => void) {
  const otherTab = (e: StorageEvent) => { if (e.key === HIDE_BRAND_KEY) { show(!!e.newValue); cb(); } };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", otherTab);
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", otherTab); };
}
const useHidden = () => useSyncExternalStore(subscribe, isHidden, () => false);

/** Whether this device hides the Gold Aces logo, and the switch for it. Printed papers keep it. */
export function useHideBrand(): [boolean, () => void] {
  const hidden = useHidden();
  const toggle = () => {
    show(!hidden);
    try { if (hidden) localStorage.removeItem(HIDE_BRAND_KEY); else localStorage.setItem(HIDE_BRAND_KEY, "1"); } catch { /* private window: not remembered */ }
    window.dispatchEvent(new Event(EVENT));
  };
  return [hidden, toggle];
}

export function HideBrandButton({ className }: { className?: string }) {
  const [hidden, toggle] = useHideBrand();
  return <Button type="button" variant="outline" className={className} onClick={toggle}>{hidden ? <Eye /> : <EyeOff />} {hidden ? "Show brand" : "Hide brand"}</Button>;
}

/** The browser tab too: its title and its icon, again on every page opened, put back when the brand is shown. */
export function HideBrandInTab() {
  const hidden = useHidden();
  useEffect(() => {
    if (!hidden) return;
    let full = document.title;
    const icons = new Map<HTMLLinkElement, string>();
    const strip = () => {
      const bare = titleWithoutBrand(document.title);
      if (bare !== document.title) { full = document.title; document.title = bare; }
      for (const link of document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]')) if (!icons.has(link)) { icons.set(link, link.href); link.href = "data:,"; }
    };
    strip();
    const watch = new MutationObserver(strip);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      watch.disconnect();
      if (document.title === titleWithoutBrand(full)) document.title = full;
      for (const [link, href] of icons) link.href = href;
    };
  }, [hidden]);
  return null;
}
