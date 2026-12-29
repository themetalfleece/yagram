import { all, createLowlight } from "lowlight";
import type { CodeKind, CodePiece } from "../config/page-map.types.ts";

type Tree = ReturnType<ReturnType<typeof createLowlight>["highlight"]>;
type TreeNode = Tree["children"][number];

const lowlight = createLowlight(all);

/** Endings the highlighter has no grammar for, and the closest it has. */
const CLOSEST: Record<string, string> = {
  astro: "html",
  svelte: "html",
  vue: "html",
};

/** The page tells fewer kinds apart than the highlighter. What is not here keeps the text's colour. */
const KINDS: Record<string, CodeKind> = {
  "hljs-comment": "comment",
  "hljs-quote": "comment",
  "hljs-doctag": "comment",
  "hljs-keyword": "keyword",
  "hljs-meta": "keyword",
  "hljs-selector-tag": "keyword",
  "hljs-tag": "plain",
  "hljs-string": "string",
  "hljs-regexp": "string",
  "hljs-number": "value",
  "hljs-literal": "value",
  "hljs-symbol": "value",
  "hljs-title": "name",
  "hljs-name": "name",
  "hljs-type": "name",
  "hljs-built_in": "name",
  "hljs-section": "name",
  "hljs-attribute": "name",
  "hljs-selector-class": "name",
  "hljs-selector-id": "name",
  // Code inside a string.
  "hljs-subst": "plain",
};

/** The language's name or ending, or nothing for a file no grammar reads. */
function languageOf(file: string): string | undefined {
  const name = file.slice(file.lastIndexOf("/") + 1).toLowerCase();
  const ending = name.slice(name.lastIndexOf(".") + 1);
  return [CLOSEST[ending], ending, name].find(
    (language) => language !== undefined && lowlight.registered(language)
  );
}

/** The kind an element gives what is in it: its own, or else that of what it stands in. */
function kindOf({
  node,
  outer,
}: {
  node: TreeNode;
  outer: CodeKind;
}): CodeKind {
  const names = node.type === "element" ? node.properties.className : undefined;
  const known = Array.isArray(names)
    ? names.flatMap((name) => KINDS[String(name)] ?? [])
    : [];
  return known[0] ?? outer;
}

function piecesOf({
  nodes,
  outer,
}: {
  nodes: TreeNode[];
  outer: CodeKind;
}): CodePiece[] {
  return nodes.flatMap((node): CodePiece[] => {
    if (node.type === "text") {
      return [{ text: node.value, kind: outer }];
    }
    return node.type === "element"
      ? piecesOf({ nodes: node.children, outer: kindOf({ node, outer }) })
      : [];
  });
}

/** The pieces of each line. One that spans lines, as a comment can, is on each of them. */
function linesOf(pieces: CodePiece[]): CodePiece[][] {
  const lines: CodePiece[][] = [[]];
  for (const { text, kind } of pieces) {
    for (const [index, part] of text.split("\n").entries()) {
      if (index > 0) {
        lines.push([]);
      }
      const line = lines.at(-1);
      const last = line?.at(-1);
      if (last?.kind === kind) {
        last.text += part;
      } else if (part !== "") {
        line?.push({ text: part, kind });
      }
    }
  }
  return lines;
}

/**
 * The lines of a whole file, each in pieces by what they are. It takes the whole file, since a line
 * alone does not say that it is inside a comment.
 */
export function highlight({
  file,
  text,
}: {
  file: string;
  text: string;
}): CodePiece[][] {
  const language = languageOf(file);
  return linesOf(
    language === undefined
      ? [{ text, kind: "plain" }]
      : piecesOf({
          nodes: lowlight.highlight(language, text).children,
          outer: "plain",
        })
  );
}
