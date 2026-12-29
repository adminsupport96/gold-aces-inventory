import { expect, it } from "vitest";
import { locate } from "@/lib/google/headings";

it("finds a moved heading, leaves out one taken out, and never takes an added or a repeated one for the app's", () => {
  expect(locate(["A", "B", "C"], ["c", " A ", "B"])).toEqual([1, 2, 0]);
  expect(locate(["A", "B", "C"], ["A", "MY NOTES", "C"])).toEqual([0, -1, 2]);
  expect(locate(["OWNER", "REMARKS", "KEY", "REMARKS"], ["REMARKS", "OWNER", "KEY", "REMARKS"])).toEqual([1, -1, 2, 3]);
});
