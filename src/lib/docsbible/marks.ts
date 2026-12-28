// The paper marks of a car (CR, OR, deed...): never empty. What a person chose always stays (Yes, No, To follow, N/A; also the Yes of the old sheet for
// a car with no photos). A box nobody has chosen starts as Yes when that paper is in the car's folder (found by the scan, or set as its type by a person),
// otherwise No when the car's case needs the paper and N/A when it does not. The photo is only the starting value. Pure.

export const PAPER_COLUMNS = ["cr", "or_receipt", "deed", "sellers_id", "sec_cert", "sec_ids", "boards_reso", "encumbered", "chattel", "promissory", "stencil"] as const;

/** The paper type of the folder photos (see DocType) and the box it makes Yes. */
export const TYPE_COLUMN: Record<string, string> = {
  official_receipt: "or_receipt", certificate_of_registration: "cr", deed_owner_to_dealer: "deed", deed_company: "deed", owner_id: "sellers_id", representative_id: "sellers_id",
  chattel_cancellation: "chattel", promissory_note: "promissory", secretary_certificate: "sec_cert", secretary_id: "sec_ids", board_resolution: "boards_reso", stencil: "stencil",
};

/** The papers each classification needs (a car with no classification yet needs the three everyone needs; the deed is the company's, 22 Dec 2026). */
export const REQUIRED: Record<string, string[]> = {
  "Clean": ["cr", "or_receipt", "sellers_id"],
  "Repo (bank)": ["cr", "or_receipt", "deed", "sellers_id", "chattel", "sec_cert", "sec_ids"],
  "Encumbered (Indiv)": ["cr", "or_receipt", "deed", "sellers_id", "encumbered", "chattel"],
};
export const requiredFor = (classification: string | null | undefined): string[] => REQUIRED[classification ?? ""] ?? REQUIRED.Clean;

type Values = Record<string, string | null>;

/** The row with every paper box filled in by the rule above. `types` are the paper types found in the car's folder. `coOwner`: two owners, so the ID box needs both IDs. */
export function finishMarks(values: Values, types: Iterable<string>, coOwner = false): Values {
  const all = new Set(types), found = new Set<string>();
  for (const t of all) { const c = TYPE_COLUMN[t]; if (c) found.add(c); }
  if (coOwner && !all.has("co_owner_id")) found.delete("sellers_id");
  const need = requiredFor(values.classification);
  const out = { ...values };
  for (const col of PAPER_COLUMNS) {
    const typed = (values[col] ?? "").trim();
    out[col] = typed || (found.has(col) ? "Yes" : need.includes(col) ? "No" : "N/A");
  }
  return out;
}

/** COMPLETE DOCS?: null until the car has a classification; complete once the OR, the CR and the owner's ID are Yes, whatever the case
 *  (the owner, 16 Dec 2026: the other papers never hold a car back, as on the car's checklist, NEEDED_WHEN_BUYING). */
export function completeOf(v: Values): "COMPLETE" | "NOT YET" | null {
  const cls = v.classification ?? "";
  if (cls === "Not classified (legacy)" || cls === "") return null;
  return ["cr", "or_receipt", "sellers_id"].every((c) => v[c] === "Yes") ? "COMPLETE" : "NOT YET";
}
