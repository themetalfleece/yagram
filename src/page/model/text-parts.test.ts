import { expect, it } from "vitest";
import { textParts } from "./text-parts.ts";

it("takes what is between backticks as code", () => {
  expect(textParts("Asks `<b>` & waits")).toEqual([
    { start: 0, text: "Asks ", isCode: false },
    { start: 5, text: "<b>", isCode: true },
    { start: 10, text: " & waits", isCode: false },
  ]);
});

it("keeps text with no code in one part", () => {
  expect(textParts("Waits")).toEqual([
    { start: 0, text: "Waits", isCode: false },
  ]);
});
