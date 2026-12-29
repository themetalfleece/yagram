/**
 * Finds the tests that Rust keeps among its code: `#[cfg(test)] mod tests { ... }` at the end of most
 * files, and files that are only for tests, such as `#[cfg(test)] mod testutil;`.
 */
import { posix } from "node:path";
import { partAt } from "../code/definitions.ts";
import type { IsInTests } from "./scip-index.ts";
import type { Repository } from "./source.types.ts";

/** Only for tests: not `any(test, feature = "x")`, nor `not(test)`. */
const FOR_TESTS =
  /^\s*#(!?)\[(?:cfg\((?:test|all\((?:[^()\]]*,\s*)?test\b[^\]]*)\)|(?:\w+::)*test(?:\([^\]]*\))?)\]/;
/** A module in a file of its own, after what is said of it, and not one inside a `mod tests { ... }`. */
const MODULE =
  /^(?:\s*(?:#|\/\/).*\n)*\s*(?:pub(?:\([^)]*\))?\s+)?mod\s+(?:r#)?(\w+)\s*;/;

/** Where a module's file is, when it is not where its name says. */
const PATH = /^\s*#\[path\s*=\s*"([^"]+)"\s*\]/m;

/** The places a module declared in a file can be at: its file, and all of a folder. */
function placesOf({
  file,
  module,
  named,
}: {
  file: string;
  module: string;
  /** What `#[path]` says, from the folder of the file. */
  named: string | undefined;
}): { file: string; folder: string | undefined } {
  const folder = posix.dirname(file);
  if (named !== undefined) {
    return { file: posix.join(folder, named), folder: undefined };
  }
  const name = posix.basename(file, ".rs");
  const inside = ["lib", "main", "mod"].includes(name)
    ? folder
    : posix.join(folder, name);
  const place = posix.join(inside, module);
  return { file: `${place}.rs`, folder: `${place}/` };
}

/** The attributes right above a line. */
function attributesAbove({
  lines,
  start,
}: {
  lines: string[];
  start: number;
}): string {
  const above = lines.slice(0, start);
  const first = above.findLastIndex((line) => !/^\s*#\[/.test(line)) + 1;
  return above.slice(first).join("\n");
}

/** The lines of each Rust file that are tests, and the files that are nothing else. */
function testsIn(repository: Repository): {
  spans: Map<string, { from: number; to: number }[]>;
  whole: Set<string>;
} {
  const files = repository.files.filter((file) => file.endsWith(".rs"));
  const spans = new Map<string, { from: number; to: number }[]>();
  const whole = new Set<string>();
  const places: { file: string; folder: string | undefined }[] = [];
  for (const file of files) {
    const text = repository.read(file);
    if (!text.includes("test")) {
      continue;
    }
    const lines = text.split("\n");
    const found = lines.flatMap((line, from) => {
      const [attribute, isOfFile] = FOR_TESTS.exec(line) ?? [];
      if (attribute === undefined) {
        return [];
      }
      if (isOfFile === "!") {
        whole.add(file);
        return [];
      }
      const part = partAt({ file, lines, start: from, repository });
      const module = MODULE.exec(part)?.[1];
      if (module !== undefined) {
        const said = `${attributesAbove({ lines, start: from })}\n${part}`;
        places.push(placesOf({ file, module, named: PATH.exec(said)?.[1] }));
      }
      return [{ from, to: from + part.split("\n").length }];
    });
    spans.set(file, found);
  }
  for (const path of files) {
    const isOfTests = places.some(
      ({ file, folder }) =>
        path === file || (folder !== undefined && path.startsWith(folder))
    );
    if (isOfTests) {
      whole.add(path);
    }
  }
  return { spans, whole };
}

/** The Rust files of a repository that are only for tests, though their names don't say so. */
export function rustTestFiles(repository: Repository): Set<string> {
  // What is known of a repository's files is kept, and here no grammar may be ready.
  return testsIn({ ...repository }).whole;
}

/** Which lines of a repository's Rust files are tests, once `loadGrammars` has the one of Rust. */
export function rustTestsIn(repository: Repository): IsInTests {
  const { spans, whole } = testsIn(repository);
  return ({ path, line }) =>
    whole.has(path) ||
    (spans.get(path) ?? []).some(({ from, to }) => line >= from && line < to);
}
