import { addsCars, editsCars, editsPapers, isSalesRole, type Role } from "@/lib/roles";

/** One sentence at the top of a main page that says what THIS person does there, so nobody has to guess where to look. */
/** `receiver`: who takes the originals for the transfer (Settings → Print and company). */
export function pageNote(page: "documents" | "cars" | "repairs", role: Role, receiver = "the receiver"): string {
  if (page === "documents") {
    if (role === "documentation") return `Your part here: every tab. Check the IN and OUT documents, and do the transfer of the originals on the Sale and transfer tab (hand them to ${receiver}, take them back, release them to the buyer).`;
    if (editsPapers(role)) return `Your part here: the IN documents. ${addsCars(role) ? "Add a car with the Add a car button (bottom right), or open one" : "Open a car (the Buying team adds them)"}, upload photos of the papers it came with and say what each one is, check the details read from the OR and CR against the paper, then approve. Sales add the OUT documents after a sale; everyone can read them.`;
    if (isSalesRole(role)) return "Your part here: read any car's IN documents (the papers it came with). After you sell a car, open it and add its OUT documents on the OUT documents tab: the signed AR, the buyer's ID, the deed and the payment papers.";
    return "Every car's documents, for you to read as a reference. Open a car to see its papers and photos.";
  }
  if (page === "cars") return editsCars(role) ? "The price list. Open a car and use Change price or state to update it." : "The price list, for you to read. Open a car to see its details.";
  return editsCars(role) ? "You can approve or reject a repair report and update a job. Say on the approval whether the car can still be displayed." : "Every repair report on the cars, for you to read.";
}
