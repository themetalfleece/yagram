/** What a branch did to the shape of the code: files and folders that came, moved or went, and imports. */
import { dirname } from "node:path/posix";
import { isCodeFile, isTestFile } from "../code/code-files.ts";
import { describeDiagram } from "../code/diagrams.ts";
import type { Change, StructureChanges } from "../config/page-map.types.ts";
import { fileImports } from "../sources/file-imports.ts";
import type { Repository } from "../sources/source.types.ts";
import type { FileChange } from "./earlier-files.ts";

/** The most boxes a reader takes in. With more files than that, folders are drawn. */
const MOST_BOXES = 14;
/** How many names a folder's path keeps, as in `packages/orders`. */
const LEAST_DEPTH = 2;
/** The most files a folder's box names. Its details have more. */
const MOST_ROWS = 4;
const MOST_DETAILS = 20;

/** Other languages than those `isCodeFile` knows. */
const PROGRAM =
  /\.(?:go|templ|rs|py|rb|erb|java|kts?|scala|groovy|cs|vb|fs|php|swift|c|cc|cpp|cxx|h|hh|hpp|mm?|exs?|erl|dart|lua|sql|sh|sol|zig|cljs?|hs|mli?|r|jl|proto|graphql|prisma)$/i;

/** Whether a file is code that runs. A test is none, since it says nothing of how the code is built. */
export function isProgram(file: string): boolean {
  return isCodeFile(file) || (PROGRAM.test(file) && !isTestFile(file));
}

type Edge = { from: string; to: string };
type EdgeChange = Edge & { change: "added" | "removed" | undefined };

function keyOf({ from, to }: Edge): string {
  return `${from}\n${to}`;
}

/** The arrows of both versions, each with what became of it. */
function comparedEdges({
  before,
  after,
}: {
  before: Edge[];
  after: Edge[];
}): EdgeChange[] {
  const earlier = new Set(before.map(keyOf));
  const later = new Set(after.map(keyOf));
  const all = new Map([...after, ...before].map((edge) => [keyOf(edge), edge]));
  return [...all].map(([key, edge]) => {
    if (!earlier.has(key)) {
      return { ...edge, change: "added" };
    }
    return { ...edge, change: later.has(key) ? undefined : "removed" };
  });
}

/** The arrows from the files that changed, under the names those have now. */
function edgesOf({
  repository,
  of,
  nameNow = (path) => path,
}: {
  repository: Repository;
  of: string[];
  nameNow?: ((path: string) => string) | undefined;
}): { edges: Edge[]; unread: Set<string> } {
  const { byFile, unread } = fileImports({ repository, of });
  const edges = [...byFile].flatMap(([file, imported]) =>
    [...imported]
      .filter((path) => path.endsWith("/") || isProgram(path))
      .map((path) => ({ from: nameNow(file), to: nameNow(path) }))
  );
  return { edges, unread };
}

/** The folder of a file, or a folder itself, with a slash at its end. */
function folderOf(path: string): string {
  return path.endsWith("/") ? path : `${dirname(path)}/`;
}

function depthOf(folder: string): number {
  return folder === "./" ? 0 : folder.split("/").length - 1;
}

/**
 * The folder each path is drawn in, the deepest that leave few enough boxes. The deepest are joined
 * first, and of those the ones with the least in them, so a busy part of the code keeps its own boxes.
 */
function foldersFor(paths: string[]): Map<string, string> {
  const folders = new Map(paths.map((path) => [path, folderOf(path)]));
  while (new Set(folders.values()).size > MOST_BOXES) {
    const deepest = Math.max(...[...folders.values()].map(depthOf));
    // One box for all of `packages` says nothing. The busiest folders in it say more, beside a count
    // of the others.
    if (deepest <= LEAST_DEPTH) {
      break;
    }
    const byParent = Map.groupBy(
      [...folders].filter(([, folder]) => depthOf(folder) === deepest),
      ([, folder]) => `${dirname(folder)}/`
    );
    const [least] = [...byParent].toSorted(
      ([, first], [, second]) => first.length - second.length
    );
    if (least === undefined) {
      break;
    }
    const [parent, joined] = least;
    for (const [path] of joined) {
      folders.set(path, parent);
    }
  }
  return folders;
}

/** What a reader looks for first is what was not there before. */
const ORDER = ["added", "moved", "removed", "changed"] as const;

const WORDS = {
  added: "New",
  changed: "Changed",
  moved: "Moved",
  removed: "Removed",
} as const;

function nameIn({ path, folder }: { path: string; folder: string }): string {
  return path.startsWith(folder) ? path.slice(folder.length) : path;
}

/** The last two names of a path, which tell one `src` from another, and what stands before them. */
function titleOf(path: string): { title: string; summary: string[] } {
  const names = path.replace(/\/$/, "").split("/");
  const rest = names.slice(0, -2).join("/");
  return {
    title: names.slice(-2).join("/"),
    summary: rest === "" ? [] : [rest],
  };
}

function detailOf({ path, was, change }: FileChange): string {
  return was === undefined
    ? `${WORDS[change]}: \`${path}\``
    : `Moved: \`${was}\` is \`${path}\` now`;
}

/** At most so many of these lines, the last of which says how many more there are. */
function firstOf({ lines, most }: { lines: string[]; most: number }): string[] {
  return lines.length <= most
    ? lines
    : [...lines.slice(0, most - 1), `and ${lines.length - most + 1} more`];
}

type Boxes = {
  /** The box a path is drawn in. */
  boxOf: (path: string) => string;
  changeOf: (box: string, files: FileChange[]) => Change | undefined;
  isFolders: boolean;
};

/** Files as they are where they are few, and folders where not. */
function boxesFor({
  paths,
  before,
  after,
}: {
  paths: string[];
  before: Repository;
  after: Repository;
}): Boxes {
  if (paths.length <= MOST_BOXES) {
    return {
      boxOf: (path) => path,
      isFolders: false,
      changeOf(_, [file]) {
        return file?.change === "moved" ? "changed" : file?.change;
      },
    };
  }
  const folders = foldersFor(paths);
  const earlier = before.files.filter(isProgram);
  const later = after.files.filter(isProgram);
  return {
    boxOf: (path) => folders.get(path) ?? folderOf(path),
    isFolders: true,
    changeOf(box, files) {
      if (files.length === 0) {
        return undefined;
      }
      const isIn = (file: string) => box === "./" || file.startsWith(box);
      if (!earlier.some(isIn)) {
        return "added";
      }
      return later.some(isIn) ? "changed" : "removed";
    },
  };
}

/**
 * The files and folders that came, moved or went since an earlier version, and the imports that did,
 * on one drawing with what they join on to. A file whose text alone changed has no place in it.
 */
export function structureChanges({
  before,
  after,
  files: all,
  isLeftOut,
}: {
  before: Repository;
  after: Repository;
  files: FileChange[];
  /** What is no part of the code, such as the map itself. */
  isLeftOut: (file: string) => boolean;
}): StructureChanges | undefined {
  const files = all.filter(({ path }) => isProgram(path) && !isLeftOut(path));
  const nowBy = new Map(
    files.flatMap(({ path, was }): [string, string][] =>
      was === undefined ? [] : [[was, path]]
    )
  );
  const thereBefore = new Set(before.files);
  const thereNow = new Set(after.files);
  const earlier = edgesOf({
    repository: before,
    of: files
      .map(({ path, was = path }) => was)
      .filter((path) => thereBefore.has(path)),
    nameNow: (path) => nowBy.get(path) ?? path,
  });
  const later = edgesOf({
    repository: after,
    of: files.map(({ path }) => path).filter((path) => thereNow.has(path)),
  });
  const edges = comparedEdges({
    before: earlier.edges,
    after: later.edges,
  }).filter(({ from, to }) => !(isLeftOut(from) || isLeftOut(to)));
  const changed = edges.filter(({ change }) => change !== undefined);
  const joined = new Set(changed.flatMap(({ from, to }) => [from, to]));
  const shown = files
    .filter(({ path, change }) => change !== "changed" || joined.has(path))
    .toSorted(
      (first, second) =>
        ORDER.indexOf(first.change) - ORDER.indexOf(second.change)
    );
  if (shown.length === 0) {
    return undefined;
  }

  const paths = [...new Set([...shown.map(({ path }) => path), ...joined])];
  const { boxOf, changeOf, isFolders } = boxesFor({ paths, before, after });
  const filesByBox = Map.groupBy(shown, ({ path }) => boxOf(path));
  const boxes = new Set(paths.map(boxOf));
  const between = edges
    .filter(({ from, to }) => paths.includes(from) && paths.includes(to))
    .map((edge) => ({
      ...edge,
      from: boxOf(edge.from),
      to: boxOf(edge.to),
    }))
    .filter(({ from, to }) => from !== to);
  // Between two folders one import can go while another stays.
  const arrows = comparedEdges({
    before: between.filter(({ change }) => change !== "added"),
    after: between.filter(({ change }) => change !== "removed"),
  });

  // The boxes with the most in them, where even the folders near the root are too many.
  const kept = new Set(
    [...boxes]
      .toSorted(
        (first, second) =>
          (filesByBox.get(second)?.length ?? 0) -
          (filesByBox.get(first)?.length ?? 0)
      )
      .slice(0, MOST_BOXES)
  );
  const drawnArrows = arrows.filter(
    ({ from, to }) => kept.has(from) && kept.has(to)
  );
  const { diagram } = describeDiagram({
    place: "The code's structure",
    repository: after,
    items: new Map(),
    diagram: {
      kind: "graph",
      label: isFolders
        ? "The folders of the code that the branch changes, and what they import"
        : "The files that the branch adds, moves or removes, and what they import",
      direction: "right",
      nodes: Object.fromEntries(
        [...boxes]
          .filter((box) => kept.has(box))
          .map((box) => {
            const own = filesByBox.get(box) ?? [];
            const lines = own.map(
              ({ path, change }) =>
                `${WORDS[change]}: ${nameIn({ path, folder: box })}`
            );
            return [
              box,
              {
                ...titleOf(box),
                rows: isFolders ? firstOf({ lines, most: MOST_ROWS }) : [],
                details: [
                  ...(own.length === 0 ? [`\`${box}\``] : []),
                  ...firstOf({
                    lines: own.map(detailOf),
                    most: MOST_DETAILS,
                  }),
                ],
              },
            ];
          })
      ),
      arrows: drawnArrows.map(({ from, to }) => ({ from, to })),
    },
  });
  if (diagram.kind !== "graph") {
    return undefined;
  }
  const { drawing } = diagram;
  const unread = [...later.unread];
  const left = boxes.size - kept.size;
  return {
    drawing: {
      system: drawing,
      nodes: Object.fromEntries(
        [...kept].flatMap((box) => {
          const change = changeOf(box, filesByBox.get(box) ?? []);
          return change === undefined ? [] : [[box, change]];
        })
      ),
      arrows: Object.fromEntries(
        drawnArrows.flatMap(({ change }, index) => {
          const path = drawing.connections[index]?.path;
          return change === undefined || path === undefined
            ? []
            : [[path, change]];
        })
      ),
    },
    notes: [
      ...(left > 0
        ? [`${left} more folders changed, and are too many to draw.`]
        : []),
      ...(unread.length > 0
        ? [
            `Imports that start with ${unread.map((start) => `\`${start}\``).join(", ")} are not drawn, since no tsconfig.json or package.json says where they lead.`,
          ]
        : []),
    ],
  };
}
