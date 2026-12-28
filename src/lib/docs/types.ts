// The car documents: what kinds there are, which cases a car can be in, and what each case needs.

/** What the reader sees on a photo, before anyone knows whose ID or which deed it is. */
export const RAW_TYPES = [
  "official_receipt", "certificate_of_registration", "government_id", "deed_of_sale", "chattel_cancellation",
  "promissory_note", "secretary_certificate", "board_resolution", "acknowledgement_receipt", "transmittal_receipt", "stencil",
  "spa", "ex_oficio_sheriff", "voluntary_documents", "secretary_certificate_jfp", "notarized_undertaking", "sec_document",
  // the papers that come back from the transfer (read by the transfer scanner)
  "pnp_clearance", "macro_etching", "other",
] as const;
export type RawType = (typeof RAW_TYPES)[number];

/** What a document is for, once the IDs and deeds are tied to a person (the checklist works on these). */
export const DOC_TYPES = [
  "official_receipt", "certificate_of_registration", "owner_id", "co_owner_id", "deed_owner_to_dealer", "chattel_cancellation", "promissory_note",
  "secretary_certificate", "secretary_id", "representative_id", "board_resolution", "buyer_id", "deed_to_buyer",
  "acknowledgement_receipt", "transmittal_receipt", "stencil",
  // the second OR some cars need: a 2nd owner's OR for the transfer, an encumbered car's OR for the cancellation of the encumbrance
  "or_transfer", "or_cancellation",
  // extra papers some cars come with: they show on the checklist when one is in the folder and are never missing
  "spa", "ex_oficio_sheriff", "voluntary_documents", "secretary_certificate_jfp", "notarized_undertaking", "sec_document",
  "pnp_clearance", "macro_etching",
  // the company's own deed of sale: a car under a company or a financed one (22 Dec 2026)
  "deed_company",
  // a deed with the buyer named and notarized: seen by everyone since 17 Dec 2026
  "deed_closed",
  // seen but not tied to anyone yet: a person decides
  "id_unmatched", "deed_unmatched", "other",
] as const;
export type DocType = (typeof DOC_TYPES)[number];

export const DOC_LABELS: Record<DocType, string> = {
  official_receipt: "Official receipt (OR)",
  or_transfer: "OR for transfer (2nd owner)",
  or_cancellation: "OR for cancellation (encumbered)",
  certificate_of_registration: "Certificate of registration (CR)",
  owner_id: "ID of the registered owner",
  co_owner_id: "ID of the co-owner",
  deed_owner_to_dealer: "Open deed of sale (seller to dealership)",
  deed_company: "Company deed of sale",
  deed_closed: "Notarized closed deed of sale",
  chattel_cancellation: "Cancellation of chattel mortgage",
  promissory_note: "Promissory note",
  secretary_certificate: "Secretary's certificate",
  secretary_id: "Secretary's ID",
  representative_id: "ID of the representative",
  board_resolution: "Board resolution",
  buyer_id: "Buyer's ID",
  deed_to_buyer: "Deed of sale signed with the buyer",
  acknowledgement_receipt: "Acknowledgement of payment (paper copy)",
  transmittal_receipt: "Transmittal receipt",
  stencil: "Stencil (chassis or engine rubbing)",
  spa: "Special Power of Attorney (SPA)",
  ex_oficio_sheriff: "Ex-Oficio Sheriff",
  voluntary_documents: "Voluntary documents",
  secretary_certificate_jfp: "Secretary's certificate of JFP and amended articles of incorporation",
  notarized_undertaking: "Notarized undertaking to change name",
  sec_document: "Securities and Exchange Commission (SEC)",
  pnp_clearance: "PNP (HPG) clearance",
  macro_etching: "Macro-etching",
  id_unmatched: "An ID (whose is not clear)",
  deed_unmatched: "A deed of sale (between whom is not clear)",
  other: "Other / not recognised",
};

/** Documents the app can recognise as a type a person may choose by hand. */
export const CHOOSABLE: DocType[] = [
  "official_receipt", "or_transfer", "or_cancellation", "certificate_of_registration", "owner_id", "co_owner_id", "deed_owner_to_dealer", "deed_company", "chattel_cancellation", "promissory_note",
  "secretary_certificate", "secretary_id", "representative_id", "board_resolution", "buyer_id", "deed_to_buyer", "acknowledgement_receipt", "transmittal_receipt", "stencil",
  "spa", "ex_oficio_sheriff", "voluntary_documents", "secretary_certificate_jfp", "notarized_undertaking", "sec_document", "deed_closed", "other",
];

/** Papers a car may have but does not need: they show on the checklist and never count as missing. */
export const OPTIONAL_DOCS: DocType[] = ["stencil"];
/** Extra papers: listed on the checklist only when one is in the folder, never missing. The open deed is no longer asked for (22 Dec 2026). */
export const EXTRA_DOCS: DocType[] = ["deed_owner_to_dealer", "spa", "ex_oficio_sheriff", "voluntary_documents", "secretary_certificate_jfp", "notarized_undertaking", "sec_document", "deed_closed"];

export const CASES = ["clean", "encumbered", "encumbered_bank", "encumbered_financing", "repo_bank", "company", "company_encumbered"] as const;
export type CaseType = (typeof CASES)[number];
/** The seller type, in plain words: it decides which papers the car needs (staff used to call it "the case"). */
export const CASE_LABELS: Record<CaseType, string> = { clean: "Clean (no loan on the car)", encumbered: "Has a loan", encumbered_bank: "Has a bank loan", encumbered_financing: "Has a financing loan", repo_bank: "Bank repo", company: "Owned by a company", company_encumbered: "Company, with a loan" };
/** What staff may choose: the plain "Encumbered" stays only for cars that already have it, until Buying picks the bank or the financing kind. */
export const CHOOSABLE_CASES: CaseType[] = ["clean", "encumbered_bank", "encumbered_financing", "repo_bank", "company", "company_encumbered"];
export const isCompanyCase = (c: string | null | undefined): boolean => c === "company" || c === "company_encumbered";
export const isEncumbered = (c: CaseType): boolean => c === "encumbered" || c === "encumbered_bank" || c === "encumbered_financing" || c === "company_encumbered";

/** The only papers Buying must collect (the owner, 16 Dec 2026): the OR, the CR and the registered owner's ID (a company's representative's),
 *  and the co-owner's when the car has two owners (28 Dec 2026).
 *  Every other paper of the case is listed as needed too, but the car is never held back for it: it is uploaded once the seller has it on hand (22 Dec 2026). */
export const NEEDED_WHEN_BUYING: DocType[] = ["official_receipt", "certificate_of_registration", "owner_id", "co_owner_id", "representative_id"];

/** The papers listed for each case before the car is sold (the Available folder); only NEEDED_WHEN_BUYING among them count as missing. */
const BASE: DocType[] = ["official_receipt", "certificate_of_registration", "owner_id"];
export const REQUIRED_BY_CASE: Record<CaseType, DocType[]> = {
  clean: BASE,
  encumbered: [...BASE, "deed_company", "chattel_cancellation", "promissory_note"],
  encumbered_bank: [...BASE, "deed_company", "chattel_cancellation", "promissory_note"],
  encumbered_financing: [...BASE, "deed_company", "chattel_cancellation", "promissory_note"],
  repo_bank: [...BASE, "deed_company", "chattel_cancellation", "promissory_note", "secretary_certificate", "secretary_id"],
  company: ["official_receipt", "certificate_of_registration", "representative_id", "deed_company", "secretary_certificate", "secretary_id", "board_resolution"],
  // a company that bought the car under financing: every paper of both lists
  company_encumbered: ["official_receipt", "certificate_of_registration", "representative_id", "deed_company", "secretary_certificate", "secretary_id", "board_resolution", "chattel_cancellation", "promissory_note"],
};

/** The second OR the car needs besides its case's papers (the owner's rules, 15 Dec 2026): a 2nd owner or later brings the OR for the transfer,
 *  an encumbered car the OR for the cancellation of the encumbrance. */
export function secondOrs(caseType: CaseType, ownerNo: number | null): DocType[] {
  return [...(ownerNo !== null && ownerNo >= 2 ? ["or_transfer" as const] : []), ...(isEncumbered(caseType) ? ["or_cancellation" as const] : [])];
}

/** Added for every case when the car is sold. Sales uploads the signed acknowledgement of payment (the AR) with the buyer's ID and the deed. */
export const SOLD_EXTRAS: DocType[] = ["buyer_id", "deed_to_buyer"];
export const AR_PHOTO_LABEL = "AR: photo of the physical copy";

/** A photo's reading, as stored. */
export interface Detection {
  type: RawType;
  confidence: number;
  documentNumber?: string | null;
  plate?: string | null;
  motorNo?: string | null;
  chassisNo?: string | null;
  ownerName?: string | null;
  /** certificate of registration: the owner's address (checked by a person) */
  ownerAddress?: string | null;
  holderName?: string | null;
  sellerName?: string | null;
  buyerName?: string | null;
  secretaryName?: string | null;
  representativeName?: string | null;
  idType?: string | null;
  /** government ID: the holder's address as printed, and the date the ID expires (YYYY-MM-DD) */
  address?: string | null;
  idExpiry?: string | null;
  /** official receipt: the date the registration payment is valid until or due for renewal (YYYY-MM-DD) */
  validUntil?: string | null;
  /** chattel mortgage, its cancellation or the promissory note: the bank or financing company named */
  lender?: string | null;
  /** acknowledgement of payment: the money received (pesos) and the date written on it (YYYY-MM-DD) */
  amount?: number | null;
  documentDate?: string | null;
  /** OR/CR car details, read by OCR and checked by a person (Docs/OCR_READER_DESIGN.md). `lender` holds the CR's "Encumbered to". */
  fileNo?: string | null;
  make?: string | null;
  series?: string | null;
  yearModel?: string | null;
  bodyType?: string | null;
  fuel?: string | null;
  color?: string | null;
  vehicleType?: string | null;
  /** official receipt: the big registration OR, or the small last (latest payment) OR; either one counts as the OR */
  orKind?: "registration" | "last" | null;
  /** deed of sale: open (buyer line blank) or closed (buyer named and notarized) */
  deedKind?: "open" | "closed" | null;
  /** deed of sale: a notary's seal, name and registry details are on it (true), or the page has none (false); null when it cannot be told */
  notarized?: boolean | null;
  /** original paper or a photocopy (xerox) */
  copy?: "original" | "photocopy" | null;
  /** problems seen on this document: torn, cut off, blurry, altered, missing signature or stamp... */
  defects?: string[] | null;
}
