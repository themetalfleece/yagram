import { describe, expect, it } from "vitest";
import type { TourStep } from "../config/map.types.ts";
import {
  EXAMPLE_SYSTEM,
  EXAMPLE_TOUR,
  exampleRepository,
} from "../testing/example.ts";
import { describeTour } from "./tour.ts";

function describeSteps(tour: TourStep[] | undefined) {
  return describeTour({
    system: { ...EXAMPLE_SYSTEM, tour },
    repository: exampleRepository(),
  });
}

const [FIRST, SECOND, THIRD] = EXAMPLE_TOUR;

describe("describeTour", () => {
  it("brings an arrow in with the later of its boxes, or where a step names it", () => {
    const { steps, problems } = describeSteps(EXAMPLE_TOUR);
    expect(problems).toEqual([]);
    expect(steps.map(({ adds, arrows }) => ({ adds, arrows }))).toEqual([
      { adds: ["visitor", "shop"], arrows: [0] },
      { adds: ["store"], arrows: [2] },
      { adds: [], arrows: [1] },
    ]);
    expect(steps[2]?.flow).toEqual({
      id: "order/sold-out",
      title: "Someone orders: It is sold out",
    });
  });

  it("goes box by box, as the flows use them, on a map that wrote none", () => {
    const { steps, problems } = describeSteps(undefined);
    expect(problems).toEqual([]);
    expect(steps).toMatchObject([
      { title: "Visitor", texts: ["Shows the shop."], arrows: [] },
      { title: "Shop", arrows: [0, 1] },
      { title: "Store", arrows: [2] },
    ]);
  });

  it.each<[string, (TourStep | undefined)[], string]>([
    [
      "a box it leaves out",
      [FIRST, THIRD],
      "The tour never adds the box store. Give it a step.",
    ],
    [
      "a box that is not drawn",
      [FIRST, SECOND, { title: "Down", text: "", adds: ["cellar"] }],
      'The tour adds "cellar", which is no box.',
    ],
    [
      "a box that comes twice",
      [FIRST, SECOND, { title: "Again", text: "", adds: ["store"] }],
      "The tour adds the box store twice.",
    ],
    [
      "a step with nothing new",
      [FIRST, SECOND, { title: "Rest", text: "" }],
      'The tour\'s step "Rest" adds nothing.',
    ],
    [
      "an arrow nothing carries",
      [FIRST, SECOND, { title: "Loud", text: "", signals: ["shout"] }],
      'The tour adds "shout", which no arrow carries.',
    ],
    [
      "an arrow before its boxes",
      [{ title: "Early", text: "", signals: ["keep"] }, FIRST, SECOND],
      'The tour adds "keep" before the boxes at its ends are there.',
    ],
    [
      "a flow that is gone",
      [
        FIRST,
        SECOND,
        { title: "Late", text: "", signals: ["answer"], flow: "order/late" },
      ],
      'The tour\'s step "Late" leads to the flow order/late, which is gone.',
    ],
    [
      "code that is gone",
      [
        FIRST,
        SECOND,
        THIRD === undefined
          ? undefined
          : { ...THIRD, code: { file: "gone.ts", from: "const A" } },
      ],
      "The tour shows gone.ts, which is gone, or which git ignores.",
    ],
  ])("reports %s", (_, tour, problem) => {
    const steps = tour.flatMap((step) => step ?? []);
    expect(describeSteps(steps).problems).toEqual([problem]);
  });
});
