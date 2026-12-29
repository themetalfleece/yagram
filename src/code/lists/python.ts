/** Lists of Python. */
import type { Dialect } from "./dialect.types.ts";
import { lastName } from "./expressions.ts";
import { type Listed, NONE, PARTLY, whole } from "./listed.ts";
import { isString, stringOf } from "./strings.ts";
import { ancestorsOf, fieldOf, nodesIn, type SyntaxNode } from "./syntax.ts";
import { isNumber, memberOf } from "./values.ts";

/** What a class can hold beside its members. */
const NO_MEMBERS = new Set([
  "class_definition",
  "decorated_definition",
  "function_definition",
  "pass_statement",
]);

/** What a member stands for. The first of a tuple is its value, and the rest says how it reads. */
function firstOf(value: SyntaxNode): SyntaxNode {
  const { type, children } = value;
  const [first] = children;
  const isLabelled =
    first !== undefined &&
    children.length > 1 &&
    /^(?:tuple|expression_list)$/.test(type) &&
    (stringOf(first) !== undefined || isNumber(first));
  return isLabelled ? first : value;
}

/** The members an assignment in a class makes, of which `A, B = "a", "b"` makes two. */
function membersOf({
  assignment,
  isLower,
}: {
  assignment: SyntaxNode;
  /** Whether `auto()` is the member's name in small letters, as in a `StrEnum`, and not a number. */
  isLower: boolean;
}): (string | undefined)[] {
  const left = fieldOf(assignment, "left");
  const right = fieldOf(assignment, "right");
  if (left === undefined || left.text.startsWith("_") || right === undefined) {
    // It says a type, or something of the class itself.
    return left?.type === "identifier" ? [] : [undefined];
  }
  const names = left.type === "pattern_list" ? left.children : [left];
  const values =
    left.type === "pattern_list" ? right.children : [firstOf(right)];
  if (
    names.length !== values.length ||
    names.some(({ type }) => type !== "identifier")
  ) {
    return [undefined];
  }
  return names.map(({ text }, index) => {
    const value = values[index];
    if (value !== undefined && /^(?:enum\.)?auto\(\)$/.test(value.text)) {
      return isLower ? text.toLowerCase() : text;
    }
    return memberOf({ name: text, value });
  });
}

/** What a class goes on from, as it is written. */
function basesOf(node: SyntaxNode): string[] {
  return (fieldOf(node, "superclasses")?.children ?? []).map(
    ({ text }) => text
  );
}

/** What a file takes from the library that `StrEnum` came with, or from its copy for older ones. */
const FROM_ENUM =
  /\bfrom\s+(?:enum|backports\.strenum)\s+import\s+(?:\([^)]*\)|.*)/g;

/**
 * What `auto()` is in a class: the member's name in small letters in the `StrEnum` of Python, and a
 * number in most. A project's own base, or another library's, can say otherwise.
 */
function autoIn(node: SyntaxNode): "lower" | "number" | "unknown" {
  const root = [...ancestorsOf(node)].at(-1);
  const classes = (root === undefined ? [] : nodesIn(root)).filter(
    ({ type }) => type === "class_definition"
  );

  /** Whether a class, or one of this file that it goes on from, says itself what `auto()` is. */
  function saysItself(one: SyntaxNode, seen: SyntaxNode[] = []): boolean {
    const bases = basesOf(one);
    return (
      /\bdef _generate_next_value_\b/.test(fieldOf(one, "body")?.text ?? "") ||
      classes.some(
        (other) =>
          !seen.includes(other) &&
          bases.includes(fieldOf(other, "name")?.text ?? "") &&
          saysItself(other, [...seen, one])
      )
    );
  }

  if (saysItself(node)) {
    return "unknown";
  }
  const named = basesOf(node).find((base) => /StrEnum$/.test(base));
  if (named === undefined) {
    return "number";
  }
  const isOfPython =
    named === "enum.StrEnum" ||
    (named === "StrEnum" &&
      (root?.text.match(FROM_ENUM) ?? []).some((taken) =>
        /\bStrEnum\b|\*/.test(taken)
      ));
  return isOfPython ? "lower" : "unknown";
}

/** Whether a class goes on from one before it in the file that has members too. */
function hasMembersFrom(node: SyntaxNode): boolean {
  const names = basesOf(node);
  const root = [...ancestorsOf(node)].at(-1);
  if (names.length === 0 || root === undefined) {
    return false;
  }
  const all = nodesIn(root);
  return all
    .slice(0, all.indexOf(node))
    .some(
      (other) =>
        other.type === "class_definition" &&
        names.includes(fieldOf(other, "name")?.text ?? "") &&
        readClass(other) !== NONE
    );
}

/** Whether a class is of fields, some of which have a value: `a: str` beside `b: int = 2`. */
function hasFields(node: SyntaxNode): boolean {
  const typed = (fieldOf(node, "body")?.children ?? [])
    .flatMap(({ children: [said] }) => (said === undefined ? [] : [said]))
    .filter(
      (said) =>
        said.type === "assignment" && fieldOf(said, "type") !== undefined
    );
  const given = typed.filter((said) => fieldOf(said, "right") !== undefined);
  return given.length > 0 && given.length < typed.length;
}

/** The members of an enum, or the constants of any class. */
function readClass(node: SyntaxNode): Listed {
  const isAuto = /\bauto\(\)/.test(fieldOf(node, "body")?.text ?? "");
  const auto = isAuto ? autoIn(node) : "number";
  if (auto === "unknown") {
    return PARTLY;
  }
  const members = (fieldOf(node, "body")?.children ?? []).flatMap(
    (statement): (string | undefined)[] => {
      if (NO_MEMBERS.has(statement.type)) {
        return [];
      }
      const [said] = statement.children;
      if (statement.type !== "expression_statement" || said === undefined) {
        // One under a condition may be there or not.
        return [undefined];
      }
      if (said.type === "assignment") {
        return membersOf({ assignment: said, isLower: auto === "lower" });
      }
      // What the class is for, and `...`.
      return /^(?:concatenated_string|ellipsis|string)$/.test(said.type)
        ? []
        : [undefined];
    }
  );
  const listed = whole(members);
  // Tuples that begin alike, such as models by their maker, are told apart by what comes after.
  const isMerged =
    /=\s*\(/.test(fieldOf(node, "body")?.text ?? "") &&
    new Set(members).size < members.length;
  return listed !== NONE &&
    (isMerged || hasMembersFrom(node) || hasFields(node))
    ? PARTLY
    : listed;
}

/** Whether these are pairs of a name and how it reads, as the choices of Django are. */
function areLabelled(items: SyntaxNode[]): boolean {
  return (
    items.length > 0 &&
    items.every(({ type, children: [name, label, ...more] }) => {
      const isPair =
        type === "tuple" && label !== undefined && more.length === 0;
      return (
        isPair &&
        name !== undefined &&
        isString(name) &&
        // A label can be translated: `_("Open")`.
        (isString(label) || label.type === "call")
      );
    })
  );
}

/** The names an enum of a database is given, which has a name of its own: `Enum("a", name="s")`. */
function givenToEnum({
  children: [called, given],
}: SyntaxNode): SyntaxNode[] | undefined {
  const all = given?.type === "argument_list" ? given.children : [];
  const options = all.filter(({ type }) => type === "keyword_argument");
  const names = all.filter((each) => !options.includes(each));
  return /^(?:Enum|ENUM)$/.test(lastName(called)) &&
    options.some((option) => fieldOf(option, "name")?.text === "name") &&
    names.length > 0 &&
    names.every(isString)
    ? names
    : undefined;
}

function elementsOf(node: SyntaxNode): SyntaxNode[] | undefined {
  const { type, children } = node;
  if (/^(?:expression_list|list|set|tuple)$/.test(type)) {
    return areLabelled(children)
      ? children.flatMap((pair) => pair.children.slice(0, 1))
      : children;
  }
  if (type === "call") {
    return givenToEnum(node);
  }
  if (type === "type") {
    // `type State = Literal["open"]` reads what is on the right as a type.
    const [inner] = children;
    return inner === undefined ? undefined : elementsOf(inner);
  }
  const [called, ...held] = children;
  if (lastName(called) !== "Literal") {
    return undefined;
  }
  if (type === "subscript") {
    return held;
  }
  return type === "generic_type"
    ? held
        .flatMap((given) => given.children)
        .map((each) => each.children[0] ?? each)
    : undefined;
}

function readOther({ type, children }: SyntaxNode): Listed | undefined {
  if (type === "assignment") {
    // Two assignments at once give both the same list, which either can change.
    return PARTLY;
  }
  // `STATES = "open",` is a tuple of one.
  return type === "expression_list" && children.length === 1
    ? whole(children.map(stringOf))
    : undefined;
}

export const PYTHON: Dialect = {
  variables: { assignment: ["left"], type_alias_statement: ["left"] },
  others: {
    aliased_import: ["alias"],
    default_parameter: ["name"],
    for_in_clause: ["left"],
    for_statement: ["left"],
    function_definition: ["name"],
    import_from_statement: ["name"],
    import_statement: ["name"],
    lambda_parameters: [""],
    named_expression: ["name"],
    parameters: [""],
    as_pattern: ["alias"],
    typed_default_parameter: ["name"],
  },
  enumerations: { class_definition: readClass },
  functions: [
    "dictionary_comprehension",
    "function_definition",
    "generator_expression",
    "lambda",
    "list_comprehension",
    "set_comprehension",
  ],
  blocks: [],
  containers: { class_definition: "name" },
  openContainers: [],
  isAssignedAnew: true,
  elementsOf,
  readOther,
};
