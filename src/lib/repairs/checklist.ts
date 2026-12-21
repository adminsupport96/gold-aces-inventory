// The repairs checklist of Add a car (Docs/repairs-checklist.md, adapted): what the buying team ticks a new car needs. Pure.
// Nothing of it is kept on the car: saving turns the ticks into one repair report (one line per group) in car_repairs, which an Approver
// approves on the Repairs page like any other report. So keys and labels can change freely.

export interface RepairItem { key: string; label: string; aliases?: string[]; /** search-only items: shown when searched for (Mechanical group) */ section?: string }
export interface RepairGroup { key: string; label: string; items: RepairItem[]; searchable?: boolean }

const it = (key: string, label: string, aliases?: string[]): RepairItem => ({ key, label, aliases });
const pair = (part: string, label: string): RepairItem[] => [it(`left-${part}`, `Left ${label}`), it(`right-${part}`, `Right ${label}`)];
const searchOnly = (section: string, items: [string, string, string[]?][]): RepairItem[] => items.map(([key, label, aliases]) => ({ key, label, aliases, section }));

export const REPAIR_GROUPS: RepairGroup[] = [
  { key: "paint", label: "Paint", items: [
    it("front-bumper", "Front bumper"), it("rear-bumper", "Rear bumper"), it("hood", "Hood"), it("trunk", "Trunk / tailgate"), it("roof", "Roof"), it("side-mirrors", "Side mirrors"),
    ...pair("fender", "fender"), ...pair("front-door", "front door"), ...pair("rear-door", "rear door"), ...pair("quarter-panel", "quarter panel"),
  ] },
  { key: "whole-body", label: "Whole body", items: [it("washover", "Washover"), it("buffing-whole-body", "Buffing (whole body)"), it("headlight-buffing", "Headlight buffing"), it("remove-stickers", "Remove stickers")] },
  { key: "glass-lights", label: "Glass and lights", items: [it("windshield", "Windshield"), it("rear-glass", "Rear glass"), it("headlights", "Headlights"), it("taillights", "Taillights")] },
  { key: "mechanical", label: "Mechanical and interior", searchable: true, items: [
    it("aircon", "Aircon / compressor", ["ac", "a/c", "compressor"]), it("shock-absorber", "Shock absorber", ["shocks", "strut"]), it("stabilizer-link", "Stabilizer link", ["stab link"]),
    it("wheel-bearing", "Wheel bearing", ["hub bearing", "ugong"]), it("brakes", "Brakes", ["preno"]), it("tires", "Tires / mags", ["tyres", "rims", "ligid", "gulong"]),
    it("engine", "Engine", ["makina"]), it("transmission", "Transmission", ["gearbox", "kambyo"]), it("power-window-switch", "Power window switch"),
    it("hood-trunk-lifter", "Hood / trunk lifter", ["hydraulic", "gas strut"]), it("stereo", "Stereo", ["radio", "head unit"]), it("interior", "Seats / upholstery", ["lingkoranan", "upuan"]),
    it("electrical", "Electrical", ["wiring", "kuryente"]), it("underchassis", "Underchassis / rust", ["taya", "kalawang"]),
    ...searchOnly("Engine", [["pms", "PMS", ["change oil", "preventive maintenance"]], ["timing-belt", "Timing belt"], ["drive-belt", "Drive belt", ["fan belt"]], ["spark-plugs", "Spark plugs"], ["ignition-coil", "Ignition coil"], ["engine-mount", "Engine mount"], ["oil-leak", "Oil leak", ["tulo"]], ["radiator", "Radiator"], ["radiator-fan", "Radiator fan"], ["water-pump", "Water pump"], ["overheating", "Overheating", ["init"]], ["fuel-pump", "Fuel pump"], ["injectors", "Injectors"], ["throttle-body", "Throttle body"], ["air-filter", "Air filter"], ["check-engine", "Check engine light"], ["turbo", "Turbo"], ["exhaust", "Exhaust / muffler", ["muffler", "tambutso"]], ["engine-overhaul", "Engine overhaul"]]),
    ...searchOnly("Transmission", [["clutch", "Clutch"], ["clutch-hydraulics", "Clutch hydraulics"], ["gear-oil", "Gear oil"], ["cv-joint", "CV joint"], ["transmission-mount", "Transmission mount"], ["gear-shifter", "Gear shifter"]]),
    ...searchOnly("Suspension", [["tie-rod-end", "Tie rod end"], ["rack-end", "Rack end"], ["ball-joint", "Ball joint"], ["lower-arm", "Lower arm"], ["coil-spring", "Coil spring"], ["leaf-spring", "Leaf spring"], ["alignment", "Wheel alignment"]]),
    ...searchOnly("Steering", [["steering-rack", "Steering rack"], ["power-steering", "Power steering"]]),
    ...searchOnly("Brakes", [["brake-pads", "Brake pads"], ["brake-shoes", "Brake shoes"], ["brake-disc", "Brake disc / rotor", ["rotor"]], ["brake-caliper", "Brake caliper"], ["brake-fluid", "Brake fluid"], ["brake-master", "Brake master"], ["handbrake", "Handbrake"]]),
    ...searchOnly("Wheels", [["spare-tire", "Spare tire"], ["wheel-covers", "Wheel covers", ["hubcaps"]]]),
    ...searchOnly("Aircon", [["aircon-cleaning", "Aircon cleaning"], ["freon", "Freon"], ["evaporator", "Evaporator"], ["condenser", "Condenser"], ["blower-motor", "Blower motor"], ["cabin-filter", "Cabin filter"]]),
    ...searchOnly("Electrical", [["battery", "Battery"], ["alternator", "Alternator"], ["starter", "Starter"], ["horn", "Horn", ["busina"]], ["wipers", "Wipers"], ["gauge-cluster", "Gauge cluster"], ["central-lock", "Central lock"], ["mirror-motor", "Mirror motor"], ["window-motor", "Window motor"], ["reverse-camera", "Reverse camera"], ["fuses-relays", "Fuses / relays"]]),
    ...searchOnly("Interior", [["dashboard", "Dashboard"], ["headliner", "Headliner", ["ceiling"]], ["carpet", "Carpet"], ["door-trim", "Door trim"], ["door-handle", "Door handle"], ["seatbelt", "Seatbelt"], ["steering-wheel", "Steering wheel", ["manibela"]], ["odor", "Odor", ["baho", "smell"]]]),
    ...searchOnly("Underchassis", [["underchassis-coating", "Underchassis coating"], ["fuel-tank", "Fuel tank"]]),
  ] },
];

const ITEMS = new Map(REPAIR_GROUPS.flatMap((g) => g.items.map((i) => [i.key, i] as const)));
export const isRepairKey = (k: string) => ITEMS.has(k);
export const OTHER_MAX = 150;

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** The Mechanical search: every typed word must be in the label, an alias or the section. Label hits first; at most 8. */
export function searchRepairs(query: string, group: RepairGroup): RepairItem[] {
  const q = words(query);
  if (!q) return [];
  const parts = q.split(" ");
  const rank = (i: RepairItem) => {
    const label = words(i.label);
    if (label.startsWith(q)) return 0;
    if (label.includes(q)) return 1;
    if (parts.every((p) => label.includes(p))) return 2;
    const rest = words([i.section ?? "", ...(i.aliases ?? [])].join(" ") + " " + i.label);
    return parts.every((p) => rest.includes(p)) ? 3 : -1;
  };
  return group.items.map((i) => ({ i, r: rank(i) })).filter((x) => x.r >= 0).sort((a, b) => a.r - b.r).slice(0, 8).map((x) => x.i);
}

/** `typed`: the repairs typed in free text (Add a car's "Type them", 21 Dec 2026), one per row. */
export interface RepairTicks { keys: string[]; other: Record<string, string>; typed?: string }
export const TYPED_MAX = 3000;

/** The ticks as the problems of one repair report: one line per group, "Paint: Front bumper, Left fender, toolbox". Unknown keys are dropped.
 *  Then each typed row as its own line (300 characters a line, as a report holds). */
export function repairProblems(t: RepairTicks): string[] {
  const ticked = new Set(t.keys);
  const typed = (t.typed ?? "").split(/\n+/).map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "").replace(/\s+/g, " ").trim().slice(0, 300)).filter(Boolean);
  return [...REPAIR_GROUPS.flatMap((g) => {
    const other = (t.other[g.key] ?? "").replace(/\s+/g, " ").trim().slice(0, OTHER_MAX);
    const parts = [...g.items.filter((i) => ticked.has(i.key)).map((i) => i.label), ...(other ? [other] : [])];
    if (!parts.length) return [];
    // a report line holds 300 characters (cleanItem): a long group is split into several lines
    const lines: string[] = [];
    for (const p of parts) {
      const last = lines.length - 1;
      if (last >= 0 && lines[last].length + 2 + p.length <= 300) lines[last] += `, ${p}`;
      else lines.push(`${g.label}: ${p}`);
    }
    return lines;
  }), ...typed];
}
