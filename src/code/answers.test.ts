import { describe, expect, it } from "vitest";
import type { AnswerDraft } from "../config/page-map.types.ts";
import {
  EXAMPLE_ANSWER,
  EXAMPLE_CONFIG,
  EXAMPLE_STATES,
  exampleRepository,
  ROUTE_FILE,
} from "../testing/example.ts";
import { describeAnswer } from "./answers.ts";
import { describeMap } from "./describe-map.ts";
import { findLines } from "./excerpts.ts";

function answerWith(
  change: Partial<AnswerDraft> = {},
  files: Record<string, string | undefined> = {},
  config = EXAMPLE_CONFIG
) {
  const repository = exampleRepository(files);
  const { map, items } = describeMap({ config, repository });
  return describeAnswer({
    draft: { ...EXAMPLE_ANSWER, ...change },
    system: config.system,
    map,
    repository,
    items,
  });
}

describe("an answer", () => {
  it("shows the code a step names, also after it moved", () => {
    const answer = answerWith(
      {},
      { [ROUTE_FILE]: "// One\n// Two\nexport default function Page() {}" }
    );
    expect(answer.problems).toEqual([]);
    expect(answer.panels[0]?.steps[0]?.code).toMatchObject({
      file: ROUTE_FILE,
      firstLine: 3,
      text: "export default function Page() {}",
    });
    expect(answer.panels[2]?.code[0]?.text).toContain("Price");
    expect(answer.flows).toEqual([
      { id: "order/sold-out", title: "Someone orders: It is sold out" },
    ]);
  });

  it("says which flow it can't link to", () => {
    const { flows, notes } = answerWith({
      flows: ["#flow/order/sold-out", "returns"],
    });
    expect(flows).toHaveLength(1);
    expect(notes).toEqual([
      'A link to the flow "returns", which the map does not have.',
    ]);
  });

  it.each<[string, Record<string, string | undefined>]>([
    ["is gone", { [ROUTE_FILE]: undefined }],
    ["has the line no more", { [ROUTE_FILE]: "" }],
    ["has the line twice", { [ROUTE_FILE]: "function Page\nfunction Page" }],
  ])("leaves out code of a file that %s, and says so", (_, files) => {
    const { panels, problems, notes, draft } = answerWith({}, files);
    expect(problems).toEqual([]);
    expect(notes).toEqual([
      `Lines of \`${ROUTE_FILE}\` are not shown, since what the agent quoted is not on exactly one line of such a file here.`,
    ]);
    expect(panels[0]?.steps[0]).toMatchObject({ code: undefined });
    expect(draft.panels[0]?.steps?.[0]?.code).toBeUndefined();
  });

  it("says so when git lists something that is no file to read", () => {
    const repository = {
      ...exampleRepository({}),
      read: () => {
        throw new Error("EISDIR");
      },
    };
    expect(
      findLines({ code: { file: ROUTE_FILE, from: "Page" }, repository })
    ).toBe(`shows ${ROUTE_FILE}, which cannot be read as a file.`);
  });

  it("reports code that is all a point has", () => {
    const { problems, notes } = answerWith({
      panels: [{ title: "One", code: [{ file: ROUTE_FILE, from: "lost" }] }],
    });
    expect(problems).toEqual([
      `The point "One" shows a line of ${ROUTE_FILE} that is gone: "lost"`,
    ]);
    expect(notes).toEqual([]);
  });

  it("finds code by the first line of what is quoted, and shows no more than has room", () => {
    const line = "export default function Page() {}";
    const { panels, problems } = answerWith(
      {
        panels: [
          {
            title: "One",
            code: [
              { file: `./${ROUTE_FILE}`, from: `  ${line}\n  // Two` },
              { file: ROUTE_FILE, from: line, lines: 400 },
            ],
          },
        ],
      },
      { [ROUTE_FILE]: [line, ...Array(60).fill("// Two")].join("\n") }
    );
    expect(problems).toEqual([]);
    expect(panels[0]?.code.map(({ lines }) => lines.length)).toEqual([2, 40]);
  });

  it.each<[string, Partial<AnswerDraft>]>([
    ["the map does not have", { at: "none" }],
    ["has no room on a flow", { at: "#flow/order" }],
    ["has no room on the tour", { at: "#tour" }],
    [
      "would hide its table on a flow",
      {
        at: "#flow/order",
        panels: [
          {
            title: "One",
            steps: [{ text: "A.", boxes: ["shop"] }],
            table: { columns: ["A"], rows: [["b"]] },
          },
        ],
      },
    ],
  ])("gets a page of its own when its place %s", (_, change) => {
    const { at, problems, notes } = answerWith(change);
    expect({ at, problems, notes }).toEqual({
      at: undefined,
      problems: [],
      notes: [],
    });
  });

  it("drops a flow that is gone, and tells points of one title apart", () => {
    const { flows, panels, problems } = answerWith({
      flows: ["lost", "#flow/order", "order"],
      panels: [
        { title: "One", text: "A." },
        { title: "One", text: "B." },
      ],
    });
    expect(problems).toEqual([]);
    expect(flows.map(({ id }) => id)).toEqual(["order"]);
    expect(panels.map(({ title }) => title)).toEqual(["One", "One (2)"]);
  });

  it("does without a list that cannot be read, and says so", () => {
    const { problems, notes } = answerWith({
      panels: [
        {
          title: "One",
          diagram: {
            ...EXAMPLE_STATES,
            matches: { file: "lost.ts", list: "STATES" },
          },
        },
      ],
    });
    expect(problems).toEqual([]);
    expect(notes).toEqual([expect.stringContaining("are not compared")]);
  });

  it.each<[string, Partial<AnswerDraft>, string]>([
    [
      "an arrow that is gone",
      {
        panels: [{ title: "One", steps: [{ text: "A.", signals: ["lost"] }] }],
      },
      'The point "One" moves "lost", which no arrow carries.',
    ],
    ["an empty panel", { panels: [{ title: "One" }] }, "is empty"],
    [
      "a table with a short row",
      {
        panels: [
          { title: "One", table: { columns: ["A", "B"], rows: [["c"]] } },
        ],
      },
      "rows and columns differ in number",
    ],
  ])("reports %s", (_, change, problem) => {
    expect(answerWith(change).problems.join("\n")).toContain(problem);
  });

  it("fits on a flow with the steps of one panel, and on any page with more", () => {
    const [steps] = EXAMPLE_ANSWER.panels;
    const places: Partial<AnswerDraft>[] = [
      { at: "#flow/order", panels: steps === undefined ? [] : [steps] },
      { at: "#flow/order/sold-out", panels: [] },
      { at: "#tour", panels: [] },
      { at: "#diagram/states" },
      { at: "#part/limits" },
    ];
    expect(places.map((place) => answerWith(place).at)).toEqual(
      places.map(({ at }) => at)
    );
  });

  it("needs a drawing for steps", () => {
    const { problems } = answerWith(
      { flows: [] },
      {},
      { ...EXAMPLE_CONFIG, system: undefined }
    );
    expect(problems.join("\n")).toContain(
      "has steps, and the map has no system to draw them on. Give the panel a `diagram`."
    );
  });

  it("draws a diagram of its own, and holds its steps to that", () => {
    const steps = [
      { text: "It is paid.", signals: ["money"] },
      { text: "It is lost.", signals: ["ask"] },
    ];
    const { panels, problems } = answerWith({
      panels: [{ title: "One", diagram: EXAMPLE_STATES, steps }],
    });
    expect(panels[0]).toMatchObject({ steps: [], diagram: { kind: "graph" } });
    expect(problems).toEqual([
      'The point "One" moves "ask", which no arrow carries.',
    ]);
  });
});
