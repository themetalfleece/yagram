import { expect, it } from "vitest";
import type { PageDrawing, PageNode } from "#config/page-map.types.ts";
import { linksOf } from "./SystemDrawing.data.ts";

function node(title: string): PageNode {
  const box = { x: 0, y: 0, width: 1, height: 1 };
  return {
    title,
    summary: [],
    rows: [],
    details: [],
    technical: [],
    box,
    shape: "box",
    kind: undefined,
    code: undefined,
  };
}

const ARROW = { signal: "", isLater: false, code: undefined };

const system: PageDrawing = {
  label: "A loan",
  size: { width: 1, height: 1 },
  nodes: { held: node("Held"), free: node("Free") },
  connections: [
    {
      ...ARROW,
      from: "held",
      to: "free",
      path: "a",
      label: { text: "two days", x: 0, y: 0 },
    },
    { ...ARROW, from: "free", to: "held", path: "b", label: undefined },
  ],
  zones: [],
  arranged: undefined,
};

it("lists the arrows of a box, also one that has no label", () => {
  expect(linksOf({ system, id: "held", changes: { b: "added" } })).toEqual({
    out: ["two days → Free"],
    in: ["New: ← Free"],
  });
});
