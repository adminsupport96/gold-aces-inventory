import type { ModuleId } from "@/lib/navigation";
import type { Role } from "@/lib/roles";

/**
 * Every kind of personal Telegram message. `roles` who may get it, `urgent` messages ignore quiet hours,
 * `when` is only text for the settings page (the schedule itself lives in schedule.ts and the places that send).
 */
export interface NotifyCategory { id: string; label: string; detail: string; when: string; roles: readonly Role[]; /** also everyone who has this module (given to them on the Users page) */ module?: ModuleId; urgent?: boolean; /** posted in the group chat (TELEGRAM_CHAT_ID) instead of to people one by one */ group?: boolean }

export const NOTIFY_CATEGORIES: readonly NotifyCategory[] = [
  // Sales
  { id: "money_digest", label: "My deals: due, overdue, loan waiting", detail: "Your own deals: due in 7 days, due today, late, slow loans, collateral dates.", when: "every morning at 8:00", roles: ["sales", "sales_manager"] },
  { id: "sold_papers_missing", label: "Sold papers still missing on my deal", detail: "The signed AR, the buyer's ID or the deed is missing.", when: "every 3 days, from 2 days after the AR is saved", roles: ["sales", "sales_manager"] },
  { id: "deal_settled", label: "My deal is settled or the loan was released", detail: "", when: "right away", roles: ["sales", "sales_manager"] },
  // Whoever has the Reminders module (the Super Admin and the people given it)
  { id: "overdue_digest", label: "Every deal that is due or overdue", detail: "Every deal: due in 7 days, due today, late, slow loans, collateral dates.", when: "every morning at 8:00", roles: ["sales_manager"], module: "reminders" },
  // Whoever decides on repairs
  { id: "repair_waiting", label: "A repair report is waiting for my approval", detail: "The car, the problems and who reported them. With a chain set, only the person whose turn it is gets it.", when: "right away", roles: ["super_admin", "admin", "sales", "sales_manager"] },
  { id: "for_repair", label: "A car is now for repair", detail: "", when: "within minutes, once per car", roles: ["super_admin", "admin", "sales_manager", "marketing_manager"] },
  // Buying and Documentation
  { id: "docs_lacking", label: "Cars lacking documents", detail: "Each car and what it lacks: the OR, the CR or the owner's ID.", when: "every 3 days at 9:00, to the whole Buying team", roles: ["buying"] },
  { id: "sold_papers_added", label: "Sales added sold papers on a car", detail: "", when: "right away", roles: ["buying", "documentation"] },
  { id: "paper_to_check", label: "New photos need a type", detail: "New photos that need someone to say what they are.", when: "right away", roles: ["buying", "documentation"] },
  { id: "scan_result", label: "A scan finished with warnings, or failed", detail: "One message per car.", when: "right away", roles: ["buying", "documentation"] },
  { id: "ready_to_sold", label: "A car's documents are complete: move it to Sold", detail: "", when: "right away", roles: ["buying", "documentation"] },
  { id: "handoff_reminder", label: "Papers still with the receiver", detail: "The cars handed off and not yet back, with the days out.", when: "every 3 days", roles: ["documentation"] },
  { id: "review_digest", label: "Data check has open items", detail: "Same plate twice, statuses that differ, rows to check.", when: "every morning at 9:00, when there are open items", roles: ["buying", "documentation"] },
  { id: "or_renewal", label: "A car's OR is due or late", detail: "Cars whose OR has expired or expires within 30 days.", when: "every morning at 9:00, on 30, 14, 7 and 0 days before the expiry and then every 7 days while it is late", roles: ["buying", "documentation"] },
  { id: "car_added", label: "Someone else added a new car", detail: "", when: "right away", roles: ["buying", "documentation"] },
  { id: "car_concern", label: "Someone raised a concern about a car's details", detail: "A detail looks wrong. Fix it, then mark it fixed on the car's page.", when: "right away", roles: ["buying"] },
  { id: "trade_in", label: "A buyer is trading in a car", detail: "The car, its value and a link to add it.", when: "right away", roles: ["buying"] },
  // The new units handover (17 Dec 2026): the NEW UNITS tab, the docs officer's DOCS CHECK (column P) and PRICELIST
  { id: "new_unit", label: "A new unit is on the NEW UNITS tab", detail: "The docs officer checks its row (column P); Marketing adds it to PRICELIST.", when: "right away, once per unit", roles: ["documentation", "marketing_manager"] },
  { id: "pricelist_waiting", label: "New units not on PRICELIST yet", detail: "Unsold units of the NEW UNITS tab that are still not on PRICELIST.", when: "every morning at 9:00, when there are some", roles: ["marketing_manager"] },
  { id: "release_requested", label: "A salesperson needs a sold car's releasing docs", detail: "Give the originals to the salesperson, then mark it on Releasing docs.", when: "right away", roles: ["documentation"] },
  { id: "sold_reported", label: "Someone says a car is sold", detail: "Take it off PRICELIST and put it on the sold units sheet.", when: "right away", roles: ["sales_manager"] },
  { id: "back_on_sale", label: "A car goes back on sale", detail: "A sale was cancelled or changed to another unit, and if something is left to do.", when: "right away", roles: ["sales_manager", "marketing_manager"] },
  // Admins
  { id: "system_alert", label: "Something is broken", detail: "The scanner is stuck, an upload or a sync job failed, or the daily backup is missing.", when: "right away, at most once an hour per problem", roles: ["super_admin"], urgent: true, group: true },
  { id: "void_cancel", label: "A receipt was voided, a deal cancelled or deleted", detail: "And who did it.", when: "right away", roles: ["super_admin", "admin"] },
  { id: "user_change", label: "A user was added or changed role", detail: "", when: "right away", roles: ["super_admin"] },
  { id: "weekly_summary", label: "Weekly summary", detail: "Receipts, overdue deals and documents stuck.", when: "Mondays at 8:00", roles: ["super_admin", "admin"] },
];

export const categoryById = (id: string): NotifyCategory | undefined => NOTIFY_CATEGORIES.find((c) => c.id === id);
export const categoriesForRole = (role: Role, modules: readonly ModuleId[] = []): NotifyCategory[] => NOTIFY_CATEGORIES.filter((c) => !c.group && (c.roles.includes(role) || (!!c.module && modules.includes(c.module))));
