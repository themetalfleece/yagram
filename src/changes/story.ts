/**
 * What an agent tells of a branch: the workflows that go otherwise with it. The way each went is held
 * to the code as it was, and the way it goes to the code as it is.
 */
import { existsSync, readFileSync } from "node:fs";
import { z } from "zod";
import { diagramSchema, stepSchema } from "../ask/answer-schema.ts";
import { checkStep, ID, repeated } from "../check/flows.ts";
import { MOST } from "../check/lengths.ts";
import type { ItemsById } from "../code/describe-map.ts";
import { describeDiagram, matchedFiles } from "../code/diagrams.ts";
import { excerptReader } from "../code/excerpts.ts";
import { loadGrammars } from "../code/lists/grammars.ts";
import type {
  Change,
  PageMap,
  PageStory,
  PageStoryFlow,
  PageStoryPath,
  Story,
  StoryFlow,
  StoryPath,
} from "../config/page-map.types.ts";
import type { Repository } from "../sources/source.types.ts";

/** The most a reviewer takes in, beside what `MOST` says of steps. */
const MOST_FLOWS = 5;
const MOST_LETTERS = 300;
const MOST_PARTS = 15;
const MOST_MESSAGES = 12;

/** How the comment starts that holds a story in a pull request's description, where nobody sees it. */
const MARK = "yagram-story";

const text = z.string().min(1);
const pathSchema = z.strictObject({
  steps: z.array(stepSchema).optional(),
  diagram: diagramSchema.optional(),
}) satisfies z.ZodType<StoryPath>;

const storySchema = z.strictObject({
  summary: text.max(MOST_LETTERS),
  flows: z
    .array(
      z.strictObject({
        id: z.string().regex(ID, "can hold only a-z, 0-9 and hyphens"),
        title: text.max(MOST_LETTERS),
        text: text.max(MOST_LETTERS).optional(),
        before: pathSchema.optional(),
        after: pathSchema.optional(),
      })
    )
    .max(MOST_FLOWS),
}) satisfies z.ZodType<Story>;

/** A story, or why there is none. */
export type ToldStory = { story: Story } | { problem: string };

/** The story as a comment that no page shows. Nothing in it can end the comment before its end. */
export function storyComment(story: Story): string {
  const json = JSON.stringify(story)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    // Two hyphens may not stand in a comment. In JSON they are only within texts.
    .replaceAll("--", "-\\u002d");
  return `<!-- ${MARK}\n${json}\n-->`;
}

/** Reads a story from its JSON, or from the comment that holds it in a text. */
export function parseStory(given: string): ToldStory {
  const [, held] =
    new RegExp(`<!--\\s*${MARK}\\b([\\s\\S]*?)-->`).exec(given) ?? [];
  const json = held ?? given;
  if (held === undefined && !given.trim().startsWith("{")) {
    return {
      problem:
        "There is no story, so no workflows are shown. Have your agent write one, and put what `yagram story` prints in the pull request's description.",
    };
  }
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch (error) {
    return {
      problem: `The story is no JSON. ${error instanceof Error ? error.message : error}`,
    };
  }
  const parsed = storySchema.safeParse(value);
  return parsed.success
    ? { story: parsed.data }
    : {
        problem: `The story is not as expected:\n${z.prettifyError(parsed.error)}`,
      };
}

export function readStory(file: string): ToldStory {
  if (!existsSync(file)) {
    throw new Error(`There is no story at ${file}.`);
  }
  return parseStory(readFileSync(file, "utf8"));
}

/** A version of the code, and of the map when it had one. */
type StoryVersion = {
  map: PageMap | undefined;
  items: ItemsById | undefined;
  repository: Repository;
};

/** What is wrong with the size of a path, or with what it is made of. */
function checkPath({
  place,
  path: { steps, diagram },
}: {
  place: string;
  path: StoryPath;
}): string[] {
  const texts = (steps ?? []).map((step) => step.text);
  const hasCode =
    steps?.some(({ code }) => code !== undefined) === true ||
    (diagram?.kind === "graph" &&
      [...Object.values(diagram.nodes), ...diagram.arrows].some(
        ({ code }) => code !== undefined
      )) ||
    (diagram?.kind === "sequence" &&
      diagram.messages.some(({ code }) => code !== undefined));
  const parts =
    diagram?.kind === "graph" ? Object.keys(diagram.nodes).length : 0;
  const messages = diagram?.kind === "sequence" ? diagram.messages.length : 0;
  if (texts.length === 0 && diagram === undefined) {
    return [`${place} is empty. Give it \`steps\`, a \`diagram\` or both.`];
  }
  return [
    ...(hasCode
      ? []
      : [
          `${place} names no code, so nothing bears it out. Give a step the \`code\` it was read from.`,
        ]),
    ...(texts.length > MOST.flowSteps
      ? [
          `${place} has ${texts.length} steps, and a reader follows ${MOST.flowSteps}. Join the ones a reader sees as one.`,
        ]
      : []),
    ...texts
      .filter((said) => said.length > MOST.stepLetters)
      .map(
        (said) =>
          `${place} has a step of ${said.length} letters, and ${MOST.stepLetters} is the most: "${said}"`
      ),
    ...(parts > MOST_PARTS
      ? [`${place} draws ${parts} parts, and ${MOST_PARTS} is the most.`]
      : []),
    ...(messages > MOST_MESSAGES
      ? [`${place} has ${messages} messages, and ${MOST_MESSAGES} is the most.`]
      : []),
  ];
}

/** One way through a workflow, with its code from the version it is of. */
function describePath({
  place,
  path,
  version: { map, items = new Map(), repository },
}: {
  place: string;
  path: StoryPath;
  version: StoryVersion;
}): { path: PageStoryPath; problems: string[] } {
  const problems = checkPath({ place, path });
  const { steps = [], diagram } = path;
  if (problems.length > 0) {
    // One that is far too large takes long to arrange, and is not shown.
    return { path: { steps: [], diagram: undefined }, problems };
  }
  if (diagram !== undefined) {
    const drawn = describeDiagram({
      diagram,
      steps,
      place,
      repository,
      items,
    });
    return {
      path: { steps: [], diagram: drawn.diagram },
      problems: drawn.problems,
    };
  }
  const system = map?.system;
  if (system === undefined) {
    return {
      path: { steps: [], diagram: undefined },
      problems: [
        `${place} has steps, and the map of that version has no system to draw them on. Give it a \`diagram\`.`,
      ],
    };
  }
  const signals = new Set(system.connections.map(({ signal }) => signal));
  const boxes = new Set(Object.keys(system.nodes));
  const excerptOf = excerptReader({ place, repository, problems });
  problems.push(
    ...repeated(steps.map((step) => step.text)).map(
      (said) => `${place} says the same in two steps: "${said}"`
    ),
    ...steps.flatMap((step) => checkStep({ place, step, signals, boxes }))
  );
  return {
    path: {
      steps: steps.map((step) => ({ ...step, code: excerptOf(step.code) })),
      diagram: undefined,
    },
    problems,
  };
}

function changeOf({ before, after }: StoryFlow): Change {
  if (before === undefined) {
    return "added";
  }
  return after === undefined ? "removed" : "changed";
}

/** What a path says, without where its code is. */
function wordsOf({ steps, diagram }: StoryPath): string {
  return JSON.stringify([steps, diagram], (key, value: unknown) =>
    key === "code" ? undefined : value
  );
}

/** The workflows a story tells, but for those that the code does not bear out, which it names. */
export async function describeStory({
  told,
  before,
  after,
}: {
  told: ToldStory;
  before: StoryVersion;
  after: StoryVersion;
}): Promise<PageStory> {
  if ("problem" in told) {
    return {
      summary: undefined,
      flows: [],
      problems: [told.problem],
      earlier: undefined,
    };
  }
  const { summary, flows } = told.story;
  await loadGrammars(
    matchedFiles(
      flows.flatMap((flow) =>
        [flow.before, flow.after].flatMap((path) => path?.diagram ?? [])
      )
    )
  );
  const problems: string[] = repeated(flows.map(({ id }) => id)).map(
    (id) => `Two workflows have the id "${id}".`
  );

  function describeFlow(flow: StoryFlow): PageStoryFlow[] {
    const place = `The workflow ${flow.id}`;
    const was =
      flow.before &&
      describePath({
        place: `${place}, before,`,
        path: flow.before,
        version: before,
      });
    const is =
      flow.after &&
      describePath({
        place: `${place}, after,`,
        path: flow.after,
        version: after,
      });
    const wrong = [...(was?.problems ?? []), ...(is?.problems ?? [])];
    if (was === undefined && is === undefined) {
      wrong.push(`${place} has neither a \`before\` nor an \`after\`.`);
    }
    if (
      flow.before !== undefined &&
      flow.after !== undefined &&
      wordsOf(flow.before) === wordsOf(flow.after)
    ) {
      wrong.push(`${place} says the same before and after.`);
    }
    problems.push(...wrong);
    return wrong.length > 0
      ? []
      : [
          {
            id: flow.id,
            title: flow.title,
            text: flow.text,
            change: changeOf(flow),
            before: was?.path,
            after: is?.path,
          },
        ];
  }

  // Of two with one id, the first has the address.
  const described = flows
    .filter(
      ({ id }, index) => flows.findIndex((each) => each.id === id) === index
    )
    .flatMap(describeFlow);
  const system = before.map?.system;
  const isDrawnOn = described.some(
    (flow) => (flow.before?.steps.length ?? 0) > 0
  );
  return {
    summary,
    flows: described,
    problems,
    earlier:
      system === undefined || !isDrawnOn
        ? undefined
        : {
            label: system.label,
            size: system.size,
            nodes: system.nodes,
            connections: system.connections,
            zones: system.zones,
            arranged: system.arranged,
          },
  };
}
