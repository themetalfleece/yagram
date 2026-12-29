import { expect, it } from "vitest";
import type { Box } from "#config/map.types.ts";
import { importArrows } from "./WorkspacesDrawing.data.ts";
import { routesAround } from "./WorkspacesDrawing.route.ts";

/** Three rows of three boxes, the middle one of each right under the others. */
const BOXES: Box[] = [100, 300, 500].flatMap((y) =>
  [20, 344, 668].map((x) => ({ x, y, width: 300, height: 78 }))
);

/** Where a path is upright, which is where it passes a row. */
function uprightsOf(path: string) {
  return [...path.matchAll(/([\d.-]+) ([\d.-]+)V([\d.-]+)/g)].map(
    ([, x, from, to]) => ({ x: Number(x), y: (Number(from) + Number(to)) / 2 })
  );
}

function isThroughABox({ x, y }: { x: number; y: number }): boolean {
  return BOXES.some(
    (box) =>
      x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height
  );
}

it("leaves an arrow with nothing in its way as one curve", () => {
  const pathBetween = routesAround(BOXES);
  expect(
    pathBetween({ from: { x: 170, y: 178 }, to: { x: 494, y: 296 } }).path
  ).toBe("M170 178C170 237 494 237 494 296");
});

it("leads the others past each row through a gap, up as well as down", () => {
  const pathBetween = routesAround(BOXES);
  for (const [first, second] of [
    [
      { x: 494, y: 50 },
      { x: 494, y: 700 },
    ],
    [
      { x: 494, y: 700 },
      { x: 494, y: 50 },
    ],
    [
      { x: 170, y: 178 },
      { x: 170, y: 496 },
    ],
    [
      { x: 818, y: 178 },
      { x: 170, y: 496 },
    ],
  ] as const) {
    const uprights = uprightsOf(pathBetween({ from: first, to: second }).path);
    expect(uprights).toHaveLength(Math.abs(first.y - second.y) > 400 ? 3 : 1);
    expect(uprights.filter(isThroughABox)).toEqual([]);
  }
});

it("keeps two arrows through one gap apart", () => {
  const pathBetween = routesAround(BOXES);
  const ends = { from: { x: 170, y: 178 }, to: { x: 170, y: 496 } };
  const [one, other] = [pathBetween(ends).path, pathBetween(ends).path];
  expect(uprightsOf(one)).not.toEqual(uprightsOf(other));
});

it("does not cross two arrows of one box, when one goes around the other's", () => {
  const [api, mailer, store] = [["mailer", "store"], ["store"], []].map(
    (imports, index) => ({
      path: ["api", "mailer", "store"][index] ?? "",
      title: "",
      summary: [],
      description: "",
      imports,
      libraries: [],
      box: { x: 20, y: index * 200, width: 300, height: 78 },
    })
  );
  const all = [api, mailer, store].filter((each) => each !== undefined);
  const [toMailer = "", toStore = ""] = importArrows(all).map(
    ({ path }) => path
  );
  // It goes around on the left, so it leaves on the left too.
  expect(Number.parseFloat(toStore.slice(1))).toBeLessThan(
    Number.parseFloat(toMailer.slice(1))
  );
});

it("keeps the arrows of a circle apart where they touch a box", () => {
  const importsOfEach = {
    web: ["core"],
    core: ["plugins", "types"],
    plugins: ["core"],
    types: [],
  };
  const workspaces = Object.entries(importsOfEach).map(
    ([path, imports], index) => ({
      path,
      title: "",
      summary: [],
      description: "",
      imports,
      libraries: [],
      box: { x: 20, y: index * 200, width: 300, height: 78 },
    })
  );
  const arrows = importArrows(workspaces);
  const under = arrows.flatMap(({ from, to, path }) => {
    const [start] = /[\d.-]+/.exec(path) ?? [];
    const [end] = /[\d.-]+(?= [\d.-]+$)/.exec(path) ?? [];
    return [
      from === "core" ? Number(start) : [],
      from === "plugins" && to === "core" ? Number(end) : [],
    ].flat();
  });
  const sorted = under.toSorted((first, second) => first - second);
  expect(sorted).toEqual([95, 170, 245]);
});
