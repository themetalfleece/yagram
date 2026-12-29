/** What the grammars of the languages call the same things: a call, a member, a cast. */
import { fieldOf, plainName, type SyntaxNode } from "./syntax.ts";

/** What stands around a value and leaves it as it is, such as brackets and casts. */
const WRAPPERS = new Set([
  "argument",
  "array_element_initializer",
  "as_expression",
  "cast_expression",
  "expression_list",
  "literal_element",
  "literal_type",
  "non_null_expression",
  "parenthesized_expression",
  "parenthesized_type",
  "postfix_unary_expression",
  "reference_expression",
  "satisfies_expression",
  "type_assertion",
  "type_cast_expression",
]);

/** Which part of a wrapper is the value, when it has more than one. */
const LAST = new Set(["cast_expression", "type_assertion"]);

/** The value a wrapper holds, or nothing for what is no wrapper. */
export function innerOf(node: SyntaxNode): SyntaxNode | undefined {
  const { type, children, tokens } = node;
  const isStep = tokens.includes("++") || tokens.includes("--");
  const isSeveral =
    type === "expression_list" ||
    type === "argument" ||
    type === "array_element_initializer";
  if (!WRAPPERS.has(type) || isStep || (isSeveral && children.length > 1)) {
    return undefined;
  }
  return (
    fieldOf(node, "value") ?? (LAST.has(type) ? children.at(-1) : children[0])
  );
}

/** A value without the brackets and casts around it. */
export function unwrapped(node: SyntaxNode): SyntaxNode {
  let value = node;
  for (
    let inner = innerOf(value);
    inner !== undefined;
    inner = innerOf(value)
  ) {
    value = inner;
  }
  return value;
}

const MEMBERS = new Set([
  "attribute",
  "class_constant_access_expression",
  "conditional_access_expression",
  "field_access",
  "field_expression",
  "member_access_expression",
  "member_binding_expression",
  "member_expression",
  "nullsafe_member_access_expression",
  "qualified_identifier",
  "scope_resolution",
  "scoped_identifier",
  "scoped_property_access_expression",
  "selector_expression",
]);

/** Whether a node is a name in something: `order.states`, `Order::STATES`. */
export function isMember({ type, children }: SyntaxNode): boolean {
  return MEMBERS.has(type) && children.length > 1;
}

/** The name something is called by at its end: `states` of `this.order.states`. */
export function lastName(node: SyntaxNode | undefined): string {
  return plainName(/[$@#\w]+(?=\W*$)/.exec(node?.text ?? "")?.[0] ?? "");
}

export type Call = {
  /** All that is called: `z.enum`. */
  callee: string;
  /** Its last name: `enum`. */
  name: string;
  /** What the call is on: `z`. */
  receiver: SyntaxNode | undefined;
  given: SyntaxNode[];
  /** Whether it has a block or a body of its own, which can do anything. */
  hasBody: boolean;
};

const CALLS = new Set([
  "call",
  "call_expression",
  "function_call_expression",
  "invocation_expression",
  "member_call_expression",
  "method_invocation",
  "new_expression",
  "nullsafe_member_call_expression",
  "object_creation_expression",
  "scoped_call_expression",
]);

/** A call, however the language writes it, or nothing for what is none. */
export function callOf(node: SyntaxNode): Call | undefined {
  if (!CALLS.has(node.type)) {
    return undefined;
  }
  const { children } = node;
  const list = children.find(({ type }) =>
    /^arguments$|argument_list$/.test(type)
  );
  const called =
    fieldOf(node, "function") ??
    fieldOf(node, "method") ??
    fieldOf(node, "name") ??
    fieldOf(node, "constructor") ??
    fieldOf(node, "type") ??
    children[0];
  const receiver =
    fieldOf(node, "receiver") ??
    fieldOf(node, "object") ??
    fieldOf(node, "scope") ??
    (called !== undefined && isMember(called) ? called.children[0] : undefined);
  const before =
    receiver === undefined || receiver.parent === called
      ? ""
      : `${receiver.text}.`;
  const callee = `${before}${called?.text ?? ""}`
    .replace(/<[^()]*>/g, "")
    .replace(/\s+/g, "");
  return {
    callee,
    name: /\w+$/.exec(callee.replace(/[!?]$/, ""))?.[0] ?? "",
    receiver,
    given: list?.children ?? [],
    hasBody: children.some(({ type }) =>
      /^(?:block|do_block|class_body)$/.test(type)
    ),
  };
}
