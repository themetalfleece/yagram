/** Lists of Rust. */
import type { Dialect } from "./dialect.types.ts";
import { type Listed, whole } from "./listed.ts";
import { fieldOf, type SyntaxNode } from "./syntax.ts";

function readEnum(node: SyntaxNode): Listed {
  const members = fieldOf(node, "body")?.children ?? [];
  return whole(
    members
      .filter(({ type }) => type !== "attribute_item")
      .map((member) =>
        member.type === "enum_variant"
          ? fieldOf(member, "name")?.text.replace(/^r#/, "")
          : undefined
      )
  );
}

function elementsOf(node: SyntaxNode): SyntaxNode[] | undefined {
  const { type, children } = node;
  if (type === "array_expression") {
    // `["a"; 3]` is one three times.
    return fieldOf(node, "length") === undefined ? children : undefined;
  }
  const words = children.at(-1);
  const isVector =
    type === "macro_invocation" &&
    fieldOf(node, "macro")?.text === "vec" &&
    words?.type === "token_tree";
  // A macro is no more than words, so what stands between them tells whether it is a list.
  return isVector && words.tokens.every((token) => /^[[\](),{}]$/.test(token))
    ? words.children
    : undefined;
}

export const RUST: Dialect = {
  variables: {
    const_item: ["name"],
    let_declaration: ["pattern"],
    static_item: ["name"],
  },
  others: {
    closure_parameters: [""],
    for_expression: ["pattern"],
    let_condition: ["pattern"],
    match_pattern: [""],
    parameter: ["pattern"],
  },
  enumerations: { enum_item: readEnum },
  functions: ["closure_expression", "function_item"],
  blocks: [
    "block",
    "for_expression",
    "if_expression",
    "match_arm",
    "while_expression",
  ],
  containers: { impl_item: "type", mod_item: "name", trait_item: "name" },
  openContainers: ["mod_item"],
  isAssignedAnew: false,
  elementsOf,
  keeping: /^(?:into|to_owned|to_vec)$/,
};
