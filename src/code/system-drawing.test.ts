import { describe, expect, it } from "vitest";
import type { SystemMap } from "../config/map.types.ts";
import { EXAMPLE_SYSTEM, exampleRepository } from "../testing/example.ts";
import { describeSystemDrawing } from "./system-drawing.ts";

const { nodes, connections } = EXAMPLE_SYSTEM;

/** The example without the places of its boxes and arrows. */
const FREE: Partial<SystemMap> = {
  size: undefined,
  zones: undefined,
  nodes: Object.fromEntries(
    Object.entries(nodes).map(([id, node]) => [
      id,
      { ...node, box: undefined, group: id === "visitor" ? undefined : "Ours" },
    ])
  ),
  connections: connections.map(({ path: _, ...connection }) => ({
    ...connection,
    label: connection.signal,
  })),
};

function describeWith(change: Partial<SystemMap>) {
  return describeSystemDrawing({
    system: { ...EXAMPLE_SYSTEM, ...change },
    repository: exampleRepository(),
  });
}

describe("describeSystemDrawing", () => {
  it("keeps the places a map gives", () => {
    const { drawing, problems } = describeWith({});
    expect(problems).toEqual([]);
    expect(drawing.nodes.shop?.box).toEqual(nodes.shop?.box);
    expect(drawing.connections[0]?.path).toBe("M150 80 H246");
    expect(drawing.arranged).toBeUndefined();
  });

  it("arranges a drawing without any, with a zone around each group", () => {
    const { drawing, problems } = describeWith(FREE);
    expect(problems).toEqual([]);
    const lefts = Object.values(drawing.nodes).map(({ box }) => box.x);
    expect(lefts).toEqual(lefts.toSorted((first, second) => first - second));
    expect(drawing.zones.map(({ title }) => title)).toEqual(["Ours"]);
    expect(drawing.connections.map(({ label }) => label?.text)).toEqual([
      "ask",
      "answer",
      "keep",
    ]);
  });

  it("keeps arrows from under the icon of a box, when they come from above", () => {
    const ids = ["one", "two", "three", "four"];
    const { drawing } = describeWith({
      ...FREE,
      direction: "down",
      nodes: Object.fromEntries(
        [...ids, "last", "other"].map((id) => [
          id,
          { title: id, summary: [], details: [], kind: "app" },
        ])
      ),
      connections: ids.flatMap((from) =>
        ["last", "other"].map((to) => ({ signal: `${from} ${to}`, from, to }))
      ),
    });
    for (const { to, path } of drawing.connections) {
      const x = Number(path.match(/-?[\d.]+/g)?.at(-2));
      expect(x).toBeGreaterThanOrEqual((drawing.nodes[to]?.box.x ?? 0) + 34);
    }
  });

  it.each<[string, Partial<SystemMap>, string]>([
    [
      "boxes on each other",
      {
        nodes: {
          ...nodes,
          cellar: {
            title: "Cellar",
            summary: [],
            details: [],
            box: nodes.shop?.box,
          },
        },
      },
      'In the drawing of the system, "Shop" and "Cellar" overlap.',
    ],
    [
      "a box outside",
      { size: { width: 600, height: 200 } },
      '"Store" leaves the drawing of the system.',
    ],
    [
      "a box without a place among others",
      {
        nodes: {
          ...nodes,
          cellar: { title: "Cellar", summary: [], details: [] },
        },
      },
      '"Cellar" has no place in the drawing of the system. Give every box a `box`, or none.',
    ],
    [
      "places without a size",
      { size: undefined },
      "The system's boxes have places. Give it a `size` too.",
    ],
    [
      "an arrow without a path between boxes with places",
      { connections: [{ signal: "ask", from: "visitor", to: "shop" }] },
      'The arrow of "ask" has no `path`, and the boxes have places.',
    ],
    [
      "zones around boxes without places",
      { ...FREE, zones: EXAMPLE_SYSTEM.zones },
      "The system has `zones` and boxes without places. Name each box's zone in its `group`.",
    ],
  ])("reports %s", (_, change, problem) => {
    expect(describeWith(change).problems).toEqual([problem]);
  });
});
