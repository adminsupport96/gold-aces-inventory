// A small drawing of the car, by its body type and in its own color, so a car is found by its look (phone cards, 22 Dec 2026). No photo is loaded.
const ART = {
  sedan: ["M3 16v-3c0-1.2.8-2 2-2.3l7-1.2L17 5c.8-.7 1.6-1 2.6-1h8.6c1.2 0 2.2.4 3 1.2l4.6 4.3 6.2 1.1c1.8.3 3 1.6 3 3.4v2c0 .8-.6 1.4-1.4 1.4H4.4C3.6 17.4 3 16.8 3 16z", "M15.5 9.5l3.4-3c.3-.3.7-.4 1.1-.4h3.5v3.4zM25 6.1h3c.6 0 1.2.2 1.6.6l3 2.8H25z"],
  suv: ["M3 16V9.8c0-.9.4-1.6 1-2.2L8 4c.6-.6 1.4-1 2.3-1H27c1.1 0 2.1.4 2.9 1.2L35 9l7.3 1.2c1.6.3 2.7 1.5 2.7 3.1V16c0 .8-.6 1.4-1.4 1.4H4.4C3.6 17.4 3 16.8 3 16z", "M8 9l2.4-2.9c.3-.3.6-.5 1-.5H17V9zM18.6 5.6h7.7c.6 0 1.1.2 1.5.6L31 9H18.6z"],
  pickup: ["M3 16v-4.5c0-.6.4-1 1-1h15V4.6c0-.9.7-1.6 1.6-1.6H28c1.1 0 2 .4 2.7 1.2L35 9l7.3 1.2c1.6.3 2.7 1.5 2.7 3.1V16c0 .8-.6 1.4-1.4 1.4H4.4C3.6 17.4 3 16.8 3 16z", "M21.4 9V5.4h6.4c.5 0 1 .2 1.3.6L31.8 9z"],
  van: ["M3 16V5c0-1.1.9-2 2-2h25c1.4 0 2.6.6 3.5 1.7l5 5.3 4 1.2c1.5.4 2.5 1.6 2.5 3.2V16c0 .8-.6 1.4-1.4 1.4H4.4C3.6 17.4 3 16.8 3 16z", "M6 9V5.6h7V9zM14.6 5.6h7V9h-7zM23.2 5.6h6.5c.7 0 1.4.3 1.8.9L33.8 9H23.2z"],
} as const;
const shape = (body: string) => (/PICK/i.test(body) ? "pickup" : /VAN/i.test(body) ? "van" : /SUV|CROSS|MPV|AUV/i.test(body) ? "suv" : "sedan");
/** The first color named wins ("PEARL WHITE", "RED/BLACK"); a color not in the list is gray. */
const PAINT: [RegExp, string][] = [
  [/WHITE|PEARL/, "#ffffff"], [/BLACK/, "#2c2c2e"], [/SILVER/, "#c7c7cc"], [/GR[AE]Y|TITANIUM/, "#8e8e93"], [/MAROON|BURGUNDY/, "#8c1d2f"], [/RED/, "#e5262b"], [/ORANGE/, "#f2801e"], [/YELLOW/, "#f7c600"],
  [/BLUE/, "#1f6fd6"], [/GREEN/, "#2e8b57"], [/BROWN|BRONZE/, "#7b5236"], [/BEIGE|CHAMPAGNE|GOLD/, "#cbb27a"], [/VIOLET|PURPLE/, "#7a4fc0"], [/PINK/, "#ee7fa8"],
];
export function paintOf(color: string): string {
  const c = color.toUpperCase();
  return PAINT.map(([re, hex]) => ({ at: c.search(re), hex })).filter((p) => p.at >= 0).sort((a, b) => a.at - b.at)[0]?.hex ?? "#8e8e93";
}

export function CarArt({ body, color, className }: { body: string; color: string; className?: string }) {
  const [car, glass] = ART[shape(body)], paint = paintOf(color);
  return (
    <svg viewBox="0 0 48 22" className={className} aria-hidden>
      <path d={car} fill={paint} stroke="#1c1c1e" strokeOpacity=".3" strokeWidth=".7" />
      <path d={glass} fill={paint === "#2c2c2e" ? "#aeb4bd" : "#3a3a3c"} />
      {[12, 36].map((x) => <g key={x}><circle cx={x} cy="17.4" r="3.5" fill="#1c1c1e" /><circle cx={x} cy="17.4" r="1.5" fill="#c7c7cc" /></g>)}
    </svg>
  );
}

// The computer's drawing: a plain outline for each body type, one ink (the owner found the colored ones too colorful, 22 Dec 2026).
const LINES = {
  sedan: ["M10.5 19H7c-1.7 0-3-1.2-3-2.8v-3c0-1.4.9-2.4 2.3-2.8l7.2-1.6 6.3-4.3C21.3 3.5 23 3 24.8 3h9c2 0 3.8.7 5.3 2l5.4 4.6 10.3 1.6c3 .5 5.2 2.4 5.2 5.2v.6c0 1.2-.9 2-2 2h-4.5M21.5 19h21", "M19 9.4l3.7-2.7c.8-.6 1.7-.9 2.7-.9H29v3.6zM32 5.8h1.6c1.2 0 2.4.4 3.3 1.2l2.8 2.4H32z"],
  hatch: ["M10.5 19H7.5C6 19 5 18 5 16.6V11c0-1 .3-1.9.9-2.7l3-3.9C9.7 3.5 10.9 3 12.2 3h18.3c2.2 0 4.2.7 5.9 2.1l5.5 4.5 10.5 1.7c3.4.6 5.6 2.5 5.6 5.4v.3c0 1.2-.9 2-2 2h-2.5M21.5 19h21", "M10 9.4l2-2.7c.4-.6 1-.9 1.8-.9H21v3.6zM24 5.8h6.3c1.6 0 3 .5 4.2 1.5l2.5 2.1H24z"],
  suv: ["M10.5 19H7c-1.4 0-2.5-1-2.5-2.4V8.8c0-.8.2-1.6.6-2.3l1.7-3C7.3 2.6 8.2 2 9.3 2h24c1.9 0 3.7.7 5.1 2l5.2 4.8 10.6 1.5c3 .4 4.8 2.3 4.8 5v1.7c0 1.2-.9 2-2 2h-3.5M21.5 19h21", "M8.6 9.4l1.6-3.7c.3-.6.8-.9 1.5-.9H22v4.6zM25 4.8h7.4c1.4 0 2.7.5 3.7 1.4l3.4 3.2H25zM11 .7h19"],
  mpv: ["M10.5 19H7c-1.4 0-2.5-1-2.5-2.4V7.6c0-3.1 2-5.1 5.1-5.1h21.2c2.9 0 5.5 1 7.7 2.9l6.3 5.2 8.2 1.6c3.3.6 5.5 2.4 5.5 4.9 0 1.2-1 1.9-2 1.9h-3M21.5 19h21", "M8 9.6V7.5c0-1.2.8-2 2-2h7v4.1zM20 5.5h9v4.1h-9zM32 5.6c1.6.2 3 .8 4.2 1.8l2.7 2.2H32z"],
  pickup: ["M10.5 19H6c-1.1 0-2-.9-2-2v-5.6c0-.8.6-1.4 1.4-1.4H25V4.4C25 3 26 2 27.4 2h7.4c1.7 0 3.2.7 4.4 1.9l4.9 5.3 10 1.5c3 .4 4.9 2.2 4.9 4.9V17c0 1.2-.9 2-2 2h-3.5M21.5 19h21M25 10v6", "M27.8 9.2V4.8h6.5c1 0 2 .4 2.7 1.2L40 9.2z"],
  van: ["M10.5 19H6.5C5.1 19 4 18 4 16.6V5c0-1.9 1.3-3.2 3.2-3.2h34.3c2.3 0 4.3 1 5.7 2.8l5 6.2 4 1.2c2 .6 3.3 2.2 3.3 4.2V17c0 1.2-.9 2-2 2h-4M21.5 19h21", "M7.5 9.8V5.2H16v4.6zM19 5.2h9v4.6h-9zM31 5.2h8v4.6h-8zM42 5.2c1.1.1 2 .6 2.7 1.5l2.5 3.1H42z"],
} as const;
/** Which outline: the car's own body type; PRICELIST's combined sections (SEDAN/HATCHBACK) take the first one, and no body type is a sedan. */
const outlineOf = (body: string): keyof typeof LINES => (/PICK/i.test(body) ? "pickup" : /MPV|AUV|MINIVAN/i.test(body) ? "mpv" : /VAN/i.test(body) ? "van" : /SUV|CROSS/i.test(body) ? "suv" : /HATCH/i.test(body) && !/SEDAN/i.test(body) ? "hatch" : "sedan");

export function CarOutline({ body, className, thin = false }: { body: string; className?: string; thin?: boolean }) {
  const [car, glass] = LINES[outlineOf(body)];
  return (
    <svg viewBox="2 0 60 24.5" fill="none" stroke="currentColor" strokeWidth={thin ? 0.8 : 1.35} strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 text-[#3a3a3c] dark:text-zinc-200 ${className ?? ""}`} aria-hidden>
      <path d={car} /><path d={glass} className="opacity-55" />{[16, 48].map((x) => <circle key={x} cx={x} cy="19" r="4" />)}
    </svg>
  );
}
