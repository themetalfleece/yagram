import { describe, expect, it } from "vitest";
import { describeMap } from "../code/describe-map.ts";
import type { Story, StoryFlow } from "../config/page-map.types.ts";
import {
  EXAMPLE_CONFIG,
  EXAMPLE_SYSTEM,
  exampleRepository,
  ROUTE_FILE,
} from "../testing/example.ts";
import { compareMaps } from "./compare-maps.ts";
import { describeStory, parseStory, storyComment } from "./story.ts";
import { changesInBrief, changesToMarkdown } from "./to-markdown.ts";

const NOW = "export default function Page() { return 1; }";
const SIGNAL = EXAMPLE_SYSTEM.connections[0]?.signal ?? "";

function versionOf(text?: string) {
  const repository = exampleRepository(
    text === undefined ? {} : { [ROUTE_FILE]: text }
  );
  return { ...describeMap({ config: EXAMPLE_CONFIG, repository }), repository };
}
const before = versionOf();
const after = versionOf(NOW);

const FLOW: StoryFlow = {
  id: "page",
  title: "Somebody opens an order",
  before: {
    steps: [
      {
        text: "The page is empty.",
        signals: [SIGNAL],
        code: { file: ROUTE_FILE, from: "Page() {}" },
      },
    ],
  },
  after: {
    steps: [
      {
        text: "The page says one.",
        signals: [SIGNAL],
        code: { file: ROUTE_FILE, from: "return 1" },
      },
    ],
  },
};

function tell(...flows: StoryFlow[]) {
  return describeStory({
    told: { story: { summary: "Pages say one.", flows } },
    before,
    after,
  });
}

describe("parseStory", () => {
  const story: Story = {
    summary: "Ends --> here <!-- or -- there --->",
    flows: [FLOW],
  };

  it("reads its JSON, and what it prints from within a description", () => {
    expect(parseStory(JSON.stringify(story))).toEqual({ story });
    const comment = storyComment(story);
    expect(comment.slice(4, -3)).not.toMatch(/--|<|>/);
    const description = `Hello\r\n\r\n<!-- a template -->\r\n${comment.replaceAll("\n", "\r\n")}\r\nBye`;
    expect(parseStory(description)).toEqual({ story });
  });

  it("says what is wrong, and does not throw for what somebody typed", () => {
    for (const [given, problem] of [
      ["", "No workflows are told"],
      ["Only words", "No workflows are told"],
      ["<!-- yagram-story\n{ -->", "is no JSON"],
      ['{ "summary": "a", "flows": [], "run": "rm" }', "not as expected"],
      ['{ "summary": "a", "flows": [{ "id": "A b", "title": "a" }] }', "a-z"],
    ] as const) {
      expect(parseStory(given)).toEqual({
        problem: expect.stringContaining(problem),
      });
    }
  });
});

describe("describeStory", () => {
  it("shows each side with the code of its own version", async () => {
    const { flows, problems, earlier } = await tell(FLOW);
    expect(problems).toEqual([]);
    expect(flows[0]?.change).toBe("changed");
    expect(flows[0]?.before?.steps[0]?.code?.text).toContain("Page() {}");
    expect(flows[0]?.after?.steps[0]?.code?.text).toContain("return 1");
    expect(earlier?.nodes).toEqual(before.map.system?.nodes);
  });

  it("leaves out a workflow whose code is of the other version, and keeps the rest", async () => {
    const { flows, problems } = await tell(
      { ...FLOW, id: "swapped", before: FLOW.after, after: FLOW.before },
      { ...FLOW, id: "new", before: undefined }
    );
    expect(flows.map(({ id, change }) => [id, change])).toEqual([
      ["new", "added"],
    ]);
    expect(problems).toHaveLength(2);
    expect(problems[0]).toContain("The workflow swapped, before,");
    expect(problems[1]).toContain("The workflow swapped, after,");
  });

  it("refuses what nothing bears out, what is empty, the same twice or too long", async () => {
    const step = FLOW.after?.steps?.[0] ?? { text: "" };
    const refused: [Partial<StoryFlow>, string][] = [
      [{ after: { steps: [{ text: "Trust me." }] } }, "names no code"],
      [{}, "neither"],
      [{ after: {} }, "is empty"],
      [{ after: { steps: [{ ...step, signals: ["made-up"] }] } }, "made-up"],
      [
        {
          before: { steps: [{ ...step, code: FLOW.before?.steps?.[0]?.code }] },
          after: { steps: [step] },
        },
        "the same before and after",
      ],
      [
        {
          after: {
            steps: Array.from({ length: 9 }, (_, index) => ({
              ...step,
              text: `Step ${index}`,
            })),
          },
        },
        "9 steps",
      ],
      [{ after: { steps: [{ ...step, text: "a".repeat(201) }] } }, "201"],
    ];
    for (const [flow, problem] of refused) {
      const { flows, problems } = await tell({
        id: "one",
        title: "One",
        ...flow,
      });
      expect(flows).toEqual([]);
      expect(problems.join("\n")).toContain(problem);
    }
  });

  it("gives an id to one workflow alone", async () => {
    const { flows, problems } = await tell(FLOW, FLOW);
    expect(flows).toHaveLength(1);
    expect(problems).toEqual(['Two workflows have the id "page".']);
  });

  it("asks for a diagram where that version had no map", async () => {
    const { problems } = await describeStory({
      told: { story: { summary: "a", flows: [FLOW] } },
      before: { ...before, map: undefined, items: undefined },
      after,
    });
    expect(problems[0]).toContain("Give it a `diagram`");
  });

  it("draws a workflow of its own", async () => {
    const { flows, problems } = await tell({
      id: "own",
      title: "Own",
      after: {
        diagram: {
          kind: "graph",
          label: "One, then two",
          nodes: {
            one: {
              title: "One",
              code: { file: ROUTE_FILE, from: "return 1" },
            },
            two: { title: "Two" },
          },
          arrows: [{ from: "one", to: "two" }],
        },
      },
    });
    expect(problems).toEqual([]);
    expect(flows[0]?.after?.diagram?.kind).toBe("graph");
  });
});

describe("the text of a story", () => {
  it("links each workflow, and names nobody and nothing by what the story says", async () => {
    const story = await tell(
      { ...FLOW, title: "Hi @somebody, see [this](https://example.com)" },
      { id: "wrong", title: "Wrong" }
    );
    const changes = {
      ...compareMaps({
        base: { name: "main", revision: "0123456789" },
        before,
        after,
      }),
      story,
    };
    const page = "https://example.com/page";
    const brief = changesInBrief({ changes, problems: [], page });
    expect(brief.startsWith("<!-- yagram-changes -->\n")).toBe(true);
    expect(brief).toContain(`[Open the interactive map](${page})`);
    // GitHub takes `target` away from a link, so the reader is told how.
    expect(brief).toContain("for a new tab");
    expect(brief).toContain(`](${page}#changes/page)`);
    expect(brief).not.toContain("@somebody");
    expect(brief).not.toContain("[this](");
    expect(brief).toContain("The workflow wrong has neither");

    const without = changesInBrief({
      changes,
      problems: ["The job a is new."],
      page: undefined,
    });
    expect(without).toContain("There is no page");
    expect(without).toContain("The job a is new.");

    const full = changesToMarkdown({ changes, problems: [] });
    expect(full).toContain("### Workflows");
    expect(full).toContain("The page says one.");
  });

  it("says that none is told without calling it left out, and has no empty list for none", async () => {
    const compared = compareMaps({
      base: { name: "main", revision: "0123456789" },
      before,
      after,
    });
    const page = undefined;
    const missing = await describeStory({
      told: parseStory("Only words"),
      before,
      after,
    });
    const without = { ...compared, story: missing };
    for (const text of [
      changesInBrief({ changes: without, problems: [], page }),
      changesToMarkdown({ changes: without, problems: [] }),
    ]) {
      expect(text).toContain("No workflows are told");
      expect(text).not.toMatch(/left out/i);
    }

    const none = { ...compared, story: await tell() };
    expect(changesInBrief({ changes: none, problems: [], page })).toContain(
      "Pages say one."
    );
    const text = changesToMarkdown({ changes: none, problems: [] });
    expect(text).toContain("Pages say one.");
    expect(text).not.toContain("### Workflows");
    expect(text).not.toContain("\n\n\n");
  });
});
