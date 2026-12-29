import type { CodeReference } from "../config/map.types.ts";
import type { Excerpt } from "../config/page-map.types.ts";
import { folderPath } from "../sources/folder-path.ts";
import type { Repository } from "../sources/source.types.ts";
import { highlight } from "./highlight.ts";
import { whyMissing } from "./repository.ts";

/** Enough to see what something stands on. The file itself has the rest. */
export const MOST_LINES = 40;

/** The colors of the files an open repository was asked for: many excerpts can be of one file. */
const highlighted = new WeakMap<
  Repository,
  Map<string, ReturnType<typeof highlight>>
>();

function linesOf({
  file,
  whole,
  repository,
}: {
  file: string;
  whole: string;
  repository: Repository;
}): ReturnType<typeof highlight> {
  const files = highlighted.get(repository) ?? new Map();
  highlighted.set(repository, files);
  const lines = files.get(file) ?? highlight({ file, text: whole });
  files.set(file, lines);
  return lines;
}

/** A line with a single space where it has several, but for those it starts with. */
function narrowed(line: string): string {
  return line.replace(/(?<=\S)\s+/g, " ");
}

function startsOf({
  lines,
  from,
}: {
  lines: string[];
  from: string;
}): number[] {
  return lines.flatMap((line, index) =>
    from !== "" && line.includes(from) ? [index] : []
  );
}

/** The file a reference names and the index of its first line there, or what is wrong with it. */
export function findLines({
  code: { file, from, lines = 1 },
  repository,
}: {
  code: CodeReference;
  repository: Repository;
}): { whole: string; start: number } | string {
  const { files, read } = repository;
  if (!files.includes(folderPath(file))) {
    return `shows ${file}, ${whyMissing({ file: folderPath(file), repository })}`;
  }
  if (!Number.isInteger(lines) || lines < 1 || lines > MOST_LINES) {
    return `shows ${lines} lines of ${file}. Show 1 to ${MOST_LINES}.`;
  }
  let whole: string;
  try {
    whole = read(file);
  } catch {
    // Git also lists links to folders, and other repositories inside this one.
    return `shows ${file}, which cannot be read as a file.`;
  }
  if (from.trim().includes("\n")) {
    return `shows a line of ${file} by a text of several lines. Give a part of the first of them.`;
  }
  const all = whole.split("\n");
  const exact = startsOf({ lines: all, from: from.trimEnd() });
  // A formatter lines up the values of a group again when one of them changes.
  const starts =
    exact.length > 0
      ? exact
      : startsOf({ lines: all.map(narrowed), from: narrowed(from.trimEnd()) });
  const [start, second] = starts;
  if (start === undefined) {
    return `shows a line of ${file} that is gone: "${from}"`;
  }
  if (second !== undefined) {
    return `shows a line that ${file} has ${starts.length} times. Give more of it, or start from the line above that opens what it is in: "${from}"`;
  }
  return { whole, start };
}

/** The lines a reference names, or what is wrong with it. */
function readExcerpt({
  code,
  repository,
}: {
  code: CodeReference;
  repository: Repository;
}): Excerpt | string {
  const found = findLines({ code, repository });
  if (typeof found === "string") {
    return found;
  }
  const { whole, start } = found;
  const { file, lines = 1 } = code;
  return {
    file,
    firstLine: start + 1,
    text: whole
      .split("\n")
      .slice(start, start + lines)
      .join("\n"),
    lines: linesOf({ file, whole, repository }).slice(start, start + lines),
  };
}

/** Reads the excerpts of one place of the map, and adds what is wrong with them to `problems`. */
export function excerptReader({
  place,
  repository,
  problems,
}: {
  /** Starts each problem: `The answer why`. */
  place: string;
  repository: Repository;
  problems: string[];
}): (code: CodeReference | undefined) => Excerpt | undefined {
  return (code) => {
    if (code === undefined) {
      return undefined;
    }
    const excerpt = readExcerpt({ code, repository });
    if (typeof excerpt === "string") {
      problems.push(`${place} ${excerpt}`);
      return undefined;
    }
    return excerpt;
  };
}
