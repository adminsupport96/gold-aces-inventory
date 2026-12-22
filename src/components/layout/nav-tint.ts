import type { ModuleId } from "@/lib/navigation";

/** The color of each menu entry's icon (the computer's sidebar, the phone's More), so it is found by its color. */
export const TINT: Partial<Record<ModuleId, string>> = {
  add: "bg-[#f5b800]", cars: "bg-[#0a63c9]", pricing: "bg-orange-700", register: "bg-blue-600", repairs: "bg-red-600", soldinfo: "bg-green-700", releasing: "bg-sky-700",
  new: "bg-green-700", deals: "bg-teal-700", buyers: "bg-indigo-600", reminders: "bg-red-600", activity: "bg-stone-600", settings: "bg-zinc-500", users: "bg-violet-600", sync: "bg-cyan-700",
};
