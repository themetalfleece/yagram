import { expect, it } from "vitest";
import { sequenceOf } from "./relations.ts";

it("sends what a step names in its order, whatever order the arrows are listed in", () => {
  const box = { x: 0, y: 0, width: 1, height: 1 };
  const node = {
    summary: [],
    details: [],
    box,
    rows: [],
    shape: "box" as const,
    technical: [],
    kind: undefined,
    code: undefined,
  };
  const arrow = { path: "", isLater: false, label: undefined, code: undefined };
  const { rows, actors } = sequenceOf({
    system: {
      label: "",
      size: { width: 1, height: 1 },
      zones: [],
      arranged: undefined,
      nodes: {
        site: { ...node, title: "Site" },
        store: { ...node, title: "Store" },
        user: { ...node, title: "User" },
        mail: { ...node, title: "Mail" },
      },
      connections: [
        { ...arrow, signal: "page", from: "site", to: "user" },
        { ...arrow, signal: "data", from: "store", to: "site" },
      ],
    },
    path: [
      { text: "The page opens.", signals: ["data", "page"], boxes: ["mail"] },
    ],
  });
  expect(rows).toMatchObject([
    { from: "store", to: "site", text: "The page opens." },
    { from: "site", to: "user", text: "page" },
  ]);
  expect(actors.map(({ id }) => id)).toEqual(["store", "site", "user", "mail"]);
});
