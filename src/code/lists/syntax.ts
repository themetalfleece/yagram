import type { Tree, TreeCursor } from "@vscode/tree-sitter-wasm";

/** A part of a file's syntax tree. Comments are in none. */
export type SyntaxNode = {
  /** What the grammar calls it: `enum_declaration`. */
  type: string;
  /** Which part of its parent it is, where the grammar says: `name`, `value`. */
  field: string | undefined;
  text: string;
  parent: SyntaxNode | undefined;
  children: SyntaxNode[];
  /** The words and signs in it that are no part of their own, such as `const`, `&` and `delete`. */
  tokens: string[];
  /** Whether something in it is not as the grammar expects. */
  isBroken: boolean;
};

/** What C# has for words, though they stand where a name can. */
const WORDS = new Set(["this", "base"]);

function nodeAt({
  cursor,
  text,
  parent,
}: {
  cursor: TreeCursor;
  text: string;
  parent: SyntaxNode | undefined;
}): SyntaxNode {
  return {
    type: cursor.nodeType,
    field: cursor.currentFieldName ?? undefined,
    text: text.slice(cursor.startIndex, cursor.endIndex),
    parent,
    children: [],
    tokens: [],
    isBroken: false,
  };
}

/**
 * The whole tree of a parsed text, copied, so that the parser's own memory can be given back. It
 * calls nothing for each level, since a long sum is a tree thousands of levels deep.
 */
export function syntaxOf({
  tree,
  text,
}: {
  tree: Tree;
  text: string;
}): SyntaxNode {
  const cursor = tree.walk();
  const root = nodeAt({ cursor, text, parent: undefined });
  let node = root;

  /** Goes up to the next part that is not copied yet, unless none is left. */
  function goOn(): boolean {
    while (!cursor.gotoNextSibling()) {
      if (!cursor.gotoParent() || node.parent === undefined) {
        return false;
      }
      node = node.parent;
    }
    return true;
  }

  function markBroken(broken: SyntaxNode): void {
    for (
      let outer: SyntaxNode | undefined = broken;
      outer !== undefined && !outer.isBroken;
      outer = outer.parent
    ) {
      outer.isBroken = true;
    }
  }

  // `node` is what the cursor stands in, and not what it stands on.
  let isLeft = cursor.gotoFirstChild();
  while (isLeft) {
    const type = cursor.nodeType;
    const isKept = cursor.nodeIsNamed || WORDS.has(type);
    if (!isKept) {
      node.tokens.push(type);
    }
    if (type === "ERROR" || cursor.nodeIsMissing) {
      markBroken(node);
    }
    if (isKept && !type.endsWith("comment")) {
      const child = nodeAt({ cursor, text, parent: node });
      node.children.push(child);
      if (cursor.gotoFirstChild()) {
        node = child;
        continue;
      }
    }
    isLeft = goOn();
  }
  cursor.delete();
  return root;
}

/** The part of a node that the grammar calls so. */
export function fieldOf(
  node: SyntaxNode | undefined,
  field: string
): SyntaxNode | undefined {
  return node?.children.find((child) => child.field === field);
}

/** A node and everything in it, in the order of the text. */
export function nodesIn(node: SyntaxNode): SyntaxNode[] {
  const found: SyntaxNode[] = [];
  const left = [node];
  for (let next = left.pop(); next !== undefined; next = left.pop()) {
    found.push(next);
    for (const child of next.children.toReversed()) {
      left.push(child);
    }
  }
  return found;
}

/** What a node stands in, from the closest to the whole file. */
export function* ancestorsOf(node: SyntaxNode): Generator<SyntaxNode> {
  for (let outer = node.parent; outer !== undefined; outer = outer.parent) {
    yield outer;
  }
}

/** A name without the signs some languages start one with: `$list`, `@@list`, `#list`, `@new`. */
export function plainName(name: string): string {
  return name.replace(/^(?:\$|@@?|#)/, "");
}
