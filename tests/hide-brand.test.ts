import { expect, it } from "vitest";
import { titleWithoutBrand } from "../src/lib/hide-brand";

it("takes the name off a tab's title, and only off its end", () => {
  expect(titleWithoutBrand("Car Inventory · Gold Aces")).toBe("Car Inventory");
  expect(titleWithoutBrand("Gold Aces")).toBe("Home");
  expect(titleWithoutBrand("Your details")).toBe("Your details");
});
