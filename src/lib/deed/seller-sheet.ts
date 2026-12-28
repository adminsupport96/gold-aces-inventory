// The seller's sheet: a plain page the buying team shows or sends the seller so they can check what will go on the deed of sale.
// It must not name the dealer, a buyer or a price (the owner, 16 Dec 2026): only the seller and the vehicle. Pure; drawn by the browser.
import type { Seller } from "@/lib/docs/seller";
import type { DeedInput } from "./layout";

export const BLANK = "________________________";
export interface SellerSheet { title: string; note: string; sections: { heading: "SELLER" | "CO-OWNER" | "VEHICLE"; rows: [label: string, value: string][] }[] }

const or = (v: string) => v.trim() || BLANK;
/** The ID as the deed and the sheet write it: "DRIVER'S LICENSE No. G01-12-345678, exp. 2028-05-10". */
export const idLine = (s: Pick<Seller, "idType" | "idNo" | "idExpiry">) => (s.idType || s.idNo ? [s.idType, s.idNo && `No. ${s.idNo}`].filter(Boolean).join(" ") + (s.idExpiry ? `, exp. ${s.idExpiry}` : "") : "");

export function sellerSheet(s: Seller, car: Pick<DeedInput, "make_type" | "motor_no" | "serial_no" | "color" | "plate_no">, /** the second registered owner */ co: Seller | null = null, /** who signs for the company; null: the seller is a person */ rep: string | null = null): SellerSheet {
  const person = (p: Seller): [string, string][] => [["Name", or(p.name)], ["Address", or(p.address)], ["ID", or(idLine(p))], ["Contact", or(p.contact)], ["Email", or(p.email)]];
  return {
    title: "DETAILS FOR THE DEED OF SALE",
    note: "Please check that everything below is correct.",
    sections: [
      { heading: "SELLER", rows: rep === null ? person(s) : [["Company", or(s.name)], ["Represented by", or(rep)], ...person(s).slice(1)] },
      ...(co ? [{ heading: "CO-OWNER" as const, rows: person(co) }] : []),
      { heading: "VEHICLE", rows: [["Make / Type", or(car.make_type)], ["Motor No.", or(car.motor_no)], ["Serial No.", or(car.serial_no)], ["Color", or(car.color)], ["Plate No.", or(car.plate_no)]] },
    ],
  };
}

export const sellerSheetFileName = (plate: string) => `Deed details ${plate}.pdf`;
