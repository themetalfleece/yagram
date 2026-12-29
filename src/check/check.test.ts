import { describe, expect, it } from "vitest";
import type { Flow, SystemMap, TourStep } from "../config/map.types.ts";
import type { Workspace, WorkspacesPart } from "../config/page-map.types.ts";
import { EXAMPLE_SYSTEM } from "../testing/example.ts";
import { checkFlows } from "./flows.ts";
import { checkLengths, MOST } from "./lengths.ts";
import { checkSystem } from "./system.ts";
import { checkWorkspaceBoxes } from "./workspace-boxes.ts";

const FLOW: Flow = {
  id: "order",
  title: "Someone orders",
  startedBy: "A visitor",
  steps: [{ text: "Asks.", signals: ["ask"] }],
  cases: [],
};

const LATE = [{ text: "Stops.", boxes: ["shop"] }];

/** The two ends of an arrow: `site db`. */
function ends(arrow: string): [string, string] {
  const [from = "", to = ""] = arrow.split(" ");
  return [from, to];
}

function problemsOf(...flows: Flow[]): string[] {
  return checkFlows({ ...EXAMPLE_SYSTEM, flows: [{ title: "All", flows }] });
}

describe("checkFlows", () => {
  it("finds nothing in flows that play", () => {
    expect(checkFlows(EXAMPLE_SYSTEM)).toEqual([]);
  });

  it.each<[string, Flow[], string]>([
    [
      "a signal no arrow carries",
      [{ ...FLOW, steps: [{ text: "Asks.", signals: ["shout"] }] }],
      'The flow order moves "shout", which no arrow carries.',
    ],
    [
      "a box that is not drawn",
      [{ ...FLOW, steps: [{ text: "Works.", boxes: ["cellar"] }] }],
      'The flow order uses "cellar", which is no box.',
    ],
    [
      "a step that lights nothing up",
      [{ ...FLOW, steps: [{ text: "Waits." }] }],
      'The flow order has a step that lights nothing up: "Waits."',
    ],
    ["two flows with one id", [FLOW, FLOW], 'Two flows have the id "order".'],
    [
      "an id that is no address",
      [{ ...FLOW, id: "An order" }],
      'The id "An order" can hold only a-z, 0-9 and hyphens.',
    ],
    ["no steps", [{ ...FLOW, steps: [] }], "The flow order has no steps."],
    [
      "a case that leaves after a step the flow lacks",
      [{ ...FLOW, cases: [{ id: "late", when: "", after: 2, steps: LATE }] }],
      "The case order/late leaves after step 2, which the flow does not have.",
    ],
    [
      "a case that repeats a step before it",
      [
        {
          ...FLOW,
          cases: [{ id: "again", when: "", after: 1, steps: FLOW.steps }],
        },
      ],
      'The flow order/again says the same in two steps: "Asks."',
    ],
    ["no flows", [], "The system has no flows. Write the first one."],
  ])("reports %s", (_, flows, problem) => {
    expect(problemsOf(...flows)).toEqual([problem]);
  });
});

describe("checkFlows with a signal on several arrows", () => {
  it.each<[string, [string, string][], number]>([
    [
      "refuses arrows of two boxes that both read",
      ["site db", "worker db"].map(ends),
      1,
    ],
    [
      "refuses two boxes that put a job in one queue",
      ["site queue", "queue worker", "schedule queue"].map(ends),
      1,
    ],
    ["takes an answer that comes back", ["a b", "b a"].map(ends), 0],
    [
      "takes a letter that goes through a third box",
      ["b c", "a b", "c d"].map(ends),
      0,
    ],
    [
      "takes one that several boxes get",
      ["shop mail", "shop log"].map(ends),
      0,
    ],
  ])("%s", (_, arrows, count) => {
    const connections = arrows.map(([from, to]) => ({
      ...EXAMPLE_SYSTEM.connections[0],
      signal: "read",
      from,
      to,
    }));
    const problems = checkFlows({ ...EXAMPLE_SYSTEM, connections });
    expect(
      problems.filter((problem) => problem.startsWith('The signal "read"'))
    ).toHaveLength(count);
  });
});

describe("checkLengths", () => {
  function lengthsOf(flow: Partial<Flow>, tour?: TourStep[]): string[] {
    const flows = [{ title: "All", flows: [{ ...FLOW, ...flow }] }];
    return checkLengths({ flows, tour });
  }

  it("lets a map through that a reader can follow", () => {
    expect(checkLengths(EXAMPLE_SYSTEM)).toEqual([]);
    const text = "a".repeat(MOST.stepLetters);
    expect(lengthsOf({ steps: [{ text }] })).toEqual([]);
  });

  it("names what is too much to take in", () => {
    const step = { text: "Asks.", signals: ["ask"] };
    const flowCase = { id: "late", when: "", after: 0, steps: LATE };
    const steps = Array.from({ length: MOST.flowSteps + 1 }, () => step);
    const cases = Array.from({ length: MOST.flowCases + 1 }, () => flowCase);
    expect(lengthsOf({ steps, cases })).toEqual([
      expect.stringContaining("The flow order has 9 steps"),
      expect.stringContaining("The flow order has 9 cases"),
    ]);
    const long = { ...FLOW, cases: [{ ...flowCase, steps }] };
    expect(lengthsOf(long)).toEqual([
      expect.stringContaining("The flow order/late has 9 steps"),
    ]);
  });

  it("names a step, and a stop of the tour, that says too much", () => {
    const text = "a".repeat(MOST.tourLetters + 1);
    const tour = [{ title: "The shop", text, adds: ["shop"] }];
    expect(lengthsOf({ steps: [{ text }] }, tour)).toEqual([
      expect.stringContaining("A step of the flow order is 281 letters long"),
      expect.stringContaining(
        'The tour\'s step "The shop" is 281 letters long'
      ),
    ]);
    const stops = Array.from({ length: MOST.tourSteps + 1 }, () => ({
      title: "The shop",
      text: "It sells.",
    }));
    expect(lengthsOf({}, stops)).toEqual([
      expect.stringContaining("The tour has 11 steps"),
    ]);
  });
});

describe("checkSystem", () => {
  const { connections } = EXAMPLE_SYSTEM;

  it.each<[string, Partial<SystemMap>, string]>([
    [
      "an arrow to nothing",
      {
        connections: [
          ...connections,
          { signal: "fall", from: "shop", to: "cellar", path: "" },
        ],
      },
      'The arrow of "fall" ends at "cellar", which is no box.',
    ],
  ])("reports %s", (_, change, problem) => {
    expect(checkSystem({ ...EXAMPLE_SYSTEM, ...change })).toEqual([problem]);
  });
});

describe("checkWorkspaceBoxes", () => {
  it("reports a workspace that is not above what it imports", () => {
    function workspace({
      path,
      y,
      imports,
    }: {
      path: string;
      y: number;
      imports: string[];
    }): Workspace {
      return {
        path,
        title: path,
        summary: [],
        description: "",
        imports,
        libraries: [],
        box: { x: 0, y, width: 100, height: 50 },
      };
    }
    const part: WorkspacesPart = {
      kind: "workspaces",
      title: "",
      text: undefined,
      label: "",
      size: { width: 100, height: 200 },
      zones: [],
      captions: [],
      first: "app",
      workspaces: [
        workspace({ path: "app", y: 100, imports: ["core"] }),
        workspace({ path: "core", y: 0, imports: [] }),
      ],
    };
    expect(checkWorkspaceBoxes(part)).toEqual([
      "In the drawing of the workspaces, app must be above core, which it imports.",
    ]);
  });
});
