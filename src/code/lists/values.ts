/** Reads the list a variable is given. */
import { isCombining, isKeeping } from "./call-names.ts";
import type { Dialect } from "./dialect.types.ts";
import { type Call, callOf, isMember, unwrapped } from "./expressions.ts";
import { type Listed, NONE, PARTLY, whole } from "./listed.ts";
import { isString, stringOf } from "./strings.ts";
import { nodesIn, type SyntaxNode } from "./syntax.ts";

/** Values that can be no list: a number, a function, a class. */
const PLAIN =
  /^(?:(?:\w+_)?(?:boolean|char|character|false|float|integer|int|nil|none|null|number|real|true|undefined)(?:_literal)?|\w*lambda\w*|anonymous_function|arrow_function|class|closure_expression|func_literal|function_expression)$/;

/** What can stand in a sum of numbers and flags: `1 << 0`, `Read | Write`. */
const COUNTED =
  /^(?:(?:\w+_)?(?:float|identifier|integer|int|number|iota)(?:_literal)?|iota|\w*(?:binary|parenthesized|unary)_(?:expression|operator)|binary|unary|name)$/;

/** Whether a value is a number, or numbers and flags together. A name by itself can be anything. */
export function isNumber(value: SyntaxNode): boolean {
  return (
    !/^(?:identifier|name)$/.test(unwrapped(value).type) &&
    nodesIn(value).every(({ type }) => COUNTED.test(type))
  );
}

/** A member of an enum: the string it stands for, or its name where that is a number or nothing. */
export function memberOf({
  name,
  value,
}: {
  name: string | undefined;
  value: SyntaxNode | undefined;
}): string | undefined {
  // A number says less than the name does. Anything else cannot be told from here.
  return value === undefined || isNumber(value)
    ? name
    : stringOf(unwrapped(value));
}

/** Whether something handed to a call beside a list may hold more of it. An option may not. */
function isMore(given: SyntaxNode): boolean {
  const value = unwrapped(given);
  return (
    /^(?:constant|identifier|name|variable_name|\w*(?:spread|splat|unpacking)\w*)$/.test(
      value.type
    ) ||
    isMember(value) ||
    callOf(value) !== undefined
  );
}

function readCall({
  call: { callee, name, receiver, given, hasBody },
  dialect,
}: {
  call: Call;
  dialect: Dialect;
}): Listed {
  if (hasBody) {
    return PARTLY;
  }
  const on = receiver === undefined ? undefined : unwrapped(receiver);
  if (on !== undefined && dialect.elementsOf(on) !== undefined) {
    return dialect.keeping?.test(name) === true
      ? readValue({ value: on, dialect })
      : PARTLY;
  }
  if (on !== undefined && callOf(on) !== undefined) {
    // What a schema or a column is told after its list, as in `.optional()`.
    const listed = readValue({ value: on, dialect });
    if ("names" in listed) {
      return isKeeping(name) ? listed : PARTLY;
    }
  }
  if (dialect.listCalls?.test(callee) === true) {
    const names = given.map((each) => stringOf(unwrapped(each)));
    if (names.length > 0 && names.every((each) => each !== undefined)) {
      return whole(names);
    }
  }
  if (isCombining({ name, callee })) {
    return PARTLY;
  }
  // A name of its own can come before the list.
  const [first, second] = given;
  const isNamed = first !== undefined && isString(unwrapped(first));
  const list = isNamed ? second : first;
  if (list === undefined) {
    return PARTLY;
  }
  const value = unwrapped(list);
  const isList =
    dialect.elementsOf(value) !== undefined || callOf(value) !== undefined;
  const others = given.slice(given.indexOf(list) + 1);
  const hasMore = others.some(
    (each) => isMore(each) || dialect.elementsOf(unwrapped(each)) !== undefined
  );
  if (!isList || hasMore) {
    return PARTLY;
  }
  const listed = readValue({ value, dialect });
  return "names" in listed ? listed : PARTLY;
}

/** The names a value spells out, or why it cannot be read whole. */
export function readValue({
  value: given,
  dialect,
}: {
  value: SyntaxNode;
  dialect: Dialect;
}): Listed {
  if (given.isBroken) {
    return PARTLY;
  }
  const other = dialect.readOther?.(given);
  if (other !== undefined) {
    return other;
  }
  const value = unwrapped(given);
  if (PLAIN.test(value.type) || isString(value)) {
    return NONE;
  }
  const elements = dialect.elementsOf(value);
  if (elements !== undefined) {
    return whole(elements.map((element) => stringOf(unwrapped(element))));
  }
  const call = callOf(value);
  return call === undefined ? PARTLY : readCall({ call, dialect });
}
