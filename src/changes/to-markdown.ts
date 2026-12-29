import type {
  Change,
  ChangedItem,
  ChangedLine,
  ClaimToReread,
  MapChanges,
} from "../config/page-map.types.ts";
import { CARRIES } from "./list-changes.ts";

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

/** How much changed, in a few words. */
function countChanges({ sections }: MapChanges): string {
  const items = sections.flatMap((section) => section.items);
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

/** The changes as Markdown, for a pull request or a terminal. */
export function changesToMarkdown({
  changes,
  problems,
}: {
  changes: MapChanges;
  /** What the check says of the map now. */
  problems: string[];
}): string {
  const { base, isFirst, sections, claims, reread } = changes;
  const compared = `Compared with ${escaped(base.name)} (${base.revision.slice(0, 7)}).`;
  if (isFirst) {
    return `${[
      "## System map: new",
      `${compared} It has no map in this folder, so all of this one is new.`,
      ...unfinished(problems),
    ].join("\n\n")}\n`;
  }
  const blocks = [
    `## System map: ${countChanges(changes)}`,
    compared,
    ...unfinished(problems),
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
