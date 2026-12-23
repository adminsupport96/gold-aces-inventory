import { DEFAULT_SETTINGS } from "./settings";
import type { TradeInInput } from "./types";

/** What a receipt says of the car traded in, as Add a car's boxes: the brand when the unit starts with a known one, and its value as the buying price. */
export function tradeInDetails(ti: TradeInInput, price: boolean): Record<string, string> {
  const unit = ti.unit.trim(), brand = Object.keys(DEFAULT_SETTINGS.colors.brands).find((b) => unit.toLowerCase().startsWith(`${b.toLowerCase()} `));
  const all = { year_model: ti.year, make: brand?.toUpperCase() ?? "", model_variant: brand ? unit.slice(brand.length).trim() : unit, mileage: ti.mileage, buying_price: price ? ti.value : "" };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v.trim()));
}
