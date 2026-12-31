import { workflowAddress } from "../config/addresses.ts";
import type {
  Change,
  ChangedItem,
  ChangedLine,
  ClaimToReread,
  MapChanges,
  PageStep,
  PageStory,
  PageStoryFlow,
  PageStoryPath,
  StructureChanges,
} from "../config/page-map.types.ts";
import { CARRIES } from "./list-changes.ts";
import { stepChanges } from "./step-changes.ts";

const WORDS: Record<Change, string> = {
  added: "New",
  changed: "Changed",
  removed: "Removed",
};

/** A piece of code, or an address, which GitHub links as it stands, with a backslash too. */
const AS_IT_IS = /(`[^`]+`|\bhttps?:\/\/[^\s<>"`[\]|\\*~]+)/;

/**
 * Text that a Markdown page shows as it is, on one line, but for its code marks. A space of no
 * width after `@` and `#` keeps a package or a number from naming a person or an issue.
 */
export function escaped(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .split(AS_IT_IS)
    .map((part, index) =>
      index % 2 === 1
        ? part
        : part
            .replaceAll("&", "&amp;")
            .replace(/[\\<*_~[\]|`]/g, "\\$&")
            .replace(/[@#](?=\w)/g, "$&\u200b")
    )
    .join("");
}

function lineText({ label, before, after }: ChangedLine): string {
  const sides = [
    ...(before === undefined ? [] : [`~~${escaped(before)}~~`]),
    ...(after === undefined ? [] : [escaped(after)]),
  ];
  return `  - ${escaped(label)}: ${sides.join(" → ")}`;
}

function itemText({ title, change, lines }: ChangedItem): string {
  // What is gone needs no telling in full, but for which of several arrows it was.
  const shown =
    change === "removed"
      ? lines.filter(({ label }) => label === CARRIES)
      : lines;
  return [
    `- **${WORDS[change]}**: ${escaped(title)}`,
    ...shown.map(lineText),
  ].join("\n");
}

/** How many of these came, changed and went, in a few words. */
function countOf(items: { change: Change }[]): string {
  const counts = (["added", "changed", "removed"] as const).flatMap(
    (change) => {
      const count = items.filter((item) => item.change === change).length;
      return count === 0 ? [] : [`${count} ${WORDS[change].toLowerCase()}`];
    }
  );
  return counts.length === 0 ? "nothing changed" : counts.join(", ");
}

/**
 * What a map that is not finished may leave out: a new thing that nobody has described is not in
 * it, so the list alone would tell of a thing that was renamed as one that is gone.
 */
function unfinished(problems: string[]): string[] {
  return problems.length === 0
    ? []
    : [
        "### The map is not finished",
        "What is new in the code may be missing here, and what was renamed may look removed. This is left to do:",
        problems.map((problem) => `- ${escaped(problem)}`).join("\n"),
      ];
}

function codeNames(names: string[]): string {
  return names.map((name) => `\`${name.replace(/[`\s]+/g, " ")}\``).join(", ");
}

/** A sentence to read again, and the files of its code. */
function claimMarkdown({ place, text, because }: ClaimToReread): string {
  const said = text === "" ? "" : `: "${escaped(text)}"`;
  return `${escaped(place)}${said} (${codeNames(because)})`;
}

/** How much of the map changed, in a few words. */
function countChanges({ sections }: MapChanges): string {
  return countOf(sections.flatMap((section) => section.items));
}

/** What a path tells in order, each as a step. */
function stepsOf(path: PageStoryPath | undefined): PageStep[] {
  if (path?.diagram?.kind === "sequence") {
    const { actors, messages } = path.diagram.sequence;
    const titles = new Map(actors.map(({ id, title }) => [id, title]));
    return messages.map(({ from, to, text }) => ({
      text: `${titles.get(from)} → ${titles.get(to)}: ${text}`,
    }));
  }
  return (path?.diagram?.steps ?? path?.steps ?? []).map(({ text }) => ({
    text,
  }));
}

function storyFlowText({
  title,
  text,
  change,
  before,
  after,
}: PageStoryFlow): string {
  const lines = stepChanges({
    before: stepsOf(before),
    after: stepsOf(after),
  });
  return [
    `- **${WORDS[change]}**: ${escaped(title)}`,
    ...(text === undefined ? [] : [`  - ${escaped(text)}`]),
    ...lines.map(lineText),
  ].join("\n");
}

/** Why workflows are missing. Without a summary there was no story to read, so none was left out. */
function untoldBlocks({ summary, problems }: PageStory): string[] {
  if (summary === undefined || problems.length === 0) {
    return problems.map(escaped);
  }
  return [
    "Left out, since the code does not bear it out:",
    problems.map((problem) => `- ${escaped(problem)}`).join("\n"),
  ];
}

/** The workflows that an agent tells of, and those that are left out. */
function storyBlocks(story: PageStory): string[] {
  const { summary, flows, problems } = story;
  return [
    ...(flows.length + problems.length === 0 ? [] : ["### Workflows"]),
    ...(summary === undefined ? [] : [escaped(summary)]),
    ...(flows.length === 0 ? [] : [flows.map(storyFlowText).join("\n")]),
    ...untoldBlocks(story),
  ];
}

/** What came, changed or went in the structure of the code: its files or folders, and its imports. */
function structureItems({
  drawing: { system, nodes, arrows },
}: StructureChanges): { change: Change; text: string }[] {
  return [
    ...Object.entries(nodes).map(([id, change]) => {
      const lines = system.nodes[id]?.details ?? [];
      // Of a single file, its change and its name are all there is to say.
      const more = id.endsWith("/") || lines[0]?.startsWith("Moved") === true;
      return {
        change,
        text: [
          `- **${WORDS[change]}**: \`${id}\``,
          ...(more ? lines.map((line) => `  - ${escaped(line)}`) : []),
        ].join("\n"),
      };
    }),
    ...system.connections.flatMap(({ from, to, path }) => {
      const change = arrows[path];
      return change === undefined
        ? []
        : [
            {
              change,
              text: `- **${WORDS[change]} import**: \`${from}\` → \`${to}\``,
            },
          ];
    }),
  ];
}

function structureBlocks(structure: StructureChanges): string[] {
  return [
    "### Code structure",
    structureItems(structure)
      .map(({ text }) => text)
      .join("\n"),
    ...structure.notes.map(escaped),
  ];
}

/** Where the page shows a workflow of the story. */
function workflowLink({
  flow: { id, title },
  page,
}: {
  flow: PageStoryFlow;
  page: string | undefined;
}): string {
  return page === undefined
    ? escaped(title)
    : `[${escaped(title)}](${page}${workflowAddress(id)})`;
}

/** What tells yagram's comment on a pull request from the others, for the next push to write it anew. */
const COMMENT_MARK = "<!-- yagram-changes -->";

/** The changes in a few lines, for a comment on a pull request that leads to the page. */
export function changesInBrief({
  changes: { isFirst, sections, claims, reread, structure, story },
  problems,
  page,
}: {
  changes: MapChanges;
  /** What the check says of the map now. */
  problems: string[];
  /** The address of the page, when it was built. */
  page: string | undefined;
}): string {
  const said = [
    ...(isFirst ? ["- **System map**: new"] : []),
    ...sections.map(
      ({ title, items }) => `- **${escaped(title)}**: ${countOf(items)}`
    ),
    ...(structure === undefined
      ? []
      : [`- **Code structure**: ${countOf(structureItems(structure))}`]),
    ...(claims.length + reread.length === 0
      ? []
      : [`- **To read again**: ${claims.length + reread.length}`]),
  ];
  const blocks = [
    COMMENT_MARK,
    "### What this changes",
    ...(story?.summary === undefined ? [] : [escaped(story.summary)]),
    page === undefined
      ? "There is no page to open."
      : `**[Open the interactive map](${page})** (Ctrl-click, or Cmd-click on a Mac, for a new tab). Sign in to GitHub first, or it says that there is no such page.`,
    ...unfinished(problems),
    (story?.flows ?? [])
      .map(
        (flow) => `- **${WORDS[flow.change]}**: ${workflowLink({ flow, page })}`
      )
      .join("\n"),
    said.length === 0
      ? "The map and the structure of the code stay as they are."
      : said.join("\n"),
    ...(story === undefined ? [] : untoldBlocks(story)),
  ];
  return `${blocks.filter((block) => block !== "").join("\n\n")}\n`;
}

/** The changes as Markdown, for a pull request or a terminal. */
export function changesToMarkdown({
  changes,
  problems,
}: {
  changes: MapChanges;
  /** What the check says of the map now. */
  problems: string[];
}): string {
  const { base, isFirst, sections, claims, reread, structure, story } = changes;
  const told = [
    ...(story === undefined ? [] : storyBlocks(story)),
    ...(structure === undefined ? [] : structureBlocks(structure)),
  ];
  const compared = `Compared with ${escaped(base.name)} (${base.revision.slice(0, 7)}).`;
  if (isFirst) {
    return `${[
      "## System map: new",
      `${compared} It has no map in this folder, so all of this one is new.`,
      ...unfinished(problems),
      ...told.filter((block) => block !== ""),
    ].join("\n\n")}\n`;
  }
  const blocks = [
    `## System map: ${countChanges(changes)}`,
    compared,
    ...unfinished(problems),
    ...told,
    ...sections.flatMap(({ title, items }) => [
      `### ${escaped(title)}`,
      items.map(itemText).join("\n"),
    ]),
    ...(claims.length + reread.length === 0
      ? []
      : [
          "### Read these again",
          "Their code changed and their words did not. They may still be right.",
          ...(claims.length === 0
            ? []
            : [claims.map((claim) => `- ${claimMarkdown(claim)}`).join("\n")]),
        ]),
    ...(reread.length === 0
      ? []
      : [
          claims.length === 0 ? "" : "And these, by what they tell of:",
          reread
            .map(
              ({ title, because }) =>
                `- ${escaped(title)} (${codeNames(because)})`
            )
            .join("\n"),
        ]),
  ];
  return `${blocks.filter((block) => block !== "").join("\n\n")}\n`;
}
