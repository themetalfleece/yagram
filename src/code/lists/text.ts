/**
 * Reads the names of a list out of the text of a language that no grammar here reads, such as
 * Kotlin, Swift, Dart, Scala, Elixir, Prisma, GraphQL and Protobuf. It knows what their lists have in
 * common, and refuses what it is not sure of.
 */
import { bracketAt } from "../brackets.ts";
import { STRING, withoutComments } from "../comments.ts";
import { CHANGING, isCombining, isKeeping } from "./call-names.ts";
import { type Listed, NONE, PARTLY, SEVERAL, whole } from "./listed.ts";

/** What a text that is one string and nothing else says. */
function stringOf(text: string): string | undefined {
  const isString = new RegExp(`^(?:${STRING.source})$`).test(text);
  const said = text.slice(1, -1);
  return !isString ||
    said === "" ||
    said.includes("\\") ||
    /[$#]\{|\$[A-Za-z_]/.test(said)
    ? undefined
    : said;
}

/** The strings between a list's brackets, which must hold nothing else. */
function stringsIn(inside: string): Listed {
  const items: string[] = [];
  let rest = inside.trim();
  while (rest !== "") {
    const item = new RegExp(
      `^(:?(?:${STRING.source})|:\\w+)\\s*(?:,\\s*|$)`
    ).exec(rest);
    if (item === null) {
      return PARTLY;
    }
    items.push(item[1] ?? "");
    rest = rest.slice(item[0].length);
  }
  // An atom of Elixir says its name.
  return whole(
    items.map((item) =>
      /^:\w/.test(item) ? item.slice(1) : stringOf(item.replace(/^:/, ""))
    )
  );
}

/** A union of strings, up to where it ends. */
function unionIn(text: string): Listed {
  const item = new RegExp(`^\\s*\\|?\\s*(${STRING.source})`);
  const names: (string | undefined)[] = [];
  let rest = text;
  for (;;) {
    const found = item.exec(rest);
    if (found === null) {
      return PARTLY;
    }
    names.push(stringOf(found[1] ?? ""));
    rest = rest.slice(found[0].length);
    if (!/^\s*\|/.test(rest)) {
      return /^\s*[&[.]/.test(rest) ? PARTLY : whole(names);
    }
  }
}

/**
 * The members of an enum without what stands in brackets by them, however deep: their arguments and
 * bodies, and what is said of them, as in `@Deprecated("...")`.
 */
function withoutBrackets(code: string): string {
  const string = new RegExp(STRING.source, "y");
  let flat = "";
  for (let index = 0; index < code.length; ) {
    string.lastIndex = index;
    const text = string.exec(code)?.[0];
    const letter = code[index] ?? "";
    const bracket =
      text === undefined && /[({]/.test(letter)
        ? bracketAt(code.slice(index))
        : undefined;
    if (bracket === undefined) {
      flat += text ?? letter;
      index += (text ?? letter).length;
    } else {
      index += bracket.inside.length + 2;
    }
  }
  return flat;
}

/** A member of an enum: the string it stands for, or else its name. */
function memberOf(member: string): string | undefined {
  const [, name = "", value] = /^([^=]*?)\s*(?:=\s*(.*))?$/s.exec(member) ?? [];
  const called = /^\w+$/.test(name) ? name : stringOf(name);
  // A number, or flags together, says less than the name does. Anything else cannot be told from here.
  return value === undefined ||
    /^(?:-?\d[\w\s<|]*|\w+(?:\s*\|\s*\w+)+)$/.test(value)
    ? called
    : stringOf(value);
}

/** What a list can be reached through: `self.`, `Self.`, `Store.`, `this@Store.`, `store?.`. */
const OF_WHAT = "(?:[\\w@]+[?!]*\\.)*";

/** The members of an enum whose every one is a `case`, as in Swift, beside its methods. */
function casesIn(flat: string): Listed {
  const cases = flat.matchAll(
    /(?<=^|[;\n])\s*(?:indirect\s+)?case\s+([^;\n]*(?:,\s*\n[^;\n]*)*)/g
  );
  return whole(
    [...cases].flatMap(([, members = ""]) =>
      members
        .split(",")
        // In Scala it says which class it is of.
        .map((member) => memberOf(member.replace(/\sextends\s.*$/s, "").trim()))
    )
  );
}

function membersIn(body: string): Listed {
  const all = withoutBrackets(body)
    // What Protobuf says of the whole, and of a member after its number.
    .replace(/(?<=^|[;\n])\s*(?:option|reserved)\s[^;{}]*;/g, "")
    .replace(/[ \t]*\[[^\]\n]*\](?=\s*;)/g, "")
    // What Prisma, GraphQL and the like say of a member, or of the whole.
    .replace(
      new RegExp(`(${STRING.source})|@@?[\\w.]+`, "g"),
      (_, string: string | undefined) => string ?? ""
    )
    // A description of GraphQL, before the member it is of.
    .replace(
      new RegExp(`(?<=(?:^|[\\n,])\\s*)(?:${STRING.source})(?=\\s+\\w)`, "g"),
      ""
    )
    .replace(/=\s+/g, "= ");
  if (/(?:^|[;\n])\s*(?:indirect\s+)?case\s/.test(all)) {
    return casesIn(all);
  }
  // In Kotlin and Dart a semicolon ends the members, and fields and methods follow.
  const [first = ""] =
    new RegExp(`^(?:${STRING.source}|[^;])*`).exec(all) ?? [];
  // A single one can be told only by the method, or the field with a type, after it.
  const isSingle =
    /^\s*\w+\s*$/.test(first) &&
    /[({]|\w[ \t]+\w/.test(body.slice(body.indexOf(";")));
  const hasCommas = first
    .replace(new RegExp(STRING.source, "g"), "")
    .includes(",");
  const flat = hasCommas || isSingle ? first : all;
  const members = flat.match(new RegExp(`(?:${STRING.source}|[^,;\\n])+`, "g"));
  return whole(
    (members ?? [])
      .map((member) => member.trim())
      .filter((member) => member !== "")
      .map(memberOf)
  );
}

/** What may stand between the `=` and a list: a call, with a name of its own before the list. */
const LEADS_IN = new RegExp(
  `^\\s*(?:\\w+(?:\\s*\\.\\s*\\w+)*(?:<[^>\\n]*>)?\\(\\s*(?:(?:${STRING.source})\\s*,\\s*)?)*(?:(?:List|Set)\\.of(?=\\()|Arrays\\.asList(?=\\()|(?:array|list|set|mutableList|mutableSet)Of(?:<\\w+>)?(?=\\())?\\s*(?=[[({])`
);

/** Whether one of the calls that lead to a list makes another of it: `BASE.concat(["a"])`. */
function isCombined(lead: string): boolean {
  return [...lead.matchAll(/((?:\w+\s*\.\s*)*(\w+))\s*(?:<[^>\n]*>)?\(/g)].some(
    ([, callee = "", name = ""]) => isCombining({ name, callee })
  );
}

/** Another list or a name after the list, in the same call. An option has a value: `max=5`. */
const GOES_ON =
  /^\s*,\s*(?!(?:true|false|null|nil)\b)(?:\.\.\.|[[*]|[A-Za-z_$][\w.$]*(?!\s*[=:]|[\w.$]))/;

/** Whether what follows a list leaves it as it is. */
function isLeftAlone({
  after,
  isInCall,
}: {
  after: string;
  /** Whether the list was handed to a call, whose result has methods of its own. */
  isInCall: boolean;
}): boolean {
  if (isInCall && GOES_ON.test(after)) {
    return false;
  }
  let rest = after;
  for (;;) {
    rest = rest.replace(/^(?:\s*\))*/, "");
    if (/^\s*[+|]|^[ \t]*[-&[]/.test(rest)) {
      return false;
    }
    const call = /^\s*\.\s*(\w+)\s*(?=\()/.exec(rest);
    if (call === null) {
      // A word between two lists makes another of them in Kotlin and Scala: `union setOf("a")`.
      return !/^\s*\.|^[ \t]+(?!as\b)\w+[ \t]+[\w([{]/.test(rest);
    }
    if (!isInCall || !isKeeping(call[1] ?? "")) {
      return false;
    }
    rest = bracketAt(rest.slice(call[0].length))?.after ?? "";
  }
}

function listAt(text: string): Listed {
  const [listed = "", words = ""] =
    /^\s*~w[[({|/<]([^\])}|/>]*)[\])}|/>]a?/.exec(text) ?? [];
  if (words.trim() !== "") {
    const after = text.slice(listed.length);
    return isLeftAlone({ after, isInCall: false })
      ? { names: words.trim().split(/\s+/) }
      : PARTLY;
  }
  const lead = LEADS_IN.exec(text);
  const bracket =
    lead === null ? undefined : bracketAt(text.slice(lead[0].length));
  if (bracket === undefined) {
    // It lists something when a string or a list comes before the statement ends.
    return /^[^;\n]*["'`[]/.test(text) || /^\s*[\w.]+\(\s*[\w.]+/.test(text)
      ? PARTLY
      : NONE;
  }
  const before = lead?.[0] ?? "";
  const isInCall = before.includes("(");
  return !isCombined(before) && isLeftAlone({ after: bracket.after, isInCall })
    ? stringsIn(bracket.inside)
    : PARTLY;
}

/**
 * What a header says up to a bracket: on its line, and on the next ones where a clause goes on, as in
 * a list of interfaces.
 */
const HEADER =
  /^(?:[^\n(){};=]|(?<=(?:,|\b(?:extends|implements))[ \t]*)\n|\n(?=\s*(?:[:,{]|(?:extends|implements|where|with)\b)))*/;

/** The body after the name of a class, or the like: in brackets, or indented under it. */
function bodyOf({
  code,
  indentation,
}: {
  code: string;
  indentation: string;
}): string {
  let rest = code;
  for (;;) {
    rest = rest.replace(HEADER, "");
    const bracket = /^[({]/.test(rest) ? bracketAt(rest) : undefined;
    if (bracket === undefined) {
      break;
    }
    if (rest.startsWith("{")) {
      return bracket.inside;
    }
    // What it is made with, or the classes it is of.
    rest = bracket.after;
  }
  const isUnder = new RegExp(`^(?:${indentation}[ \\t]|[ \\t]*$)`);
  const lines = rest.split("\n").slice(1);
  const end = lines.findIndex((line) => !isUnder.test(line));
  return lines.slice(0, end === -1 ? undefined : end).join("\n");
}

/** What stands in the classes, or the like, of this name, which can be continued in another place. */
function codeIn({ code, name }: { code: string; name: string }): string {
  const outer = new RegExp(
    `^([ \\t]*)(?:[\\w@()]+[ \\t]+)*(?:actor|class|enum|extension|interface|message|object|protocol|struct|trait)\\s+${name}\\b`,
    "gm"
  );
  return [...code.matchAll(outer)]
    .map(({ 0: head, 1: indentation = "", index }) =>
      bodyOf({ code: code.slice(index + head.length), indentation })
    )
    .join("\n");
}

/** How far in a place of the code is, by the brackets that are open there and its indentation. */
function depthAt({ code, index }: { code: string; index: number }): number {
  const before = code
    .slice(0, index)
    .replace(new RegExp(STRING.source, "g"), "");
  const opened = before.split("{").length - before.split("}").length;
  const line = code.slice(code.lastIndexOf("\n", index - 1) + 1);
  // Any brackets say more than how the lines stand.
  return opened * 1000 + (/^[ \t]*/.exec(line)?.[0].length ?? 0);
}

/** The one of several of a name that is the least far in, since one in an inner class is another's. */
function outermost<Found extends RegExpExecArray>({
  code,
  found,
}: {
  code: string;
  found: Found[];
}): Found | "several" | undefined {
  if (found.length < 2) {
    return found[0];
  }
  const depths = found.map(({ index }) => depthAt({ code, index }));
  const least = Math.min(...depths);
  return depths.indexOf(least) === depths.lastIndexOf(least)
    ? found[depths.indexOf(least)]
    : "several";
}

/** An enum of Scala whose members stand under it: `enum Color:`. */
function indentedEnum({ code, name }: { code: string; name: string }): Listed {
  const enums = code.matchAll(
    new RegExp(
      `^([ \\t]*)(?:\\w+[ \\t]+)*enum[ \\t]+${name}\\b[^\\n{}=]*:[ \\t]*$(?=\\s*case\\b)`,
      "gm"
    )
  );
  const found = outermost({ code, found: [...enums] });
  if (found === undefined || found === "several") {
    return found === undefined ? NONE : SEVERAL;
  }
  const [head, indentation = ""] = found;
  return casesIn(
    withoutBrackets(
      bodyOf({ code: code.slice(found.index + head.length), indentation })
    )
  );
}

/** An enum by its name. */
function enumerationOf({ code, name }: { code: string; name: string }): Listed {
  // First, since a bracket further down would be taken for the enum's own.
  const indented = indentedEnum({ code, name });
  if (indented !== NONE) {
    return indented;
  }
  const enums = [
    ...code.matchAll(
      new RegExp(
        `\\benum\\s+(?:class\\s+)?${name}\\b(?:\\s+(?:internal|private)\\s+constructor)?(?:[ \\t]*@\\w+)?(?:\\s*\\((?:[^()]|\\((?:[^()]|\\([^()]*\\))*\\))*\\))?[^{;=()]*(?=\\{)`,
        "g"
      )
    ),
  ];
  const enumeration = outermost({ code, found: enums });
  if (enumeration === "several") {
    return SEVERAL;
  }
  if (enumeration === undefined) {
    return NONE;
  }
  const body = code.slice(enumeration.index + enumeration[0].length);
  return membersIn(bracketAt(body)?.inside ?? "");
}

/** What makes a list one that can be replaced: a `var`, or in Dart its type alone. */
const CAN_CHANGE =
  /\b(?:let|var)\s|^[ \t]*(?:(?:late|static)[ \t]+)*(?:Iterable|List|Set)\b/;

/** What a statement can stand after on its line: `if (a) `, `{ `, `result -> `, `() => `, `else `. */
const LEAD = "(?:[){;:]|->|=>|\\bin|\\belse)";

/** The code with each of its strings empty, so that what one says is not taken for code. */
function withoutStrings(code: string): string {
  return code.replace(new RegExp(STRING.source, "g"), '""');
}

/** Whether a list is given anew further in, as under a flag or in a method of its class. */
function isGivenInside({
  code,
  name,
  made,
}: {
  code: string;
  name: string;
  /** Where the list is made. */
  made: RegExpExecArray | undefined;
}): boolean {
  const start = code.lastIndexOf("\n", (made?.index ?? 0) - 1) + 1;
  const canChange =
    made !== undefined && CAN_CHANGE.test(code.slice(start, made.index));
  const given = withoutStrings(code).matchAll(
    new RegExp(
      `(?:^[ \\t]+|^[^\\n]*?(${LEAD})[ \\t]*)${OF_WHAT}${name}[ \\t]*=(?![=>])[ \\t]*(?!${name}[ \\t]*[,)]?[ \\t]*$)([^\\n]*)`,
      "gm"
    )
  );
  return [...given].some(({ 1: lead = "", 2: value = "" }) => {
    // With a comma after it, it is what a call is given by that name, but for a function of one line.
    const isArgument = /^\W?$/.test(lead) && value.trimEnd().endsWith(",");
    return (
      (canChange && !isArgument) ||
      new RegExp(
        `(?<!\\w|(?<!\\.\\.|\\b(?:[sS]elf|this|[A-Z]\\w*))\\.)${name}\\b`
      ).test(value)
    );
  });
}

/**
 * Where a list of this name is declared, by a word such as `val` or by its type. What only gives it
 * a value, or a call an argument of its name, is no declaration.
 */
function declarationsOf({ code, name }: { code: string; name: string }) {
  const declared = new RegExp(
    `(?<=\\b(?:const|def|final|let|val|var)\\s+|^[ \\t]*(?:(?:late|static)[ \\t]+)*${GENERIC.source}[ \\t]+)${name}\\b`,
    "gm"
  );
  return [...code.matchAll(declared)].map(({ index }) => index);
}

/** Whether a list is given more or less after it is made. */
function isChanged({ code, name }: { code: string; name: string }): boolean {
  const list = `(?<![\\w.])${OF_WHAT}${name}`;
  const statement = `(?:^|[;{})])[ \\t]*${OF_WHAT}${name}`;
  const changes = [
    // A block after the call is what it is given in Kotlin and Swift, and what holds the list of a
    // flow of Kotlin is its `value`. Dart goes on with two dots.
    `${list}(?:\\.value)?\\s*(?:<<|[-+|&^]=|[?!]?\\.{1,2}${CHANGING}\\s*[({]|::${CHANGING})`,
    `${statement}\\.value\\s*=(?!=)`,
    `${list}\\.(?:apply|also|run)\\s*\\{[^}]*\\b${CHANGING}\\s*[({]`,
    `\\bwith\\s*\\(${list}\\)\\s*\\{[^}]*\\b${CHANGING}\\s*[({]`,
    `${statement}\\s*\\[[^\\]\\n]*\\]\\s*=(?!=)`,
  ];
  // What can write to it in SwiftUI: `List($states, editActions: .move)`.
  const isBound =
    new RegExp(`\\bvar\\s+${name}`).test(code) &&
    new RegExp(`[(,:]\\s*\\$${name}`).test(withoutStrings(code));
  return (
    isBound || changes.some((change) => new RegExp(change, "m").test(code))
  );
}

/** A list's name as part of an expression. */
function nameIn(list: string): string {
  return list.replace(/[^\w]/g, "\\$&");
}

/** A condition of Swift: `#if DEBUG`, `#if os(iOS)`. */
const CONDITION =
  /^[ \t]*#if\s+(?:!|[A-Z_]+\b|(?:arch|canImport|os|swift|targetEnvironment)\().*$/gm;

/** The names of the list called `list` in a text, which can say what it is in: `Order.Status`. */
export function readText({
  text,
  list,
}: {
  text: string;
  list: string;
}): Listed {
  const code = withoutComments({
    // Under a condition of Swift a case can be there or not, so it stays as one that can't be read.
    text: text.replace(CONDITION, "case <if>"),
    hasHashComments: true,
  });
  const [outer = "", ...inner] = list.split(".");
  if (inner.length === 0) {
    return namesIn({ code, list });
  }
  const found = readText({
    text: codeIn({ code, name: RegExp.escape(outer) }),
    list: inner.join("."),
  });
  if ("problem" in found && found.problem === "none") {
    return namesIn({ code, list });
  }
  // What stands outside of it reaches the list by its whole name.
  const name = `${nameIn(list)}\\b`;
  const isTouched =
    isChanged({ code, name }) ||
    new RegExp(`(?:^|${LEAD})[ \\t]*${name}[ \\t]*=(?![=>])`, "m").test(
      withoutStrings(code)
    );
  return isTouched ? PARTLY : found;
}

/** What can stand before a name that is given a list: `@Published`, `@AppStorage("tabs")`. */
const ATTRIBUTE = /@[\w:.]+(?:\([^()\n]*\))?/;
/** A type with several in it: `Map<String, int>`. */
const GENERIC = /[\w.]+<[^=;\n]*>\??/;

function namesIn({ code, list }: { code: string; list: string }): Listed {
  const name = nameIn(list);
  const enumerated = enumerationOf({ code, name });
  if (enumerated !== NONE) {
    return enumerated;
  }
  // An attribute of an Elixir module: `@states [:open]`.
  const [attribute, ...anew] = code.matchAll(
    new RegExp(`^[ \\t]*@${name}[ \\t]+(?=[^\\s|])`, "gm")
  );
  if (anew.length > 0) {
    return PARTLY;
  }
  const held =
    attribute === undefined
      ? NONE
      : listAt(code.slice(attribute.index + attribute[0].length));
  if (held !== NONE) {
    // A variable of its name in a function is another list.
    return held;
  }
  const assigned = `(?<![\\w.-])(?<!\\btype\\s+)${name}(?:\\s*[:!][^=\\n]*)?\\s*=(?![=>])`;
  // The file's own comes before one in a function, and one that starts its line before a parameter
  // or a field that has the name too.
  function assignments(before: string) {
    const all = new RegExp(
      `(?<=^${before}(?:(?:${ATTRIBUTE.source}|${GENERIC.source}|[\\w()[\\]<>?.]+)[ \\t]+)*)${assigned}`,
      "gm"
    );
    return [...code.matchAll(all)].filter(
      ({ index, 0: text }) => listAt(code.slice(index + text.length)) !== NONE
    );
  }
  const [own, again] = assignments("");
  const inner = outermost({ code, found: assignments("[ \\t]*") });
  const nested = inner === "several" ? undefined : inner;
  if (
    again !== undefined ||
    isGivenInside({ code, name, made: own ?? nested })
  ) {
    // It is given more, or others, further down.
    return PARTLY;
  }
  if (own === undefined && inner === "several") {
    return SEVERAL;
  }
  const value = own ?? nested ?? new RegExp(assigned).exec(code);
  const declared = declarationsOf({ code, name });
  if (
    value !== null &&
    declared.length > 0 &&
    !declared.includes(value.index)
  ) {
    // It is made of something else than a list, as in `val states by lazy { ... }`.
    return PARTLY;
  }
  if (value !== null && isChanged({ code, name })) {
    return PARTLY;
  }
  const listed =
    value === null ? NONE : listAt(code.slice(value.index + value[0].length));
  const type = outermost({
    code,
    found: [...code.matchAll(new RegExp(`\\btype\\s+${name}\\s*=\\s*`, "g"))],
  });
  if (type === undefined) {
    return listed;
  }
  if (type === "several") {
    return SEVERAL;
  }
  // A union of strings, as Scala writes one too.
  const union = unionIn(code.slice(type.index + type[0].length));
  return "names" in union || !("names" in listed) ? union : listed;
}
