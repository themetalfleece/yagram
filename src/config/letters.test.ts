import { expect, it } from "vitest";
import { lettersIn } from "./letters.ts";

it("counts a letter that is as wide as it is high for more than one", () => {
  expect(lettersIn("Shop é")).toBe(6);
  expect(lettersIn("API of PAID")).toBe(12);
  expect(lettersIn("注文")).toBeCloseTo(3.9);
  expect(lettersIn("ワーカー")).toBeCloseTo(7.8);
  expect(lettersIn("A 🛒")).toBeCloseTo(3.95);
});
