// The agreement when Gold Aces only reserves a seller's car (the owner's paper AGREEMENT_RESERVE_BUYING, 22 Dec 2026): the whole form on 8.5 x 13 in,
// its own words kept, filled from the Seller card, the buying price and the checked CR. Pure: drawn on screen and into the PDF like the AR (buying-ar.ts).
import { REQUIRED_BY_CASE, type CaseType, type DocType } from "@/lib/docs/types";
import { clean, inWords, parsePrice } from "./layout";
import { fit, MONTHS, ordinal, pesos, roughArWidth, type ArFont, type ArOp, type ArWidth } from "./buying-ar";

export const AGREEMENT_PAGE = { width: 612, height: 936 };
export interface AgreementInput {
  seller_name: string; seller_status: string; seller_address: string; buyer_name: string; buyer_status: string; buyer_address: string;
  reservation: string; price: string; balance: string; office: string;
  make_type: string; motor_no: string; serial_no: string; plate_no: string; date: string; place: string; papers: string[];
  /** the co-owner, when the car has two owners */
  seller2_name?: string;
  /** who signs for the company, when the seller is one */
  seller_rep?: string;
}
/** The papers of the form, its two columns in its own words. */
const LEFT_PAPERS = [["cr", "Original Certificate of Registration"], ["or", "Original/Updated Official/Annual Registration."], ["deed", "5 copies of Deed of Sale"], ["owner_id", "2 photocopies of 2 primary ID w/ 3 specimen signature."],
  ["sparekey", "Sparekey"], ["chattel", "Release of Chattel Mortgage"], ["promissory", "Promissory Note"], ["insurance", "Insurance"]] as const;
const RIGHT_PAPERS = [["handbook", "Service Handbook/Manual"], ["sec_cert", "Secretary Certificate"], ["sec_id", "2 photocopies of 2 primary ID w/ 3 specimen signature"], ["corp_deed", "Corporate Deed of Sale"],
  ["corp_id", "2 photocopies of 2 primary ID w/ 3 specimen signature"], ["board", "Boards Resolution"], ["dti", "Department of Trade & Industry / Security of"]] as const;
/** The same papers for the tick boxes, saying whose ID each one is. */
export const AGREEMENT_PAPERS: [string, string][] = [...LEFT_PAPERS, ...RIGHT_PAPERS].map(([k, label]) => [k, ({ owner_id: "2 photocopies of 2 primary ID (the owner)", sec_id: "2 photocopies of 2 primary ID (the secretary)", corp_id: "2 photocopies of 2 primary ID (who signs for the company)", dti: "DTI / Securities and Exchange Commission" } as Record<string, string>)[k] ?? label.replace(/\.$/, "")]);

const PAPER_OF: Partial<Record<DocType, string>> = { certificate_of_registration: "cr", official_receipt: "or", owner_id: "owner_id", representative_id: "corp_id", deed_company: "corp_deed", secretary_certificate: "sec_cert", secretary_id: "sec_id", board_resolution: "board", chattel_cancellation: "chattel", promissory_note: "promissory" };
/** Ticked to start with: the papers this kind of buying needs, and the spare key when the car has one. */
export const papersToTick = (caseType: CaseType, spareKey: boolean): string[] => [...REQUIRED_BY_CASE[caseType].map((t) => PAPER_OF[t]).filter((x): x is string => !!x), ...(spareKey ? ["sparekey"] : [])];

/** The price less the reservation, or blank until both are known (or when the reservation is not less than the price). */
export function balanceOf(price: string, reservation: string): string {
  const p = parsePrice(price), r = parsePrice(reservation);
  return p && r && r < p ? pesos(p - r) : "";
}

const L = 57.6, R = 571, BODY = 11, MIN = 7;
type Part = string | { v: string; w: number; key?: string };

/** The form's ops, and the values too long for their blanks even at the smallest size. */
export function agreementLayout(d: AgreementInput, w: ArWidth = roughArWidth): { ops: ArOp[]; tooLong: string[] } {
  const ops: ArOp[] = [], tooLong: string[] = [];
  const text = (t: string, x: number, y: number, size = BODY, font: ArFont = "serif") => ops.push({ t, x, y, size, font });
  const centered = (t: string, y: number, size: number, mid = (L + R) / 2, font: ArFont = "serifBold") => text(t, mid - w(t, size, font) / 2, y, size, font);
  const rule = (x1: number, x2: number, y: number) => ops.push({ x1, y1: y, x2, y2: y });
  const put = (v: string, x: number, y: number, max: number, size: number, key?: string, center = true) => {
    fit(v, x, y, max, size, w, ops, center);
    if (key && w(clean(v), MIN, "fill") > max) tooLong.push(key);
  };
  /** One printed line: its words, and its blanks with their values in the middle. */
  const line = (parts: Part[], x: number, y: number, size = BODY) => {
    for (const p of parts) {
      if (typeof p === "string") { text(p, x, y, size); x += w(p, size, "serif"); continue; }
      rule(x, x + p.w, y + 2); put(p.v, x + 2, y, p.w - 4, size - 1, p.key); x += p.w;
    }
  };
  const up = (s: string) => clean(s).toUpperCase();
  const money = (s: string) => { const n = parsePrice(s); return n ? `PHP ${pesos(n)}` : ""; };
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d.date.trim());
  const price = parsePrice(d.price), second = up(d.seller2_name ?? ""), rep = up(d.seller_rep ?? "");
  // a company: its name in the room above the seller's line, who signs for it on the line (with a co-owner there, both on one line)
  const above = second ? `${second} AND` : rep ? `${up(d.seller_name)},` : "";
  const seller = !rep ? d.seller_name : second ? `${d.seller_name}, REP. BY ${rep}` : `REP. BY ${rep}`, signs = rep || d.seller_name;

  centered("AGREEMENT", 64.5, 16);
  text("KNOWN ALL MEN BY THESE PRESENT:", L, 98, 12, "serifBold");
  for (const [who, name, status, address, y] of [["SELLER, and", seller, d.seller_status, d.seller_address, 124.5], ["BUYER, and,", d.buyer_name, d.buyer_status, d.buyer_address, 180]] as const) {
    const key = who.startsWith("SELLER") ? "seller" : "buyer", nameKey = key === "seller" && rep ? "seller_rep" : `${key}_name`, rest = `Philippines, hereinafter referred to as the ${who}`;
    line([{ v: up(name), w: 181, key: nameKey }, `, of legal age, ${status || "single/married"}, and a resident of`], L, y, 12);
    // an address too long for the form's own blank takes a line of its own, in the room under the paragraph
    if (w(up(address), 9, "fill") <= 177) line([{ v: up(address), w: 181 }, `, ${rest}`], L, y + 13.7, 12);
    else { line([{ v: up(address), w: R - L - 4, key: `${key}_address` }, ","], L, y + 13.7, 12); text(rest, L, y + 27.4, 12); }
  }

  if (above) line([{ v: above, w: 181, key: second ? "seller2_name" : "seller_name" }], L, 112, 12); // above the owner's line: the co-owner AND the owner
  line(["Received the amount of ", { v: money(d.reservation), w: 97 }, " reservation for one (1) unit with the following details:"], L, 221);
  ([["Make / Type", d.make_type, "make_type"], ["Engine #", d.motor_no, "motor_no"], ["Chassis #", d.serial_no, "serial_no"], ["Plate Number", d.plate_no, "plate_no"]] as const).forEach(([label, v, key], i) => {
    const y = 234.3 + i * 12.6;
    text(label, 94, y); text(":", 167, y); put(up(v), 178, y, R - 178, BODY, key, false);
  });
  // a price too long in words for its blank goes on in the room under it
  const first = (price ? `${inWords(price)} ONLY (${pesos(price)})` : "").split(" "), more: string[] = [];
  while (w(first.join(" "), 8.5, "fill") > 281) more.unshift(first.pop()!);
  line(["The agreed selling price of the above vehicle ", { v: first.join(" "), w: 285 }, more.length ? "" : "."], L, 297.4);
  if (more.length) line([{ v: more.join(" "), w: 285, key: "price" }, "."], L + w("The agreed selling price of the above vehicle ", BODY, "serif"), 310.4);
  line(["The balance of ", { v: money(d.balance), w: 115 }, " shall be paid on completion of support documents upon turnover"], 94, 323.4);
  line(["of the FOLLOWING DOCUMENTS to the office of ", { v: up(d.office), w: 200, key: "office" }, "."], L, 335.8);

  const papers = (list: readonly (readonly [string, string])[], x: number) => list.forEach(([k, label], i) => {
    const y = 361.2 + i * 12.7;
    text("(", x, y); text(")", x + 10, y);
    if (d.papers.includes(k)) text("X", x + 3.7 + (6.3 - w("X", 8, "fill")) / 2, y - 0.2, 8, "fill");
    text(label, x + 17, y, label.startsWith("2 photo") ? 10 : BODY);
  });
  papers(LEFT_PAPERS, 94); papers(RIGHT_PAPERS, 335.5);
  text("Exchange and Commission", 352.5, 361.2 + 7 * 12.7);

  line(["IN WITNESS WHEREOF, the parties have signed these presents this ", { v: m ? ordinal(+m[3]) : "", w: 40 }, " day of ", { v: m ? MONTHS[+m[2] - 1] : "", w: 60 }, m ? ` ${m[1]} at` : " 202__ at"], L, 475.8);
  line([{ v: up(d.place), w: 200, key: "place" }, "."], L, 488.8);

  for (const [x1, x2, name, label] of [[L, 230, d.buyer_name, "BUYER to be"], [366, 538.4, signs, "VENDOR to be"]] as const) {
    rule(x1, x2, 540.6); put(up(name), x1, 537.5, x2 - x1, 10); centered(label, 552.5, BODY, (x1 + x2) / 2, "serif");
  }
  if (second) { rule(366, 538.4, 512); put(second, 366, 509, 172.4, 10); } // two owners: a line each
  else if (rep) put(up(d.seller_name), 366, 509, 172.4, 10); // the company, over its representative's signature
  centered("SIGNED IN THE PRESENCE OF", 590, BODY);
  rule(94, 276, 616.7); rule(364.5, 547, 616.7);

  // the notary's part: only the names of who signed are filled, in the order of the paper
  text("REPUBLIC OF THE PHILIPPINES", L, 641); text(") s.s", 179, 653.4); centered("ACKNOWLEDGEMENT", 666.5, BODY);
  line(["BEFORE ME, a Notary Public in and for this ", { v: "", w: 122 }, ", personally appeared"], L, 692);
  for (const [t, x] of [["Res. Cert. No.", 257.5], ["Issued on", 367.5], ["At", 466.5]] as const) centered(t, 704.5, BODY, x, "serif");
  (second ? [second, signs, d.buyer_name] : [signs, d.buyer_name, ""]).forEach((name, i) => {
    const y = 718.5 + i * 13.5;
    for (const [a, b] of [[L, 202], [215, 304], [323, 412], [422, 511]]) rule(a, b, y);
    put(up(name), L, y - 2.5, 202 - L, 9);
  });
  text("Known to me and to me known as the same persons who executed the foregoing instrument and they acknowledged", L, 771); text("to me that the same is their voluntary act and deed.", L, 784);
  line(["WITNESS MY HAND AND SEAL this ", { v: "", w: 199 }, "."], L, 808);
  ["Doc. No.", "Book No.", "Page No.", "Series of"].forEach((t, i) => { const y = 833 + i * 12.6; text(t, L, y); rule(130, 246, y + 2); });
  return { ops, tooLong };
}

export const agreementFileName = (plate: string, date: string) => `AGREEMENT_${plate}_${date}.pdf`;
