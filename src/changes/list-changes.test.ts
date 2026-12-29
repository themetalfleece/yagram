import { expect, it } from "vitest";
import { listChanges } from "./list-changes.ts";

it("puts commas between names, and none after a sentence", () => {
  const facts = new Map([
    ["Uses", ["orders", "carts"]],
    ["Says", ["Keeps orders.", "Sends them."]],
  ]);
  const { items } = listChanges({
    title: "Parts",
    before: [],
    after: [{ id: "a", title: "A", facts }],
  });
  expect(items[0]?.lines.map(({ after }) => after)).toEqual([
    "orders, carts",
    "Keeps orders. Sends them.",
  ]);
});
