/** Lists of C++, and of C, which its grammar reads too. */
import type { Dialect } from "./dialect.types.ts";
import { type Listed, NONE, whole } from "./listed.ts";
import { fieldOf, nodesIn, type SyntaxNode } from "./syntax.ts";

function readEnum(node: SyntaxNode): Listed {
  const members = fieldOf(node, "body")?.children ?? [];
  return whole(
    members.map((member) =>
      // Not one that only some builds have, under an `#ifdef`.
      member.type === "enumerator" ? fieldOf(member, "name")?.text : undefined
    )
  );
}

/** An enum that has its name after it, as C writes one: `typedef enum { A, B } State;`. */
function readTypedef(node: SyntaxNode): Listed {
  const type = fieldOf(node, "type");
  const isNamedTwice =
    fieldOf(type, "name")?.text === fieldOf(node, "declarator")?.text;
  return type?.type === "enum_specifier" && !isNamedTwice
    ? readEnum(type)
    : NONE;
}

function elementsOf(node: SyntaxNode): SyntaxNode[] | undefined {
  if (node.type === "initializer_list") {
    return node.children;
  }
  // `std::string{"a"}` is one string.
  const isText = /string(?:_view)?$/.test(fieldOf(node, "type")?.text ?? "");
  return node.type === "compound_literal_expression" && !isText
    ? fieldOf(node, "value")?.children
    : undefined;
}

/** A text can be given in the same brackets: `std::string STATE{"open"}`. */
function readText(node: SyntaxNode): Listed | undefined {
  const { parent } = node;
  const declaration =
    parent?.type === "init_declarator" ? parent.parent : parent;
  const isText = /string(?:_view)?$/.test(
    fieldOf(declaration, "type")?.text ?? ""
  );
  const isArray = nodesIn(declaration ?? node).some(
    ({ type }) => type === "array_declarator"
  );
  return node.type === "initializer_list" && isText && !isArray
    ? NONE
    : undefined;
}

export const CPP: Dialect = {
  variables: {
    declaration: ["declarator"],
    field_declaration: ["declarator"],
    init_declarator: ["declarator"],
  },
  others: {
    for_range_loop: ["declarator"],
    optional_parameter_declaration: ["declarator"],
    parameter_declaration: ["declarator"],
  },
  enumerations: { enum_specifier: readEnum, type_definition: readTypedef },
  functions: ["function_definition", "lambda_expression"],
  blocks: [
    "catch_clause",
    "compound_statement",
    "for_range_loop",
    "for_statement",
    "if_statement",
  ],
  containers: {
    class_specifier: "name",
    namespace_definition: "name",
    struct_specifier: "name",
    union_specifier: "name",
  },
  openContainers: [
    "class_specifier",
    "namespace_definition",
    "struct_specifier",
    "union_specifier",
  ],
  isAssignedAnew: false,
  elementsOf,
  readOther: readText,
};
