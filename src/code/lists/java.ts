/** Lists of Java. */
import type { Dialect } from "./dialect.types.ts";
import { type Listed, whole } from "./listed.ts";
import { fieldOf, type SyntaxNode } from "./syntax.ts";

function readEnum(node: SyntaxNode): Listed {
  const members = fieldOf(node, "body")?.children ?? [];
  return whole(
    members
      // Its fields and methods follow the members.
      .filter(({ type }) => type !== "enum_body_declarations")
      .map((member) =>
        member.type === "enum_constant"
          ? fieldOf(member, "name")?.text
          : undefined
      )
  );
}

function elementsOf(node: SyntaxNode): SyntaxNode[] | undefined {
  const { type, children } = node;
  if (type === "array_initializer") {
    return children;
  }
  return type === "array_creation_expression"
    ? fieldOf(node, "value")?.children
    : undefined;
}

export const JAVA: Dialect = {
  variables: { variable_declarator: ["name"] },
  others: {
    catch_formal_parameter: ["name"],
    enhanced_for_statement: ["name"],
    formal_parameter: ["name"],
    inferred_parameters: [""],
    lambda_expression: ["parameters"],
    resource: ["name"],
  },
  enumerations: { enum_declaration: readEnum },
  functions: [
    "compact_constructor_declaration",
    "constructor_declaration",
    "lambda_expression",
    "method_declaration",
    "static_initializer",
  ],
  blocks: [
    "block",
    "catch_clause",
    "enhanced_for_statement",
    "for_statement",
    "try_with_resources_statement",
  ],
  containers: {
    annotation_type_declaration: "name",
    class_declaration: "name",
    enum_declaration: "name",
    interface_declaration: "name",
    record_declaration: "name",
  },
  openContainers: [
    "class_declaration",
    "enum_declaration",
    "interface_declaration",
    "record_declaration",
  ],
  isAssignedAnew: false,
  elementsOf,
  listCalls:
    /(?:^|\.)(?:(?:Immutable)?(?:List|Set|SortedSet)\.of|Arrays\.asList|Stream\.of)$/,
};
