/** What stands between a name and what gives it a value: a pattern, or the marks of a pointer. */
import { isMember } from "./expressions.ts";
import type { SyntaxNode } from "./syntax.ts";

/** What takes a value apart: `[LIST, other] = both`. */
const PATTERNS = new Set([
  "array_pattern",
  "as_pattern_target",
  "expression_list",
  "left_assignment_list",
  "list_literal",
  "list_pattern",
  "object_assignment_pattern",
  "object_pattern",
  "pair_pattern",
  "pattern_list",
  "rest_assignment",
  "rest_pattern",
  "structured_binding_declarator",
  "tuple_expression",
  "tuple_pattern",
  "tuple_struct_pattern",
]);

export function isPattern({ type }: SyntaxNode): boolean {
  return PATTERNS.has(type);
}

/** The marks around a name that is declared alone. */
const MARKS = new Set([
  "array_declarator",
  "by_ref",
  "dictionary_splat_pattern",
  "dotted_name",
  "list_splat_pattern",
  "parenthesized_declarator",
  "pointer_declarator",
  "reference_declarator",
  "splat_parameter",
  "type",
  "typed_parameter",
  "variable_name",
]);

export type Target = {
  /** The name with all that belongs to it. Its parent is what gives it something. */
  node: SyntaxNode;
  /** What it is in, from the outside: `Order` of `Order.LIST`. */
  owners: SyntaxNode[];
  /** Whether it gets a part of a value, which cannot be told from here. */
  isPart: boolean;
};

/** Follows a name out to what may give it a value. */
export function targetOf(name: SyntaxNode): Target {
  const owners: SyntaxNode[] = [];
  let node = name;
  let isPart = false;
  for (;;) {
    const { parent, field } = node;
    if (parent === undefined) {
      return { node, owners, isPart };
    }
    const isLast = parent.children.at(-1) === node;
    // `*const LIST[]`, of C, has a word before the name.
    const isFirst =
      parent.children.find(({ type }) => type !== "type_qualifier") === node;
    if (isMember(parent) && isLast) {
      owners.push(...parent.children.slice(0, 1));
    } else if (
      isPattern(parent) &&
      // What stands on the other side is a default, or the name of a field.
      !(parent.type === "object_assignment_pattern" && field !== "left") &&
      !(parent.type === "pair_pattern" && field !== "value")
    ) {
      isPart ||= parent.type !== "expression_list" || !(isFirst && isLast);
    } else if (!(MARKS.has(parent.type) && isFirst)) {
      return { node, owners, isPart };
    }
    node = parent;
  }
}
