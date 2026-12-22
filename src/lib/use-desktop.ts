import { useSyncExternalStore } from "react";

const QUERY = "(width >= 64rem)"; // Tailwind's lg
const subscribe = (cb: () => void) => { const m = window.matchMedia(QUERY); m.addEventListener("change", cb); return () => m.removeEventListener("change", cb); };

/** Whether the window is a computer's (from 1024 px), for what CSS alone cannot switch. False on the server. */
export const useDesktop = () => useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
