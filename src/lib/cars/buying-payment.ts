/** What Gold Aces has paid the seller (22 Dec 2026): never the car's own status, where Reserved means a buyer reserved it. */
export const BUYING_PAYMENTS = [["paid", "Fully paid"], ["initial", "Initial payment"], ["reserved", "Reserved"]] as const;
export type BuyingPayment = (typeof BUYING_PAYMENTS)[number][0];
export const isBuyingPayment = (v: unknown): v is BuyingPayment => BUYING_PAYMENTS.some(([k]) => k === v);
