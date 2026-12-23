// The car's page has six tabs. A link to a part of the page (an anchor) knows which tab holds it.
import { TRANSFER_STEPS_SHOWN } from "@/lib/transfers/steps";

export type CarTab = "overview" | "documents" | "payments" | "sale" | "receipts" | "details";
export const TAB_LABEL: Record<CarTab, string> = { overview: "Overview", documents: "IN documents", payments: "OUT documents", sale: "Sale and transfer", receipts: "Receipts", details: "Details" };

/** Which tab holds each part of the page. */
export const TAB_OF_ANCHOR: Record<string, CarTab> = {
  folder: "documents", files: "documents", papers: "documents", approval: "documents", sold: "payments", "sold-upload": "payments", about: "details", register: "details", "remove-car": "details",
  handoff: "sale", transfer: "sale", "sold-info": "sale", receipts: "receipts", payments: "payments", "add-sale": "payments",
};

export const isTab = (v: unknown): v is CarTab => typeof v === "string" && v in TAB_LABEL;
export const carHref = (plate: string, tab: CarTab, anchor?: string) => `/documents/${plate}?tab=${tab}${anchor ? `#${anchor}` : ""}`;
export const hrefOfAnchor = (plate: string, anchor: string | null) => (anchor && TAB_OF_ANCHOR[anchor] ? carHref(plate, TAB_OF_ANCHOR[anchor], anchor) : carHref(plate, "documents"));

/**
 * One line at the top of each tab that says what the tab is and what THIS person does in it, so nobody has to guess where to look.
 * IN documents: the papers the car came with (Buying uploads and checks them; everyone else reads). OUT documents: after the sale (Sales upload them).
 */
export function tabHint(tab: CarTab, who: { editsIn: boolean; editsOut: boolean; seesSales: boolean; editsTransfer?: boolean; receiver?: string }): string {
  switch (tab) {
    case "overview": return who.editsIn ? "Where this car stands and what is next." : who.editsOut ? "Where this car stands. After you sell it, add the OUT documents." : "Where this car stands.";
    case "documents": return who.editsIn ? "The papers the car came with. Upload and check them here." : "The papers the car came with. Read only.";
    case "payments": return who.editsOut ? "After the sale: upload the buyer's ID, the signed deed and the physical AR." : "After the sale: the signed AR, the buyer's ID, the deed and the payment papers.";
    case "sale": return !TRANSFER_STEPS_SHOWN ? "The sale: its receipts with their proofs, the releasing docs and the deed." : who.editsTransfer ? `The sale, and the originals (OR/CR): hand them to ${who.receiver || "the receiver"}, take them back, release them to the buyer.` : "The sale, and where the originals (OR/CR) are. Read only.";
    case "receipts": return "Receipts made in the app (not used for now).";
    case "details": return who.editsIn ? "About the car, its record and its repairs." : "About the car, its record and its repairs.";
  }
}
