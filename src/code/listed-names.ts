/**
 * Reads the names of a list out of code: the strings of an array or a union, or the members of an
 * enum. A language with a grammar is read by its syntax tree, and any other by its text. A list that
 * can be read only in part, since the rest is built or spread from elsewhere, is a problem: half a
 * list would let a diagram pass that lacks the other half.
 */
import { isChangedAt } from "./lists/changes.ts";
import {
  type Component,
  isComponent,
  splitComponent,
} from "./lists/components.ts";
import type { Dialect } from "./lists/dialect.types.ts";
import {
  dialectOf,
  MARKUP_FILE,
  parse,
  SCRIPT_FILE,
} from "./lists/grammars.ts";
import { type Listed, NONE, PARTLY } from "./lists/listed.ts";
import { isMigratedIn, readSql } from "./lists/sql.ts";
import { isString } from "./lists/strings.ts";
import { nodesIn, plainName } from "./lists/syntax.ts";
import { readText } from "./lists/text.ts";
import { readTree } from "./lists/tree.ts";

/** Whether what a component shows changes a list of its script. */
function isChangedInMarkup({
  component: { expressions, written },
  dialect,
  name,
}: {
  component: Component;
  dialect: Dialect;
  name: string;
}): boolean {
  return (
    written.some((target) => /^[$\w]+/.exec(target.trim())?.[0] === name) ||
    expressions
      .filter((expression) => expression.includes(name))
      .some((text) =>
        nodesIn(parse({ file: MARKUP_FILE, text })).some(
          (node) =>
            node.children.length === 0 &&
            plainName(node.text) === name &&
            isChangedAt({ name: node, dialect })
        )
      )
  );
}

/** The SQL a file may hold. A migration can be code, and has it in its strings. */
function sqlIn({ file, text }: { file: string; text: string }): string {
  if (isComponent(file) || dialectOf(file) === undefined) {
    return text;
  }
  return nodesIn(parse({ file, text }))
    .filter((node) => isString(node) || node.type === "heredoc_body")
    .map((node) =>
      node.text.replace(/^\w*(?:"""|'''|["'`])|(?:"""|'''|["'`])$/g, "")
    )
    .join(";\n");
}

/** Whether a migration, of SQL or of code, makes this enum. */
export function isMadeInSql(options: {
  file: string;
  text: string;
  list: string;
}): boolean {
  return readSql({ text: sqlIn(options), list: options.list }) !== NONE;
}

/** An enum of SQLAlchemy as it is made: `kind = ENUM("a", name="order_kind")`. */
const DATABASE_ENUM =
  /(?:\b(\w+)\s*(?::[^=\n]+)?=\s*)?\b(?:\w+\.)*enum\(((?:[^()]|\([^()]*\))*)\)/gi;

/** The enums of SQLAlchemy in a file: the variable, the database's name and the strings of each. */
function databaseEnumsIn(text: string) {
  return [...text.matchAll(DATABASE_ENUM)].flatMap(
    ({ 0: written, 1: variable, 2: given = "", index }) => {
      const name = /\bname\s*=\s*["'](\w+)["']/.exec(given)?.[1];
      const strings = [
        ...given.matchAll(/(?<!=\s*)(["'])([^"'\n]+)\1/g),
      ].flatMap(([, , string]) => string ?? []);
      const isMade =
        /^\s*\.create\(/.test(text.slice(index + written.length)) ||
        (variable !== undefined &&
          new RegExp(`\\b${variable}\\.create\\(`).test(text));
      // `*options` gives it what is listed somewhere else.
      const isSpread = /(?:^|,)\s*\*/.test(given);
      return name === undefined
        ? []
        : [{ variable, name, strings, isMade, isSpread }];
    }
  );
}

/** Whether a migration gives an enum of SQLAlchemy other values than these. */
function isMadeAnew({
  text,
  name,
  names,
}: {
  text: string;
  name: string;
  names: string[];
}): boolean {
  const known = names.toSorted().join("\n");
  const enums = databaseEnumsIn(text).filter((each) => each.name === name);
  const sets = new Set(
    enums.map(({ strings }) => strings.toSorted().join("\n"))
  );
  return (
    // The old one and the new one, for a column that goes from one to the other.
    sets.size > 1 ||
    enums.some(
      ({ strings, isMade, isSpread }) =>
        isSpread ||
        strings.some((string) => !names.includes(string)) ||
        (isMade && strings.toSorted().join("\n") !== known)
    )
  );
}

/** What the database calls an enum that SQLAlchemy makes. */
export function databaseNameOf({
  text,
  list,
}: {
  text: string;
  list: string;
}): string | undefined {
  return databaseEnumsIn(text).find(({ variable, name }) =>
    [variable, name].includes(list)
  )?.name;
}

/** Whether a migration, of SQL or of code, changes an enum that another one made with these names. */
export function isMigrated({
  file,
  text,
  list,
  names,
}: {
  file: string;
  text: string;
  list: string;
  names: string[];
}): boolean {
  // SQL takes a name in any case, and with quotes around what it stands in too.
  const own = list.split(".").at(-1) ?? list;
  if (!text.toLowerCase().includes(own.toLowerCase())) {
    return false;
  }
  if (isComponent(file) || dialectOf(file) === undefined) {
    return isMigratedIn({ text, list });
  }
  // `add_enum_value :state, "sent"` of Rails, and `sync_enum_values(enum_name="state")` of Alembic.
  const isCalled = new RegExp(
    `\\b(?:(?:add|alter|change|rename|sync)_?enum\\w*|(?:add|rename)TypeValue)\\b[^;]{0,120}?["':]${RegExp.escape(own)}\\b`,
    "i"
  ).test(text);
  // A statement can be put together of several strings, with quotes in them.
  const joined = text
    .replace(/(["'`])\s*(?:[+\\]\s*)?\1/g, "")
    .replace(/\\(["'`])/g, "$1");
  return (
    isCalled ||
    isMadeAnew({ text, name: own, names }) ||
    [sqlIn({ file, text }), joined].some((sql) =>
      isMigratedIn({ text: sql, list })
    )
  );
}

/** The names of the list called `list`, which can say what it is in: `Order.Status`. */
export function namesListed({
  file,
  text,
  list,
}: {
  /** Its ending says which language the text is of, whose grammar must be loaded. */
  file: string;
  text: string;
  list: string;
}): Listed {
  const component = isComponent(file)
    ? splitComponent({ file, text })
    : undefined;
  const scriptFile = component?.hasTags === true ? MARKUP_FILE : SCRIPT_FILE;
  const codeFile = component === undefined ? file : scriptFile;
  const dialect = dialectOf(codeFile);
  if (dialect === undefined) {
    const listed = readText({ text, list: plainName(list) });
    return listed === NONE ? readSql({ text, list }) : listed;
  }
  const root = parse({ file: codeFile, text: component?.script ?? text });
  const listed = readTree({ root, dialect, list });
  if (listed === NONE) {
    return readSql({ text: sqlIn({ file, text }), list });
  }
  const isChanged =
    component !== undefined &&
    "names" in listed &&
    isChangedInMarkup({ component, dialect, name: list });
  return isChanged ? PARTLY : listed;
}
