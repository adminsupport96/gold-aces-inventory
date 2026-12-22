import { describe, expect, it } from "vitest";
import { addErrors, errorsOfStep, firstBadStep } from "@/lib/docsbible/add-steps";

const car = { make: "GEELY", model_variant: "EX5", year_model: "2026", color: "GRAY", body_type: "SUV", owner_no: "1", buying_payment: "paid" };
const today = "2026-12-22";

describe("Add a car's steps", () => {
  it("each step checks only its own boxes", () => {
    const e = addErrors({ make: "", model_variant: "", year_model: "", color: "", seller_id_expiry: "soon" }, "", today);
    expect(Object.keys(errorsOfStep(e, 1))).toEqual(["seller_id_expiry"]);
    expect(Object.keys(errorsOfStep(e, 2)).sort()).toEqual(["body_type", "color", "make", "model_variant", "year_model"]);
    expect(Object.keys(errorsOfStep(e, 3)).sort()).toEqual(["bought_as", "buying_payment", "owner_no"]);
  });
  it("a complete car has nothing to correct", () => {
    expect(addErrors(car, "clean", today)).toEqual({});
    expect(firstBadStep({})).toBeNull();
  });
  it("a refused save opens the first step to correct", () => {
    expect(firstBadStep(addErrors({ ...car, color: "", arrival_date: "x" }, "", today))).toBe(2);
    expect(firstBadStep({ arrival_date: "It came in before." })).toBe(3);
  });
});
