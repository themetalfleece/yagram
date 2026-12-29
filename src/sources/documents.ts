import { folderPath, pathIn } from "./folder-path.ts";
import type { Source } from "./source.types.ts";

/**
 * The numbered items of one section and what each says. An item's number starts its line, so no
 * list inside an item counts.
 */
function itemsUnder({
  heading,
  source,
}: {
  heading: string;
  source: string;
}): { number: string; text: string }[] {
  // A line of shown code, or of a comment, can look like a heading or an item. Blanked, all else keeps its place.
  const prose = source.replace(
    /^[ \t]*(`{3,}|~{3,})(?![^\n]*`)[\s\S]*?^[ \t]*\1|<!--[\s\S]*?-->/gm,
    (shown) => shown.replace(/[^\n]/g, " ")
  );
  const section = new RegExp(
    `^ ?##[ \\t]+${RegExp.escape(heading)}[ \\t#]*$([\\s\\S]*?)(?=^ ?##?[ \\t]|(?![\\s\\S]))`,
    "dm"
  ).exec(prose);
  const [start, end] = section?.indices?.[1] ?? [0, 0];
  const under = prose.slice(start, end);
  // Markdown lets a list stand in by up to three. One that is further in than the first is inside it.
  const { length: indent = 0 } =
    /^ {0,3}(?=\d+[.)][ \t])/m.exec(under)?.[0] ?? "";
  const item = new RegExp(
    `^ {0,${Math.max(indent, 1)}}(\\d+)[.)][ \\t]+`,
    "gm"
  );
  const starts = [...under.matchAll(item)].map(
    ({ 0: { length }, 1: number = "", index }) => ({
      number,
      from: start + index,
      textFrom: start + index + length,
    })
  );
  return starts.map(({ number, textFrom }, index) => ({
    number,
    text: source.slice(textFrom, starts[index + 1]?.from ?? end).trim(),
  }));
}

/**
 * The numbered items under one heading of each Markdown file in `folder`, named by file and
 * number: item 3 of `checkout.md` is `checkout 3`. A number stands once in a file, or two items
 * would pass for one.
 */
export function numberedItems({
  folder: named,
  heading,
}: {
  folder: string;
  heading: string;
}): Source {
  const folder = folderPath(named);

  function itemsOf({ file, source }: { file: string; source: string }) {
    const items = itemsUnder({ heading, source });
    const numbers = items.map(({ number }) => number);
    const twice = numbers.find(
      (number, index) => numbers.indexOf(number) !== index
    );
    if (twice !== undefined) {
      throw new Error(
        `${file} has the number ${twice} more than once under "${heading}". Number its items through, so that each has a name of its own.`
      );
    }
    return items;
  }

  return {
    find({ files, read }) {
      return files
        .filter(
          (file) =>
            pathIn({ folder, path: file }) !== undefined && file.endsWith(".md")
        )
        .flatMap((file) =>
          itemsOf({ file, source: read(file) }).map(({ number, text }) => ({
            name: `${pathIn({ folder, path: file })?.slice(0, -".md".length)} ${number}`,
            text,
          }))
        );
    },
  };
}

/** The Markdown files of `folder`, named by their paths from the repository's root. */
export function documents({ folder: named }: { folder: string }): Source {
  const folder = folderPath(named);
  return {
    find({ files, read }) {
      return files
        .filter(
          (file) =>
            pathIn({ folder, path: file }) !== undefined && file.endsWith(".md")
        )
        .map((name) => ({ name, text: read(name) }));
    },
  };
}
