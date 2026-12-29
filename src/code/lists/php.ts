/** Lists of PHP. */
import type { Dialect } from "./dialect.types.ts";
import { type Listed, whole } from "./listed.ts";
import { fieldOf, type SyntaxNode } from "./syntax.ts";
import { memberOf } from "./values.ts";

function readEnum(node: SyntaxNode): Listed {
  const members = fieldOf(node, "body")?.children ?? [];
  return whole(
    members
      // Beside its cases it has constants, methods and traits.
      .filter(({ type }) => type === "enum_case")
      .map((member) =>
        memberOf({
          name: fieldOf(member, "name")?.text,
          value: fieldOf(member, "value"),
        })
      )
  );
}

export const PHP: Dialect = {
  variables: {
    const_element: [""],
    property_element: ["name"],
    static_variable_declaration: ["name"],
  },
  others: {
    catch_clause: ["name"],
    foreach_statement: [""],
    pair: [""],
    property_promotion_parameter: ["name"],
    reference_assignment_expression: ["left"],
    simple_parameter: ["name"],
    variadic_parameter: ["name"],
  },
  enumerations: { enum_declaration: readEnum },
  functions: [
    "anonymous_function",
    "arrow_function",
    "function_definition",
    "method_declaration",
  ],
  blocks: [],
  containers: {
    class_declaration: "name",
    enum_declaration: "name",
    interface_declaration: "name",
    namespace_definition: "name",
    trait_declaration: "name",
  },
  openContainers: [],
  isAssignedAnew: true,
  elementsOf: ({ type, children }) =>
    type === "array_creation_expression" ? children : undefined,
};
