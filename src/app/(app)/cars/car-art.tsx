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
