/** Lists of C#. */
import type { Dialect } from "./dialect.types.ts";
import { type Listed, whole } from "./listed.ts";
import { fieldOf, plainName, type SyntaxNode } from "./syntax.ts";

function readEnum(node: SyntaxNode): Listed {
  const members = fieldOf(node, "body")?.children ?? [];
  return whole(
    members.map((member) => {
      const name = fieldOf(member, "name")?.text;
      // A word of the language can be a member when it starts so: `@new`.
      return member.type === "enum_member_declaration" && name !== undefined
        ? plainName(name)
        : undefined;
    })
  );
}

const INITIALIZED = new Set([
  "array_creation_expression",
  "implicit_array_creation_expression",
  "implicit_object_creation_expression",
  "object_creation_expression",
]);

function elementsOf(node: SyntaxNode): SyntaxNode[] | undefined {
  const { type, children } = node;
  // `["a", "b"]` is what the grammar calls the place in a list.
  if (
    type === "initializer_expression" ||
    type === "element_binding_expression"
  ) {
    return children;
  }
  if (type === "arrow_expression_clause") {
    const [value] = children;
    return value === undefined ? undefined : elementsOf(value);
  }
  const given = children.find((child) => child.type === "argument_list");
  const initializer = children.find(
    (child) => child.type === "initializer_expression"
  );
  // What it is made from can hold more: `new List<string>(BASE) { "a" }`.
  // How it compares, and how much room it has, change nothing.
  const isEmpty = (given?.children ?? []).every(({ text }) =>
    /^(?:StringComparer\.\w+|\d+)$/.test(text)
  );
  return INITIALIZED.has(type) && isEmpty ? initializer?.children : undefined;
}

export const C_SHARP: Dialect = {
  variables: {
    property_declaration: ["name"],
    variable_declarator: ["name"],
  },
  others: {
    catch_declaration: ["name"],
    declaration_expression: ["name"],
    declaration_pattern: ["name"],
    foreach_statement: ["left"],
    lambda_expression: ["parameters"],
    parameter: ["name"],
  },
  enumerations: { enum_declaration: readEnum },
  functions: [
    "accessor_declaration",
    "anonymous_method_expression",
    "constructor_declaration",
    "lambda_expression",
    "local_function_statement",
    "method_declaration",
    "operator_declaration",
  ],
  blocks: [
    "block",
    "catch_clause",
    "for_statement",
    "foreach_statement",
    "using_statement",
  ],
  containers: {
    class_declaration: "name",
    interface_declaration: "name",
    namespace_declaration: "name",
    record_declaration: "name",
    struct_declaration: "name",
  },
  openContainers: [
    "class_declaration",
    "interface_declaration",
    "namespace_declaration",
    "record_declaration",
    "struct_declaration",
  ],
  isAssignedAnew: false,
  elementsOf,
  listCalls: /(?:^|\.)Immutable(?:Array|HashSet|List|SortedSet)\.Create$/,
  keeping: /^(?:AsReadOnly|To(?:Array|FrozenSet|HashSet|Immutable\w+|List))$/,
};
