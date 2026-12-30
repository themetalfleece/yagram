import { expect, it } from "vitest";
import type { PageFlow } from "#config/page-map.types.ts";
import { citedIn, documentAddress } from "./FlowPlayer.data.ts";

it("tells the number of an item from a name with a space", () => {
  const flow: PageFlow = {
    id: "order",
    title: "Order",
    startedBy: "customer",
    steps: [],
    cases: [],
    tells: { docs: ["docs/My notes", "orders 1", "orders 2.1", "plan b"] },
  };
  expect(
    citedIn({ shown: { flow, flowCase: undefined }, list: "docs" })
  ).toEqual([
    { name: "docs/My notes", numbers: [] },
    { name: "orders", numbers: ["1", "2.1"] },
    { name: "plan b", numbers: [] },
  ]);
});

it("links to a document whose name has what an address reads otherwise", () => {
  const address = "https://example.com/{name}.md";
  expect(documentAddress({ address, name: "docs/C# notes?" })).toBe(
    "https://example.com/docs/C%23%20notes%3F.md"
  );
});
