/** Lists of Ruby. */
import type { Dialect } from "./dialect.types.ts";
import { callOf } from "./expressions.ts";
import { type Listed, NONE, PARTLY, SEVERAL, whole } from "./listed.ts";
import { isString, stringOf } from "./strings.ts";
import { fieldOf, nodesIn, type SyntaxNode } from "./syntax.ts";
import { memberOf } from "./values.ts";

/** What Rails can be told of an enum beside its members. */
const OPTIONS =
  /^_?(?:default|instance_methods|prefix|scopes|suffix|validate)$/;

function elementsOf({ type, children }: SyntaxNode): SyntaxNode[] | undefined {
  return /^(?:array|string_array|symbol_array)$/.test(type)
    ? children
    : undefined;
}

function keyOf(pair: SyntaxNode): string {
  const key = fieldOf(pair, "key");
  return key === undefined ? "" : (stringOf(key) ?? key.text);
}

/** Whether a pair is told of an enum. A number is what the database holds for a member. */
function isOption(pair: SyntaxNode): boolean {
  return (
    OPTIONS.test(keyOf(pair)) && fieldOf(pair, "value")?.type !== "integer"
  );
}

/** What an enum is given, without the calls that leave its names as they are. */
function withoutKeeping(given: SyntaxNode): SyntaxNode {
  const receiver = fieldOf(given, "receiver");
  const isKept =
    receiver !== undefined &&
    /\.(?:freeze|index_by\(&:itself\)|index_with\(&:to_s\))$/.test(
      given.text.slice(receiver.text.length).trimEnd()
    );
  return isKept ? withoutKeeping(receiver) : given;
}

/** The members of an enum of Rails: an array, or a hash of what the database holds for each. */
function membersIn(given: SyntaxNode[]): Listed {
  const [value] = given;
  const first = value === undefined ? undefined : withoutKeeping(value);
  const elements = first === undefined ? undefined : elementsOf(first);
  if (elements !== undefined) {
    return whole(elements.map(stringOf));
  }
  const pairs =
    first?.type === "hash"
      ? first.children
      : given.filter((each) => !isOption(each));
  return whole(
    pairs.map((pair) =>
      pair.type === "pair"
        ? memberOf({ name: keyOf(pair), value: fieldOf(pair, "value") })
        : undefined
    )
  );
}

/** An enum of a model of Rails, by its column: `enum :status, { open: 0 }`, or `enum status: [...]`. */
function constantsOf({
  root,
  name,
}: {
  root: SyntaxNode;
  name: string;
}): Listed {
  const found = nodesIn(root).flatMap((node): Listed[] => {
    const call = callOf(node);
    if (call?.callee !== "enum") {
      return [];
    }
    const [first, ...rest] = call.given;
    if (first !== undefined && isString(first)) {
      return stringOf(first) === name ? [membersIn(rest)] : [];
    }
    const pairs = call.given.flatMap((each) =>
      each.type === "hash" ? each.children : [each]
    );
    const own = pairs.find(
      (each) => each.type === "pair" && keyOf(each) === name
    );
    const value = own === undefined ? undefined : fieldOf(own, "value");
    return value === undefined ? [] : [membersIn([value])];
  });
  const [only = NONE, ...others] = found;
  if (others.length > 0) {
    return SEVERAL;
  }
  return found.length > 0 && only === NONE ? PARTLY : only;
}

export const RUBY: Dialect = {
  variables: {},
  others: {
    block_parameters: [""],
    exception_variable: [""],
    for: ["pattern"],
    keyword_parameter: ["name"],
    lambda_parameters: [""],
    method_parameters: [""],
    optional_parameter: ["name"],
  },
  enumerations: {},
  functions: ["block", "do_block", "lambda", "method", "singleton_method"],
  blocks: [],
  containers: { class: "name", module: "name" },
  openContainers: ["class", "module"],
  isAssignedAnew: true,
  elementsOf,
  constantsOf,
  keeping: /^(?:freeze|to_a|to_set)$/,
  // It adds to the list itself here, and makes another one elsewhere.
  changing:
    /^(?:concat|merge|subtract|(?!freeze|reverse|rotate|shuffle|sort|uniq)\w+!)$/,
};
