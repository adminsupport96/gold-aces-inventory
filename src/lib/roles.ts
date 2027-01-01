// The eight roles, and the one place that says what each may do. Pages and actions ask these helpers, not the role names.
//   Super Admin: everything, including the administration tools (Settings, Users, Sync jobs).
//   Admin: everything in the modules, edit, delete and add, but not the administration tools.
//   Buying: the IN documents of a car: they upload, scan, check and approve the papers the car came with. They only look at the other tabs.
//   Documentation: every tab of a car (IN documents, OUT documents, Sale and transfer); she focuses on the transfer of the originals.
//   Marketing: adds the OUT documents (the buyer's ID, the deed, the AR), looks at the rest of Car documents, Car Inventory and Repairs.
//   Sales: adds the OUT documents after a sale, reads the rest of the car page, and changes Car Inventory and Repairs.
//   Marketing Manager (17 Dec 2026): Online Marketing, plus New cars to price (moves new units into PRICELIST and prices them) and the new-unit messages.
//   Sales Manager (17 Dec 2026): Sales, plus the Reminders page and every due or overdue deal.

export type Role = "super_admin" | "admin" | "buying" | "documentation" | "marketing" | "sales" | "marketing_manager" | "sales_manager";

export const ROLES: Role[] = ["super_admin", "admin", "buying", "documentation", "marketing", "marketing_manager", "sales", "sales_manager"];
export const ROLE_LABELS: Record<Role, string> = { super_admin: "Super Admin", admin: "Admin", buying: "Buying", documentation: "Documentation", marketing: "Online Marketing", sales: "Sales", marketing_manager: "Marketing Manager", sales_manager: "Sales Manager" };
/** Online Marketing and its manager; Sales and its manager: a manager does everything its base role does. */
export const isMarketingRole = (r: Role): boolean => r === "marketing" || r === "marketing_manager";
export const isSalesRole = (r: Role): boolean => r === "sales" || r === "sales_manager";

export const isRole = (v: unknown): v is Role => typeof v === "string" && (ROLES as string[]).includes(v);
/** What the database may still hold from before the roles: approver is an Admin. */
export const roleFromDb = (v: unknown): Role => (v === "approver" ? "admin" : isRole(v) ? v : "sales");

/** The administration tools: Settings, Users, Sync jobs, the bot set-up, deleting data. */
export const isSuper = (r: Role): boolean => r === "super_admin";
/** Oversees everything in the modules: prices, decisions, deleting a transaction or a car, the activity log. */
export const isAdmin = (r: Role): boolean => r === "super_admin" || r === "admin";
/** Add a car: the Buying team and the Admins (owner, 17 and 19 Dec 2026); not Documentation, and no grant gives it. */
/** New cars are added in the owner's other app (31 Dec 2026): Add a car, the DocsBot and the rows of NEW UNITS and PRICELIST are off here. NEXT_PUBLIC_ADD_CARS=on brings them back. */
export const addingCars = (): boolean => process.env.NEXT_PUBLIC_ADD_CARS === "on";
export const addsCars = (r: Role): boolean => addingCars() && (r === "buying" || isAdmin(r));
/** Tells the Sales Manager that a car is sold, so it leaves PRICELIST for the sold units sheet (17 Dec 2026). */
export const reportsSold = (r: Role): boolean => isSalesRole(r) || isMarketingRole(r) || isAdmin(r);
/** Cancels a deal on its page, directly (23 Dec 2026): the Sales team and the Admins. */
export const cancelsDeals = (r: Role): boolean => isSalesRole(r) || isAdmin(r);
/** Says whether a financed sale was approved (28 Dec 2026): the Sales Manager, who gets the 8:00 message about it, and the Admins. */
export const answersFinancing = (r: Role): boolean => r === "sales_manager" || isAdmin(r);
/** Changes a deal's car for another one, with a new AR (23 Dec 2026): the Marketing Manager, the Sales Manager and the Admins. */
export const changesUnits = (r: Role): boolean => r === "sales_manager" || r === "marketing_manager" || isAdmin(r);
/** Has a dashboard of their own on Home, and lands on it (29 Dec 2026): Sales and the Sales Manager. Home is off for everyone else (features.ts). */
export const hasDashboard = (r: Role): boolean => isSalesRole(r);
/** Home shows only their own units and clients, never another agent's: a salesperson. The Sales Manager sees everyone's. */
export const seesOwnOnly = (r: Role): boolean => r === "sales";
/** Takes sold cars off PRICELIST and puts them on the sold units sheet: sees the list of what is left (the Sales Manager, and the Admins). */
export const movesSoldUnits = (r: Role): boolean => r === "sales_manager" || isAdmin(r);
/** Changes the IN documents: uploads the papers the car came with, scans, checks, approves and moves the folders. Sales and Online Marketing only read them. */
export const editsPapers = (r: Role): boolean => r === "super_admin" || r === "admin" || r === "buying" || r === "documentation";
/** Adds the OUT documents after a sale: the buyer's ID, the deed and the AR. Buying only reads them. */
export const editsOut = (r: Role): boolean => r !== "buying";
/** Reviews and approves the OUT documents: Sales (and the Admins). Online Marketing and Documentation add the photos; they do not approve them. */
export const approvesOut = (r: Role): boolean => r === "super_admin" || r === "admin" || isSalesRole(r);
/** Moves a car's folder to Sold (from the OUT documents): Sales and Documentation, and the Admins. */
export const movesToSold = (r: Role): boolean => r === "super_admin" || r === "admin" || isSalesRole(r) || r === "documentation";
/** Changes the Sale and transfer tab: hands the originals to the transfer liaison, takes them back, releases them to the buyer. Everyone else who sees the sale only looks. */
export const editsTransfer = (r: Role): boolean => r === "super_admin" || r === "admin" || r === "documentation";
/** Changes prices and states in Car Inventory, and decides on repairs. */
export const editsCars = (r: Role): boolean => r === "super_admin" || r === "admin" || isSalesRole(r);
/** Posts the cars that are ready to sell, and hears when one is: Online Marketing (and the Admins). */
export const marketsCars = (r: Role): boolean => isMarketingRole(r) || isAdmin(r);
/** Sees the sale and transfer records of cars (buyer names, agreed prices). */
export const seesSales = (r: Role): boolean => !isMarketingRole(r);
/** What Gold Aces paid for a car and the buying below price (not the selling prices): typed in Add a car, seen by the Admins and Buying only. */
/** Buyers & Sellers (21 Dec 2026): the buyers tab for the Admins and the Sales Manager, the sellers tab for those who handle the papers. */
export const seesBuyers = (r: Role): boolean => isAdmin(r) || r === "sales_manager";
export const seesSellers = (r: Role): boolean => editsPapers(r);
export const seesBuyingPrice = (r: Role): boolean => r === "super_admin" || r === "admin" || r === "buying";
