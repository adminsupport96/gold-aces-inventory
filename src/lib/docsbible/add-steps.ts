// Add a car in steps (22 Dec 2026): which step holds each box, so a step checks only its own and a refused save opens the step to correct.
import { askedOnAddACar, checkNewUnit, type UnitDetailsInput } from "./add-unit";

/** The steps' names and hints, 1 to 4 (six felt too long). The car is saved at the end of step 3; Finish is its documents and the seller's form. */
export const ADD_STEPS = [["Papers", "Plate, CR, OR and ID"], ["Car", "Make, color, details"], ["Buying", "How we buy it, repairs"], ["Finish", "Other papers, seller"]] as const;
export const SAVE_STEP = 3, FINISH_STEP = 4;

const ID = ["seller_id_type", "seller_id_no", "seller_id_expiry", "co_owner_name", "co_owner_id_type", "co_owner_id_no", "co_owner_id_expiry"];
const BUYING = ["bought_as", "company_rep_name", "owner_no", "buying_price", "buying_below_price", "buying_payment", "buying_source", "arrival_date", "cs_no", "awarded_to", "category"];
/** The step a box is on (every box not of the ID or Buying is on Car). */
export const stepOfField = (k: string) => (ID.includes(k) ? 1 : BUYING.includes(k) ? 3 : 2);

/** What is missing or wrong, every step together: the same rules as the save. */
export function addErrors(details: UnitDetailsInput, boughtAs: string, today: string): Record<string, string> {
  const c = checkNewUnit(details, today);
  return { ...(c.ok ? {} : c.errors), ...askedOnAddACar(boughtAs || undefined, details) };
}
export const errorsOfStep = (errors: Record<string, string>, step: number) => Object.fromEntries(Object.entries(errors).filter(([k]) => stepOfField(k) === step));
/** The first step with something to correct, or null. */
export const firstBadStep = (errors: Record<string, string>) => Object.keys(errors).reduce<number | null>((min, k) => Math.min(min ?? 99, stepOfField(k)), null);
