/** Lists of JavaScript and TypeScript. */
import type { Dialect } from "./dialect.types.ts";
import { callOf, unwrapped } from "./expressions.ts";
import { type Listed, PARTLY, whole } from "./listed.ts";
import { stringOf } from "./strings.ts";
import { fieldOf, type SyntaxNode } from "./syntax.ts";
import { memberOf } from "./values.ts";

/** The name of a member or a key, with or without quotes. One in brackets is worked out. */
function keyOf(node: SyntaxNode | undefined): string | undefined {
  if (node === undefined) {
    return undefined;
  }
  return node.type === "property_identifier" ? node.text : stringOf(node);
}

function readEnum(node: SyntaxNode): Listed {
  return whole(
    (fieldOf(node, "body")?.children ?? []).map((member) =>
      member.type === "enum_assignment"
        ? memberOf({
            name: keyOf(fieldOf(member, "name")),
            value: fieldOf(member, "value"),
          })
        : keyOf(member)
    )
  );
}

/** The parts of a union, which the grammar nests in each other. */
function partsOf(type: SyntaxNode): SyntaxNode[] {
  const parts: SyntaxNode[] = [];
  const left = [type];
  for (let next = left.pop(); next !== undefined; next = left.pop()) {
    if (next.type === "union_type") {
      left.push(...next.children.toReversed());
    } else {
      parts.push(next);
    }
  }
  return parts;
}

function readUnion(node: SyntaxNode): Listed {
  const type = fieldOf(node, "value");
  return type === undefined || fieldOf(node, "type_parameters") !== undefined
    ? PARTLY
    : whole(
        partsOf(unwrapped(type))
          .map(unwrapped)
          // Nothing at all is no name.
          .filter(({ text }) => !/^(?:null|undefined)$/.test(text))
          .map(stringOf)
      );
}

/** The values of an object that nothing changes, which stands for an enum: `{ A: "a" } as const`. */
function readConstant(node: SyntaxNode): Listed | undefined {
  let value = node;
  let isConstant = false;
  for (;;) {
    const call = callOf(value);
    const [given] = call?.given ?? [];
    if (call?.callee === "Object.freeze" && given !== undefined) {
      isConstant = true;
      value = given;
    } else if (
      given?.type === "object" &&
      call?.given.length === 1 &&
      /(?:^|\.)(?:enum|nativeEnum)$/.test(call.callee)
    ) {
      // Zod takes an object for an enum.
      isConstant = true;
      value = given;
    } else if (/^(?:as|satisfies|parenthesized)_expression$/.test(value.type)) {
      isConstant ||= value.tokens.includes("const");
      value = value.children[0] ?? value;
    } else if (value.type === "type_assertion") {
      isConstant ||= /^<\s*const\s*>/.test(value.text);
      value = value.children.at(-1) ?? value;
    } else {
      break;
    }
  }
  if (!isConstant || value.type !== "object") {
    return undefined;
  }
  return whole(
    value.children.map((member) => {
      const held = fieldOf(member, "value");
      return member.type === "pair" && held !== undefined
        ? memberOf({
            name: keyOf(fieldOf(member, "key")),
            value: unwrapped(held),
          })
        : undefined;
    })
  );
}

export const JAVASCRIPT: Dialect = {
  variables: {
    variable_declarator: ["name"],
    public_field_definition: ["name"],
    field_definition: ["property"],
  },
  others: {
    arrow_function: ["parameter"],
    catch_clause: ["parameter"],
    for_in_statement: ["left"],
    formal_parameters: [""],
    import_clause: [""],
    import_specifier: ["alias", "name"],
    namespace_import: [""],
    optional_parameter: ["pattern"],
    required_parameter: ["pattern"],
  },
  enumerations: {
    enum_declaration: readEnum,
    type_alias_declaration: readUnion,
  },
  functions: [
    "arrow_function",
    "class_static_block",
    "function_declaration",
    "function_expression",
    "generator_function",
    "generator_function_declaration",
    "method_definition",
  ],
  blocks: [
    "catch_clause",
    "for_in_statement",
    "for_statement",
    "statement_block",
    "switch_body",
  ],
  containers: {
    abstract_class_declaration: "name",
    class: "name",
    class_declaration: "name",
    internal_module: "name",
    module: "name",
  },
  openContainers: ["internal_module", "module"],
  isAssignedAnew: false,
  elementsOf: ({ type, children }) => (type === "array" ? children : undefined),
  readOther: readConstant,
  listCalls: /^Array\.of$/,
};
