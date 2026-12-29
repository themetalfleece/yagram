/** Lists of Go, where the constants of a type are its list. */
import type { Dialect } from "./dialect.types.ts";
import { type Listed, PARTLY, whole } from "./listed.ts";
import { isString } from "./strings.ts";
import { fieldOf, type SyntaxNode } from "./syntax.ts";
import { memberOf } from "./values.ts";

/** What a line of constants repeats when it says no value: the type and the value of the last one. */
type Repeated = { isOfType: boolean; isCounted: boolean };

/** The value in `State("open")`, or nothing when it is no such call. */
function convertedTo({
  value,
  name,
}: {
  value: SyntaxNode;
  name: string;
}): SyntaxNode | undefined {
  const isConverted =
    /^(?:call_expression|type_conversion_expression)$/.test(value.type) &&
    value.children[0]?.text === name;
  const last = value.children.at(-1);
  return isConverted && last?.type === "argument_list"
    ? last.children[0]
    : undefined;
}

/** A constant of the type. */
type Constant = {
  name: string;
  /** What a diagram calls it: its text, or its name when it is a number or an empty text. */
  member: string | undefined;
  /** The constant it is another name of, in `Default Status = Open`. */
  same?: string | undefined;
};

/** The constants of a type in one group, where a line without a value repeats the one before. */
function constantsIn({
  group,
  name,
}: {
  group: SyntaxNode;
  name: string;
}): Constant[] {
  let last: Repeated = { isOfType: false, isCounted: false };
  let isSpelled = false;
  return group.children.flatMap((line): Constant[] => {
    // `_` skips a value.
    const names = line.children.filter(
      ({ field, text }) => field === "name" && text !== "_"
    );
    const type = fieldOf(line, "type");
    const values = fieldOf(line, "value")?.children;
    if (values === undefined) {
      return last.isOfType
        ? names.map(({ text }) => ({
            name: text,
            member: last.isCounted ? text : undefined,
          }))
        : [];
    }
    const all = line.children.filter(({ field }) => field === "name");
    const converted = values.map((value) => convertedTo({ value, name }));
    const isOfType =
      type?.text === name ||
      converted.some((value) => value !== undefined) ||
      // A value that no other has, as in `Invalid = ^Handle(0)`.
      (type === undefined &&
        values.some(
          ({ text }) => /^[\^+-]/.test(text) && text.startsWith(`${name}(`, 1)
        ));
    const held = values.map((value, index) => converted[index] ?? value);
    last = {
      isOfType,
      isCounted: held.every(({ text }) => /\biota\b/.test(text)),
    };
    if (!isOfType) {
      // The type stands on the first alone, so whether this one is of it cannot be told. One made of
      // others, such as `Latest = V2` or `All = Read | Write`, is no value of its own.
      return isSpelled && type === undefined && held.some(isString)
        ? names.map(({ text }) => ({
            name: text,
            member: undefined,
          }))
        : [];
    }
    isSpelled ||= held.some(isString);
    return names.map((called) => {
      const value = held[all.indexOf(called)];
      // An empty text says nothing in a diagram.
      const isEmpty = value !== undefined && /^(?:""|``)$/.test(value.text);
      return {
        name: called.text,
        same: value?.type === "identifier" ? value.text : undefined,
        member:
          value === undefined || isEmpty
            ? called.text
            : memberOf({ name: called.text, value }),
      };
    });
  });
}

function constantsOf({
  root,
  name,
}: {
  root: SyntaxNode;
  name: string;
}): Listed {
  const groups = root.children.filter(
    ({ type }) => type === "const_declaration"
  );
  if (
    groups.some(
      (group) => group.isBroken && constantsIn({ group, name }).length > 0
    )
  ) {
    return PARTLY;
  }
  const all = groups.flatMap((group) => constantsIn({ group, name }));
  const constants = all.filter(
    ({ same }) => !all.some((other) => other.name === same)
  );
  // The value of one can be written elsewhere, as in `Read Lock = unix.F_RDLCK`. Its name says as much,
  // unless the others go by their texts.
  const isSpelled = constants.some(
    ({ name: called, member = called }) => member !== called
  );
  return whole(
    constants.map(({ name: called, member }) =>
      isSpelled ? member : (member ?? called)
    )
  );
}

function elementsOf(node: SyntaxNode): SyntaxNode[] | undefined {
  const type = fieldOf(node, "type")?.type ?? "";
  return node.type === "composite_literal" &&
    /^(?:slice|array|implicit_length_array)_type$/.test(type)
    ? fieldOf(node, "body")?.children
    : undefined;
}

export const GO: Dialect = {
  variables: {
    const_spec: ["name"],
    short_var_declaration: ["left"],
    var_spec: ["name"],
  },
  others: {
    parameter_declaration: ["name"],
    range_clause: ["left"],
    receive_statement: ["left"],
    variadic_parameter_declaration: ["name"],
  },
  enumerations: {},
  functions: ["func_literal", "function_declaration", "method_declaration"],
  blocks: [
    "block",
    "communication_case",
    "default_case",
    "expression_case",
    "for_statement",
    "if_statement",
    "type_case",
  ],
  containers: {},
  openContainers: [],
  isAssignedAnew: false,
  elementsOf,
  constantsOf,
};
