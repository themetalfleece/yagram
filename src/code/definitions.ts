/** Where a part of a file ends that a claim of the map stands on, whatever the file is written in. */
import type { Node as SyntaxNode, TreeCursor } from "@vscode/tree-sitter-wasm";
import type { Repository } from "../sources/source.types.ts";
import { bracketAt } from "./brackets.ts";
import { EXPRESSION, STRING } from "./comments.ts";
import { afterDecorator } from "./decorators.ts";
import {
  cobolHeadings,
  edgeHeadings,
  IS_COBOL,
  linesAtEdge,
  withoutCardColumns,
} from "./edge-parts.ts";
import { linesToEndWord } from "./end-words.ts";
import { filledFile } from "./filled-file.ts";
import {
  asciidocHeadings,
  headingsOf,
  LIST_ITEM,
  restHeadings,
  wordpressHeadings,
} from "./headings.ts";
import { SHELL_FILE, treeOf } from "./lists/grammars.ts";
import { linesOfBlock, linesOfOracle } from "./sql-blocks.ts";
import {
  linesInBrackets,
  linesOfMember,
  linesOfStatement,
  readingOf,
  type SqlReading,
} from "./sql-statements.ts";
import { IS_MAKEFILE, templateBlockAt } from "./template-blocks.ts";
import { templateLines, templateLinesOf } from "./template-lines.ts";

/** SQL, with the endings that Oracle's tools and Postgres' give it. A file without a name counts too. */
const IS_SQL = /\.(?:(?:my|p|pg|pl)?sql|pk[bs]|pck|pl[bs]|prc|fnc|trg)$|^$/i;

/** Scripts of a shell, some without an ending. A `Jenkinsfile` or a `Makefile` is none. */
const IS_SCRIPT = /\.(?:sh|bash|zsh|ksh|bats)$|(?:^|\/)(?!\w*file$)[^./]+$/i;

/** Lines that belong to the ones before them though they stand no further in. */
const GOES_ON =
  /^(?:[)\]}>]|\|>|(?:end(?!\s*[:=]|\s+[A-Z[])|else(?!\s*->)|elif|elsif|elseif|except|catch|finally|rescue|ensure|then)\b)/;
/** The same in some languages, where in others such a line is one of its own. */
const GOES_ON_IN: [file: RegExp, line: RegExp][] = [
  [/\.(?:rb|exs?|erl)$|^$/i, /^when\b/],
  // SQL, whose words may be in capitals.
  [IS_SQL, /^(?:else|elsif|elseif|end|exception|then|when)\b/i],
  [IS_SCRIPT, /^(?:do|done|fi|esac)\b/],
  // The other branches of `{#if}` and `{#await}`, and where they close.
  [/\.svelte$/i, /^\{\s*[:/]/],
  [/\.(?:haml|slim)$/i, /^-\s*(?:else|elsif|when|rescue|ensure)\b/],
  [/\.lua$/i, /^until\b/],
  [/\.(?:exs?|erl|hrl)$/i, /^after\b/],
  [/\.(?:scala|sc)$/i, /^(?:do|yield)\b/],
  [/\.cr$/i, /^(?:in|when)\b/],
  [/\.nim$/i, /^of\b/],
  [/\.(?:cbl|cob|cobol|cpy)$/i, /^(?:else|when|end-\w+)\b/i],
  [/\.(?:f|for|ftn|f77)$/i, /^(?:else|end\s*(?:if|do)\b)/i],
  [/\.(?:vhdl?|s?vh?)$/i, /^(?:begin|end\w*|elsif|else)\b/i],
  [/\.ad[abs]$/i, /^exception\b/i],
  [/\.(?:robot|resource)$/i, /^(?:ELSE|END|EXCEPT|FINALLY)\b/],
  // The other branches of `@if`, `@for` and `@defer` in Angular.
  [/\.html?$/i, /^@(?:else|empty|error|loading|placeholder)\b/],
  // Words that may be in capitals: Visual Basic, PowerShell, Pascal, Fortran and Ada.
  [
    /\.(?:vbs?|bas|cls|psm?1|pas|pp|dpr|f\d*|ad[bs])$/i,
    /^(?:begin|catch|else|else\s?if|elsif|end\w*|except|finally|loop|next|then|until)\b/i,
  ],
  // Mako.
  [/\.mako$/i, /^%\s*(?:else|elif|except|finally|end\w+)\b/],
];
/** What does something in SQL Server, and the `begin` under it, which can have a `;` there. */
const DOES_BELOW = /^\s*(?:else|(?:if|while)\b[^;]*?)\s*(?:--.*)?$/i;
const BEGIN_ALONE = /^begin\s*;?\s*(?:--.*)?$/i;
/** The other branches, of which a remark as far in can say something. */
const BRANCH_AFTER_REMARK =
  /^\}?\s*(?:end\s+)?(?:else(?!\s*->)|elif|elsif|elseif|except|catch|finally|rescue|ensure)\b/i;
/** The other branch of a condition, whose brace can stand on the next line. */
const OTHER_BRANCH = /^(?:else|elseif|elsif|catch|finally)\b/i;
/**
 * What can stand at the edge wherever it is, or before another branch: a line that an editor made a
 * comment, and a condition of the preprocessor.
 */
const AT_THE_EDGE =
  /^(?:\/\/|\/\*.*\*\/\s*$|<!--.*-->\s*$|#(?:\s|$|\s*(?:if|el|end|pragma)))/;
/** Where two dashes start a remark. Elsewhere they start an option, as in `--env)`, or a name in CSS. */
const HAS_DASH_REMARKS =
  /\.(?:(?:my|p|pg|pl)?sql|pk[bs]|pck|pl[bs]|prc|fnc|trg|ddl|lua|luau|l?hs|elm|purs|agda|idr|dhall|ad[abs]|vhdl?|applescript|e)$|^$/i;
const DASH_REMARK = /^--(?!-*[\w-]+\s*:)/;
const IS_STYLE = /\.(?:css|less|pcss|sass|scss|styl)$/i;
/** What a script of the shell chooses from, whose patterns often stand no further in. */
const SHELL_CASE = /^\s*case\s.*\sin\s*$/;
const IS_SHELL = /\.(?:sh|bash|zsh|ksh|bats)$|(?:^|\/)[^./]+$/i;
/** A brace on a line of its own opens what the lines before it say, as does `{ order in` of Swift. */
const BRACE = /^\{\s*(?:$|\/\/|\/\*|[\w\s,()[\]]*\bin\s*$)/;
const CLOSES = /^[)\]}]/;

/** A label of a `switch` with nothing beside it. It shares the branch of a label right after it. */
const LABEL = /^(?:case\b.*|default\s*):\s*(?:\/\/.*|\/\*.*)?$/;

/** A line without the remark after it. */
function codeOf(line: string): string {
  return line.replace(/\s*(?:\/\/|\/\*).*$/, "").trimEnd();
}

/** Whether a line ends with a bracket it opens: `class Counter : public QObject {`. */
function doesOpen(line: string): boolean {
  return /[([{]$/.test(codeOf(line));
}

/** Whether a line opens a body, and not only the list of what a function takes. */
function doesOpenBody(line: string): boolean {
  return codeOf(line).endsWith("{");
}

/** C and what is made of it, where a macro in a header can keep the grammar from reading it. */
const IS_C =
  /\.(?:c|cc|cpp|cppm|cu|cxx|h|hh|hpp|hxx|inl|ino|ipp|ixx|mm?|tpp)$/i;

const IS_POWERSHELL = /\.ps[dm]?1$/i;
/** Where no text goes from a backtick on one line to a backtick on another. */
const HAS_LONE_BACKTICKS =
  /\.(?:css|dart|exs?|gql|gradle|graphql|groovy|hcl|kts?|less|lua|mm?|prisma|proto|sass|sc|scala|scss|sol|sql|swift|tf|zig)$/i;

/** A line without the backticks that open no text, which would hide the brackets after them. */
function withoutLoneBackticks({
  line,
  file,
}: {
  line: string;
  file: string;
}): string {
  if (IS_POWERSHELL.test(file)) {
    // There it takes the meaning from the sign after it, or from the end of the line.
    return line.replace(/`.?/g, "");
  }
  const isLone =
    HAS_LONE_BACKTICKS.test(file) && line.split("`").length % 2 === 0;
  return isLone ? line.replaceAll("`", "") : line;
}

/**
 * Where what a line opens is closed by a line that starts with it and stands as far in, and nothing
 * where it closes elsewhere, such as beside the last a call is given: `order.total);`.
 */
function closingLine({
  file,
  lines,
  index,
  isOfHeader = false,
}: {
  file: string;
  lines: string[];
  index: number;
  /** Whether it ends a header of several lines, further in than the line that closes it. */
  isOfHeader?: boolean;
}): number | undefined {
  const indent = indentOf(lines[index] ?? "");
  const code = codeOf(lines[index] ?? "");

  function doesClose(line: string): boolean {
    return indentOf(line) === indent && CLOSES.test(line.trimStart());
  }

  const inside = bracketAt(
    [
      code.slice(-1),
      ...lines
        .slice(index + 1)
        .map((line) => withoutLoneBackticks({ line, file })),
    ].join("\n")
  )?.inside;
  const own =
    inside === undefined ? undefined : index + inside.split("\n").length - 1;
  if (own !== undefined && doesClose(lines[own] ?? "")) {
    return own;
  }
  if (isOfHeader) {
    // Tabs beside spaces hide how far in it stands, so its bracket alone tells.
    return own !== undefined && CLOSES.test((lines[own] ?? "").trimStart())
      ? own
      : undefined;
  }
  if (own !== undefined && /(?:[([]|\(\{)$/.test(code)) {
    return undefined;
  }
  // The older formatter of Dart puts it further in: `toJson() => {`. Another member comes next then.
  const after = lines.find(
    (line, at) => at > (own ?? at) && line.trim() !== ""
  );
  if (
    own !== undefined &&
    after !== undefined &&
    /\.(?:dart|kts?)$/i.test(file) &&
    /(?:=>|=).*\{$/.test(code) &&
    CLOSES.test((lines[own] ?? "").trimStart()) &&
    indentOf(after) <= indent
  ) {
    return own;
  }
  // A sign in a remark can hide the one that closes it. Then it is the first before any further out.
  const next = lines.findIndex(
    (line, at) =>
      at > index &&
      line.trim() !== "" &&
      !line.startsWith("#") &&
      (indentOf(line) < indent || doesClose(line))
  );
  return doesClose(lines[next] ?? "") ? next : undefined;
}

/** Lines before a definition that are a part of it: decorators, attributes and comments. */
const LEADS_IN =
  /^(?:@(?!@)|#(?:[\s#:![]|$)|\/\/|\/\*|\*(?!\)|\s*[{,>+~.:[])|\[[A-Z]|""")/;

/** What Elixir says of the function after it. Any other `@name` there is a value. */
const OF_NEXT_IN_ELIXIR =
  /^@(?:deprecated|decorate|describetag|doc|impl|spec|tag|typedoc)\b/;
/** Swift has the next of a chain no further in than its first line. */
const CHAINED = /^\.[a-z]\w*/i;

/** Where a sign that is code elsewhere starts a remark, which can or must stand at the edge. */
const OTHER_REMARKS: [file: RegExp, line: RegExp][] = [
  [/\.abap$/i, /^["*]/],
  [/\.m$/i, /^%/],
  [/\.(?:bas|cls|frm|vbs?)$/i, /^'/],
  // No remark, but a condition that stands at the edge in the same way.
  [/\.s?vh?$/i, /^`(?:ifn?def|elsif|else|endif)\b/],
];

/** Schemas and settings, where `end DateTime` is a field. */
const HAS_FIELDS =
  /\.(?:prisma|graphqls?|gql|proto|thrift|avdl|fbs|capnp|toml|ini|cfg|conf|properties|jsonc?|json5|xml|x?html?|csv|tsv|css|less|s[ac]ss|txt)$/i;

/** Whether a line is a remark of a language that starts one with two dashes or another sign. */
function isDashRemark({ line, file }: { line: string; file: string }) {
  return (
    (HAS_DASH_REMARKS.test(file) && DASH_REMARK.test(line)) ||
    OTHER_REMARKS.some(
      ([files, remark]) => files.test(file) && remark.test(line)
    )
  );
}

/** An entry of a map in Sass. The colon of `a:hover,` has no space after it. */
const IS_ENTRY = /^["'$]?[\w-]+["']?\s*:\s/;
/** A variable of Less, whose colour looks like a remark: `@base: #f04615;`. */
const IS_LESS_VARIABLE = /^@[\w-]+\s*:/;

/** Whether a line says something of the one after it, and holds no more than that. */
function isLeadIn({ line, file }: { line: string; file: string }): boolean {
  const written = line.trim();
  if (IS_STYLE.test(file) && codeOf(written).endsWith(",")) {
    // One of several selectors of a rule, and no entry of a map, such as `sm: 576px,`.
    return !IS_ENTRY.test(written);
  }
  if (IS_STYLE.test(file) && IS_LESS_VARIABLE.test(written)) {
    return false;
  }
  if (isDashRemark({ line: written, file })) {
    return true;
  }
  if (!LEADS_IN.test(written)) {
    return false;
  }
  if (/\.exs?$/i.test(file) && written.startsWith("@")) {
    return OF_NEXT_IN_ELIXIR.test(written);
  }
  // One that goes on over the next lines has no end here.
  const after = /^[@[]/.test(written) ? afterDecorator(written) : undefined;
  return (
    after === undefined ||
    /^\s*(?:$|\/\/|\/\*|#)/.test(after) ||
    (/^\s*@/.test(after) && isLeadIn({ line: after, file }))
  );
}

const IS_STARRED = /^\s*\*/;

/** The line above the ones that start with a `*`, from one of them up. */
function aboveStars({ lines, index }: { lines: string[]; index: number }) {
  let above = index;
  while (IS_STARRED.test(lines[above] ?? "")) {
    above -= 1;
  }
  return above;
}

/** Where the comment starts that a line like ` * Tries three times.` is in the middle of. */
function commentStart({
  lines,
  start,
}: {
  lines: string[];
  start: number;
}): number | undefined {
  const above = aboveStars({ lines, index: start });
  const opens = /^\s*\/\*(?!.*\*\/)/.test(lines[above] ?? "");
  return opens && above < start ? above : undefined;
}

/**
 * `isLeadIn` of a line where it stands: a `*` can also start a line of a crontab, or an item of a list,
 * and `/*` a path, which nothing closes: `/* @team`.
 */
function isLeadInAt({
  file,
  lines,
  index,
}: {
  file: string;
  lines: string[];
  index: number;
}): boolean {
  const line = lines[index] ?? "";
  if (!isLeadIn({ line, file })) {
    return false;
  }
  if (line.trimStart().startsWith("/*")) {
    return lines.slice(index).some((each) => each.includes("*/"));
  }
  return (
    !IS_STARRED.test(line) ||
    /[/(]\*(?!.*\*[/)])/.test(lines[aboveStars({ lines, index })] ?? "")
  );
}

const IS_KOTLIN = /\.kts?$/i;
const KOTLIN_CLASS = /^(?:@[\w.:]+(?:\([^()]*\))?\s+|[a-z]+\s+)*class\s+[\w`]/;
const CONSTRUCTOR =
  /^(?:@[\w.:]+(?:\([^()]*\))?\s+|(?:private|internal|protected|public)\s+)*constructor\b/;

/**
 * Whether a line is the name of a class of Kotlin, with its constructor on a line of its own and no
 * further in, where annotations can stand between the two.
 */
function hasConstructorBelow({
  file,
  lines,
  index,
}: {
  file: string;
  lines: string[];
  index: number;
}): boolean {
  const line = lines[index] ?? "";
  if (!(IS_KOTLIN.test(file) && KOTLIN_CLASS.test(line.trimStart()))) {
    return false;
  }
  const below = lines
    .slice(index + 1)
    .find(
      (each) =>
        !(
          indentOf(each) > indentOf(line) ||
          isLeadIn({ line: each, file }) ||
          ENDS_LEAD_IN.test(each.trimStart())
        )
    );
  return (
    below !== undefined &&
    indentOf(below) === indentOf(line) &&
    CONSTRUCTOR.test(below.trimStart())
  );
}

/** Where an annotation can stand over several lines, in the languages without a grammar here. */
const HAS_ANNOTATIONS =
  /\.(?:kts?|swift|dart|scala|sc|groovy|gradle|gleam|exs?)$/i;
/** The line that closes one, with nothing of the definition on it: `)`, or `) :: :ok` of a `@spec`. */
const ENDS_LEAD_IN = /^[)\]}]+\s*(?:$|::|\/\/|\/\*|@)/;

const IS_COMMENT = /^\s*#/;
/** A line that the next one goes on from, whatever stands there, but for a comment. */
const IS_CONTINUED = /(?<!\\)\\\s*$/;
/** Where a line that ends so is one with the next. Elsewhere it can be the middle of a text. */
const HAS_CONTINUED =
  /(?:^|\/)(?:(?:Docker|Container|GNUmake|[Mm]ake|Just)file[^/]*|[Jj]ustfile)$|\.(?:(?:[Dd]ocker|[Cc]ontainer)file|mk|sh|bash|zsh|ksh|fish|env|conf|cfg|properties|service|tcl)$/;
/** A rule of make, whose recipe can have conditions that stand at the edge. */
const IS_RULE = /^[^\s#=:][^=]*:(?!=)/;
const IS_CONDITION = /^(?:ifn?eq|ifn?def|else|endif)\b/;

function indentOf(line: string): number {
  return line.length - line.trimStart().length;
}

/** Where a text of its own lines starts: `<<~SQL`, `<<-EOF`, `<< 'EOF'`. Not `<<id::32>>` of Elixir. */
const HEREDOC =
  /(?<!<)<<(?:[-~]?\s*(["'`]?)([A-Z_]\w*)\1|[-~]?(["'`]?)([a-z]\w*)\3(?!\w|::))/g;

/** The line that ends the last of the texts that start on a line, or that line when none does. */
function heredocEnd({
  lines,
  index,
}: {
  lines: string[];
  index: number;
}): number {
  let end = index;
  for (const [, , upper, , lower] of (lines[index] ?? "").matchAll(HEREDOC)) {
    const word = upper ?? lower;
    const length = lines
      .slice(end + 1)
      .findIndex((line) => line.trim() === word);
    end += length + 1;
  }
  return end;
}

/** A text of a file that takes more than a line: from the column it opens at, to where it closes. */
type LongText = { first: number; opens: number; last: number; closes: number };

/** Where a text over several lines opens or closes. In Visual Basic three quotes open a comment. */
const TEXT_MARK = /"""|'''/g;
const HAS_TEXT_MARKS = /\.(?!vbs?$)\w+$|(?:^|\/)Jenkinsfile$/i;
/** The text of PowerShell that ends with the same two signs the other way round. */
const HERE_STRING = /@(["'])\s*$/;

/** The mark of the text that is still open after a line, when `open` is that of the one before it. */
function openAfter({
  line,
  open: before,
}: {
  line: string;
  open: string | undefined;
}): string | undefined {
  let open = before;
  for (const [mark] of line.matchAll(TEXT_MARK)) {
    if (open === undefined) {
      open = mark;
    } else if (open === mark) {
      open = undefined;
    }
  }
  return open;
}

/** The languages without a grammar here where a text between backticks can hold others. */
const HAS_BACKTICKS = /\.(?:vue|svelte|astro)$/i;
/** A sign that says nothing by itself, or a remark to the end of its line. */
const NO_QUOTE = /\\.|(?:^|\s)(?:#|\/\/|--\s).*$/y;
const NO_QUOTE_IN_SHELL = /\\.|(?:^|\s)#.*$/y;

/** The quote that is still open after a line, and where on the line it opened. */
function quoteAfter({
  file,
  line,
  open: before,
}: {
  file: string;
  line: string;
  open: string | undefined;
}): { open: string | undefined; opens: number } {
  // Elsewhere one alone is mostly an apostrophe.
  const isScript = IS_SCRIPT.test(file);
  const singles = isScript ? "'" : "";
  const noQuote = isScript ? NO_QUOTE_IN_SHELL : NO_QUOTE;
  const quotes = HAS_BACKTICKS.test(file) ? '"`' : `"${singles}`;
  let open = before;
  let opens = 0;
  if (!/["'`]/.test(line)) {
    return { open, opens };
  }
  for (let at = 0; at < line.length; at += 1) {
    const sign = line[at] ?? "";
    noQuote.lastIndex = at;
    const [skipped = ""] = noQuote.exec(line) ?? [];
    if (skipped.startsWith("\\") ? open !== "'" : skipped && !open) {
      at += skipped.length - 1;
    } else if (open === undefined && quotes.includes(sign)) {
      open = sign;
      opens = at;
    } else if (open === sign) {
      open = undefined;
    }
  }
  return { open, opens };
}

/** The text between two plain quotes that a line stands in. */
function quotedAround({
  file,
  lines,
  start,
}: {
  file: string;
  lines: string[];
  start: number;
}): LongText | undefined {
  let open: string | undefined;
  let first = 0;
  let opens = 0;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    const after = quoteAfter({ file, line, open });
    if (open !== undefined && after.open === undefined && index >= start) {
      const closes = line.search(new RegExp(`(?<!\\\\)${open}`));
      return { first, opens, last: index, closes };
    }
    // A shell joins one that closes and one that opens: `'"$NAME"'`.
    const isAnother = after.opens > 0 && !IS_SCRIPT.test(file);
    if (after.open !== undefined && (open === undefined || isAnother)) {
      first = index;
      opens = after.opens;
    }
    open = after.open;
    const isPast = open === undefined || first >= start;
    if (isPast && index >= start - 1) {
      return undefined;
    }
    if (open === undefined) {
      index = heredocEnd({ lines, index });
    }
  }
  return undefined;
}

/** Whether a line is of a text that one before it opens: the marks on it then close that one. */
function isInText({ lines, start }: { lines: string[]; start: number }) {
  let open: string | undefined;
  for (const line of lines.slice(0, start)) {
    open = openAfter({ line, open });
  }
  return open !== undefined;
}

/** The line that closes the text a line leaves open, whose own lines can stand at the edge. */
function textEnd({
  file,
  lines,
  index,
}: {
  file: string;
  lines: string[];
  index: number;
}): number {
  const [, quote] =
    (IS_POWERSHELL.test(file) && HERE_STRING.exec(lines[index] ?? "")) || [];
  if (quote !== undefined) {
    const closes = lines.findIndex(
      (line, at) => at > index && line.startsWith(`${quote}@`)
    );
    return Math.max(closes, index);
  }
  if (IS_SCRIPT.test(file)) {
    return (
      (quotedAround({ file, lines: lines.slice(index), start: 1 })?.last ?? 0) +
      index
    );
  }
  if (!HAS_TEXT_MARKS.test(file)) {
    return index;
  }
  let open: string | undefined;
  for (let at = index; at < lines.length; at += 1) {
    open = openAfter({ line: lines[at] ?? "", open });
    if (open === undefined) {
      return at;
    }
  }
  // Nothing closes it, so it was no such text.
  return index;
}

/**
 * What starts on a line, to its end, in any language: the lines further in than its first and the
 * brackets or words that close it. For a line that opens nothing it is that line.
 */
export function definitionAt({
  file = "",
  lines,
  start,
}: {
  file?: string | undefined;
  lines: string[];
  start: number;
}): string {
  const first = lines[start] ?? "";
  const indent = indentOf(first);
  const isChain = /\.swift$/i.test(file) && !CHAINED.test(first.trimStart());
  const alsoGoesOn = GOES_ON_IN.flatMap(([files, line]) =>
    files.test(file) ? [line] : []
  );
  let leadsIn =
    isLeadInAt({ file, lines, index: start }) ||
    hasConstructorBelow({ file, lines, index: start });

  /** The line that closes what one opens, or that line itself. */
  function closingFrom(index: number): number {
    return doesOpen(lines[index] ?? "")
      ? (closingLine({ file, lines, index }) ?? index)
      : index;
  }

  // What a line opens goes on to the line that closes it, whatever stands as far out as that:
  // `public:` in a class of C++, or the cases of a `switch`.
  let closes = closingFrom(start);
  let hasOpened = doesOpenBody(first) || first.trimStart().startsWith("{");
  let isAfterLabel = LABEL.test(first.trimStart());

  /** Whether a line no further in than the first is still of it. */
  function goesOn({ line, index }: { line: string; index: number }): boolean {
    return (
      leadsIn ||
      index <= closes ||
      (GOES_ON.test(line) && !(IS_STYLE.test(file) && line.startsWith(">"))) ||
      (isAfterLabel && LABEL.test(line)) ||
      (!hasOpened && BRACE.test(line)) ||
      (IS_SQL.test(file) &&
        BEGIN_ALONE.test(line) &&
        DOES_BELOW.test(lines[end] ?? "")) ||
      (isChain && CHAINED.test(line)) ||
      alsoGoesOn.some((pattern) => pattern.test(line))
    );
  }

  const isOfText = IS_SCRIPT.test(file)
    ? quotedAround({ file, lines, start }) !== undefined
    : isInText({ lines, start });

  /** The last line of what is written on one: itself, or where the text it opens ends. */
  function endFrom(index: number): number {
    const end = heredocEnd({ lines, index });
    return isOfText ? end : Math.max(end, textEnd({ file, lines, index }));
  }

  const isRule = IS_MAKEFILE.test(file) && IS_RULE.test(first);
  let end = endFrom(start);
  let hasCondition = false;
  let isAfterRemark = false;

  /** Whether the line after this one is of it, whatever stands there. */
  function doesContinue(line: string): boolean {
    return HAS_CONTINUED.test(file) && IS_CONTINUED.test(line);
  }

  let isContinued = doesContinue(lines[end] ?? "");
  for (let index = end + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (line.trim() === "") {
      continue;
    }
    if (isContinued) {
      end = endFrom(index);
      isContinued = IS_COMMENT.test(line) || doesContinue(lines[end] ?? "");
      index = end;
      continue;
    }
    if (isRule && IS_CONDITION.test(line)) {
      // One that opens can be over the next rule, so what is under it has to tell.
      end = hasCondition ? index : end;
      hasCondition = true;
      continue;
    }
    const isBeside = indentOf(line) === indent;
    const isWithin =
      index <= closes ||
      indentOf(line) > indent ||
      (isBeside &&
        goesOn({ line: line.trimStart(), index }) &&
        (!isAfterRemark || BRANCH_AFTER_REMARK.test(line.trimStart())));
    const atEdge = isBeside ? line.trimStart() : line;
    if (
      !isWithin &&
      (AT_THE_EDGE.test(atEdge) || isDashRemark({ line: atEdge, file }))
    ) {
      // What comes after it says whether the definition goes on.
      isAfterRemark ||= indent > 0 && isBeside;
      continue;
    }
    if (!isWithin) {
      break;
    }
    if (!isBeside && !hasOpened && IS_C.test(file) && doesOpenBody(line)) {
      // The end of a header in several lines: `class API Refund` with `: public Order {` below.
      closes = closingLine({ file, lines, index, isOfHeader: true }) ?? closes;
      hasOpened = true;
    }
    isAfterRemark = false;
    isAfterLabel = isBeside && LABEL.test(line.trimStart());
    if (isBeside) {
      // Before the definition only what says something of it can be closed.
      leadsIn =
        hasConstructorBelow({ file, lines, index }) ||
        (leadsIn &&
          (isLeadInAt({ file, lines, index }) ||
            (HAS_ANNOTATIONS.test(file) &&
              ENDS_LEAD_IN.test(line.trimStart()))));
      closes = Math.max(closes, closingFrom(index));
      const isOther = OTHER_BRANCH.test(line.replace(/^\s*\}?\s*/, ""));
      hasOpened = doesOpenBody(line) || (hasOpened && !isOther);
    }
    end = endFrom(index);
    index = end;
    isContinued = doesContinue(lines[end] ?? "");
  }
  return lines.slice(start, end + 1).join("\n");
}

/** The name that a clause of a function is of, where one is written in several. */
const CLAUSES: [file: RegExp, name: RegExp][] = [
  [/\.exs?$/i, /^\s*(def(?:p|macrop?|guardp?)?\s+[\w?!]+)/],
  // Of Haskell and PureScript, with what says its type.
  [
    /\.(?:hs|purs)$/i,
    /^((?!(?:class|data|import|instance|module|newtype|type)\b)[a-z_][\w']*)\s/,
  ],
];
/** The first line of a function of Erlang. */
const ERLANG_FUNCTION = /^[a-z][\w@]*\s*\(/;

/** A definition with the clauses that go on right after it, which are one function together. */
function clausesAt({
  file,
  lines,
  start,
}: {
  file: string;
  lines: string[];
  start: number;
}): string {
  if (/\.erl$/i.test(file) && ERLANG_FUNCTION.test(lines[start] ?? "")) {
    const end = lines.findIndex((line, index) => {
      const code = line.replace(/"(?:\\.|[^"\\])*"/g, "").replace(/%.*$/, "");
      return index >= start && /\.\s*$/.test(code);
    });
    return lines.slice(start, end === -1 ? undefined : end + 1).join("\n");
  }
  const [, clause] = CLAUSES.find(([files]) => files.test(file)) ?? [];
  const nameAt = (index: number) => clause?.exec(lines[index] ?? "")?.[1];
  const name = nameAt(start);
  let end = start;
  let next: number | undefined = start;
  while (next !== undefined) {
    const part = definitionAt({ file, lines, start: next });
    end = next + part.split("\n").length;
    const after = lines.findIndex(
      (line, index) => index >= end && !/^\s*(?:#.*|--.*)?$/.test(line)
    );
    const isClause = name !== undefined && nameAt(after) === name;
    next = isClause ? after : undefined;
  }
  return lines.slice(start, end).join("\n");
}

const IS_OBJECTIVE_C = /\.(?:mm?|h)$/i;
/** A class of Objective-C, whose methods stand at the edge. `@protocol A;` only names one. */
const OBJECTIVE_C_CLASS = /^@(?:interface|implementation|protocol)\b[^;]*$/;

const IS_PASCAL = /\.(?:pas|pp|dpr|dpk|lpr)$/i;
/** A class or a record of Pascal, but not `class of` nor one that ends on its line. */
const PASCAL_CLASS =
  /=\s*(?:packed\s+)?(?:class|record|object|interface)\b(?!\s+of\b)[^;]*$/i;
const PASCAL_ROUTINE =
  /^\s*(?:class\s+)?(?:procedure|function|constructor|destructor|operator)\b/i;
/** What stands between the first line of a routine and its body, no further in. */
const PASCAL_SECTION =
  /^(?:var|const|type|label|resourcestring|threadvar)\b|^[{)]|^\(\*|^\/\//i;

/** A class or a routine of Pascal, to its `end`. */
function pascalAt({ lines, start }: { lines: string[]; start: number }) {
  const first = lines[start] ?? "";
  const indent = indentOf(first);
  const isClass = PASCAL_CLASS.test(first);
  if (!isClass && !PASCAL_ROUTINE.test(first)) {
    return undefined;
  }
  let hasBody = isClass;
  for (const [offset, line] of lines.slice(start + 1).entries()) {
    const written = line.trimStart();
    if (written === "" || indentOf(line) > indent) {
      continue;
    }
    if (hasBody && indentOf(line) === indent && /^end\b/i.test(written)) {
      return lines.slice(start, start + offset + 2).join("\n");
    }
    hasBody ||= /^(?:begin|asm)\b/i.test(written);
    if (!hasBody && !PASCAL_SECTION.test(written)) {
      // One that is only declared here.
      return undefined;
    }
  }
  return undefined;
}

/** The settings of an app of Apple's, where a value stands on the line after its key. */
const IS_PLIST =
  /\.(?:plist|entitlements|xcprivacy|mobileconfig|stringsdict)$/i;
const PLIST_KEY = /^\s*<key>[^<]*<\/key>\s*$/;

/** A key of such a file with its value, to the tag that closes that. */
function settingAt({ lines, start }: { lines: string[]; start: number }) {
  const value = lines.findIndex(
    (line, index) => index > start && /^\s*<\w/.test(line)
  );
  const [, tag = "key"] = /^\s*<(\w+)/.exec(lines[value] ?? "") ?? [];
  if (tag === "key") {
    return lines[start] ?? "";
  }
  let depth = 0;
  const length = lines.slice(value).findIndex((line) => {
    for (const [, slash, isWhole] of line.matchAll(
      new RegExp(`<(/?)${tag}\\b[^>]*?(/?)>`, "g")
    )) {
      if (!isWhole) {
        depth += slash ? -1 : 1;
      }
    }
    return depth <= 0;
  });
  return lines.slice(start, value + length + 1).join("\n");
}

/** The name of a table in TOML or of a section in INI, alone on its line. */
const TABLE = /^\s*\[\[?(?:[^[\]"]|"[^"]*"|\[[^[\]]*\])+\]\]?\s*(?:[#;].*)?$/;
/** Files whose settings can be lists over several lines, with rows that look like such a name. */
const HAS_ROWS = /\.(?:toml|lock|godot|tscn|tres)$|(?:^|\/)Pipfile$/i;

/** The texts and remarks of TOML, where a text over several lines has three quotes. */
const TOML_TEXT =
  /"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'[^'\n]*'|#.*/g;
/** The same of Godot, where any text can go over several lines. */
const GODOT_TEXT = /"(?:\\[\s\S]|[^"\\])*"|;.*/g;

/** A file's lines, with a sign in place of each that starts inside a list or a text. */
function withoutRows({ file, lines }: { file: string; lines: string[] }) {
  const text = /\.(?:godot|tscn|tres)$/i.test(file) ? GODOT_TEXT : TOML_TEXT;
  const bare = lines
    .join("\n")
    .replace(text, (found) => "\n\0".repeat(found.split("\n").length - 1));
  let open = 0;
  return bare.split("\n").map((line, index) => {
    const isWithin = open > 0 || line.startsWith("\0");
    open += line.split("[").length - line.split("]").length;
    open = Math.max(open, 0);
    return isWithin ? "_" : (lines[index] ?? "");
  });
}

/** The same in a file without an ending, such as an inventory of Ansible. `[ -f a ]` is of a shell. */
const PLAIN_TABLE = /^\[\w[^[\]]*\]\s*$/;

const HAS_TABLES =
  /\.(?:toml|ini|cfg|cnf|conf|lock|service|timer|socket|mount|path|target|network|netdev|link|container|volume|pod|kube|desktop|editorconfig|gitconfig|gitmodules|npmrc|flake8|pylintrc|coveragerc|repo|nmconnection|godot|tscn|tres)$|(?:^|\/)(?:Pipfile|hosts|inventory)$/i;

/** A stage of a Dockerfile: `FROM node:26 AS build`. */
const STAGE = /^\s*FROM\s/i;
const IS_DOCKERFILE =
  /(?:^|\/)(?:Docker|Container)file[^/]*$|\.(?:docker|container)file$/i;

/** A table or a stage to the next one, whose lines stand no further in than its name. */
function tableAt({
  lines,
  start,
  opens,
}: {
  lines: string[];
  start: number;
  /** The first line of each. */
  opens: RegExp;
}): string {
  const length = lines.slice(start + 1).findIndex((line) => opens.test(line));
  if (length === -1) {
    return lines.slice(start).join("\n").trimEnd();
  }
  const part = lines.slice(start, start + 1 + length);
  // The comments right above the next table are of that one.
  const last = part.findLastIndex((line) => !/^\s*[#;]/.test(line));
  return part
    .slice(0, last + 1)
    .join("\n")
    .trimEnd();
}

/** What a line opens in a file that is made of tables or stages, each to the next one like it. */
function openedBy({
  file,
  line,
}: {
  file: string;
  line: string;
}): RegExp | undefined {
  const isPlain = /(?:^|\/)[^./]+$/.test(file);
  return [
    HAS_TABLES.test(file) && TABLE,
    isPlain && PLAIN_TABLE,
    IS_DOCKERFILE.test(file) && STAGE,
  ]
    .filter((opens) => opens instanceof RegExp)
    .find((opens) => opens.test(line));
}

/** A key of YAML with nothing beside it but an anchor, a tag or a comment, as over a list. */
const OPENS_LIST =
  /^(?!\s*- )\s*(?:"[^"]*"|'[^']*'|[^\s"'#][^#]*?)\s*:\s*(?:[&!]\S*(?:\s+|$))*(?:#.*)?$/;

/** A key of YAML with what is under it. The items of its list can stand no further in than it does. */
function keyAt({ lines, start }: { lines: string[]; start: number }): string {
  const tags = templateLines(lines);
  const tag = tags[start];
  if (tag !== undefined) {
    return lines.slice(start, tag.last + 1).join("\n");
  }
  const indent = indentOf(lines[start] ?? "");
  const holdsList = OPENS_LIST.test(lines[start] ?? "");
  const next = lines.findIndex((line, index) => {
    const isItem = holdsList && /^\s*-(?:\s|$)/.test(line);
    return (
      index > start &&
      line.trim() !== "" &&
      // One that is commented out ends nothing, wherever it stands.
      !IS_COMMENT.test(line) &&
      tags[index] === undefined &&
      (indentOf(line) < indent || (indentOf(line) === indent && !isItem))
    );
  });
  const limit = next === -1 ? lines.length : next;
  // The comments right above the next key are of that one.
  const last = lines.findLastIndex(
    (line, index) =>
      index === start ||
      (index < limit &&
        line.trim() !== "" &&
        !(
          (IS_COMMENT.test(line) || tags[index] !== undefined) &&
          indentOf(line) <= indent
        ))
  );
  const end = last + 1;
  const more = templateLinesOf({
    lines,
    start,
    end,
    limit,
    // A text of its own lines can be written by the template too, which stands anywhere then.
    hasValue: !holdsList && !YAML_BLOCK.test(lines[start] ?? ""),
  });
  return lines.slice(start, end + more).join("\n");
}

/** What a statement of SQL says before one of its lines. */
function saidBefore({
  lines,
  start,
  reading,
}: {
  lines: string[];
  start: number;
  reading: SqlReading;
}): string {
  return lines
    .slice(0, start)
    .join("\n")
    .replace(reading.withoutWords, "")
    .replace(/^[\s\S]*;/, "");
}

/** Whether a line of SQL is a column of a table, or a row of an `insert`, and no statement. */
function isOfList({
  before,
  line,
}: {
  /** What the statement says before it. */
  before: string;
  line: string;
}): boolean {
  const depth = before.split("(").length - before.split(")").length;
  const isRow = depth === 0 && /^\s*\(/.test(line);
  return isRow
    ? /\bvalues\b/i.test(before)
    : depth > 0 && /^\s*create\b[^(]*\b(?:table|type)\b/i.test(before);
}

/** A statement of SQL, or what is further in than its first line where that is more. */
function statementAt({
  lines,
  start,
}: {
  lines: string[];
  start: number;
}): string {
  if (/^\s*\{\{/.test(lines[start] ?? "")) {
    // What a model of dbt says of itself, over the query.
    const length = lines.slice(start).findIndex((line) => line.includes("}}"));
    return lines.slice(start, start + length + 1).join("\n");
  }
  const text = lines.slice(start).join("\n");
  const reading = readingOf(lines.join("\n"));
  const member = linesOfMember(text, reading);
  if (member !== undefined) {
    return lines.slice(start, start + member).join("\n");
  }
  const definition = definitionAt({ lines, start });
  const before = saidBefore({ lines, start, reading });
  if (isOfList({ before, line: lines[start] ?? "" })) {
    return definition;
  }
  const held = linesInBrackets({ before, text, reading });
  if (held !== undefined) {
    return lines.slice(start, start + held).join("\n");
  }
  const length = linesOfStatement(text, reading);
  const most = Math.max(
    length,
    definition.split("\n").length,
    linesOfBlock(text, reading) ?? 0,
    linesOfOracle({
      text,
      reading,
      linesOfRoutine: (routine) => linesOfMember(routine, reading),
    }) ?? 0
  );
  return lines.slice(start, start + most).join("\n");
}

/**
 * What the grammars call a text, but not the pieces of one between what is put into it: `${id}`. A
 * Python string has others in it when they stand side by side, and so has a word of a shell.
 */
const TEXT_NODE =
  /^(?!concatenated|(?:multiline_)?string_(?:fragment|content)$|heredoc_content$|nowdoc_string$).*(?:string|heredoc|nowdoc)|^concatenation$/;

/** What such a text says, which is no code. In Rust it starts on the line of its first word. */
const TEXT_CONTENT = /string_content$|^nowdoc_string$/;

/** The text that a line stands in, where no grammar tells: between three quotes, or a heredoc. */
function textAround({
  lines,
  start,
}: {
  lines: string[];
  start: number;
}): LongText | undefined {
  let open: string | undefined;
  let first = 0;
  for (let index = 0; index < start; index += 1) {
    const line = lines[index] ?? "";
    const ends = open === undefined ? heredocEnd({ lines, index }) : index;
    if (ends >= start) {
      return { first: index, opens: line.length, last: ends, closes: 0 };
    }
    index = ends;
    const after = openAfter({ line: lines[index] ?? "", open });
    if (open === undefined && after !== undefined) {
      first = index;
    }
    open = after;
  }
  if (open === undefined) {
    return undefined;
  }
  const mark = open;
  const last = lines.findIndex(
    (line, index) => index >= start && line.includes(mark)
  );
  return last === -1
    ? undefined
    : {
        first,
        opens: (lines[first] ?? "").lastIndexOf(mark),
        last,
        closes: (lines[last] ?? "").indexOf(mark),
      };
}

/** What opens a text of its own lines in YAML: `run: |`, `- >-`. */
const YAML_BLOCK = /(?:^|[\s:-])[|>][-+\d]*\s*(?:#.*)?$/;

/** Whether how far in a line stands says something. It does not for what a template takes out. */
function isOfYaml(line: string, index: number, lines: string[]): boolean {
  return line.trim() !== "" && templateLines(lines)[index] === undefined;
}

/**
 * How far in what goes on beside a text of its own lines stands: the key that opens it, which can
 * come after the dash of an item, or that dash.
 */
function edgeOf(opens: string): number {
  const [before = ""] = /^\s*(?:-\s+)*/.exec(opens) ?? [];
  const isKey = /:\s/.test(opens.slice(before.length));
  return isKey ? before.length : Math.max(before.lastIndexOf("-"), 0);
}

/** The block of YAML that a line stands in, and the text in it that the line is of, or all of it. */
function yamlTextAround({
  lines,
  start,
}: {
  lines: string[];
  start: number;
}): { block: LongText; text: LongText } | undefined {
  let indent = indentOf(lines[start] ?? "");
  let first = start - 1;
  for (; first >= 0; first -= 1) {
    const line = lines[first] ?? "";
    if (isOfYaml(line, first, lines) && indentOf(line) < indent) {
      if (YAML_BLOCK.test(line) && edgeOf(line) < indent) {
        break;
      }
      indent = indentOf(line);
    }
  }
  if (first < 0) {
    return undefined;
  }
  const edge = edgeOf(lines[first] ?? "");
  const next = lines.findIndex(
    (line, index) =>
      index > first && isOfYaml(line, index, lines) && indentOf(line) <= edge
  );
  const last = next === -1 ? lines.length - 1 : next - 1;
  const from = first + 1;
  const inside = {
    lines: lines.slice(from, last + 1),
    start: start - from,
  };
  const inner =
    textAround(inside) ?? quotedAround({ file: SHELL_FILE, ...inside });
  const block = {
    first,
    opens: (lines[first] ?? "").length,
    last,
    closes: (lines[last] ?? "").length,
  };
  return {
    block,
    text:
      inner === undefined
        ? block
        : { ...inner, first: inner.first + from, last: inner.last + from },
  };
}

/** The keys of YAML that hold a script: a step's, a job's, or a file's in a `ConfigMap`. */
const HOLDS_SCRIPT =
  /^[\s-]*["']?(?:run|(?:\w+[_-])?script|inlineScript|bash|(?:[\w.]+\.)?shell|sh|runcmd|cmds?|(?:[\w.]+\.)?commands?|entrypoint|args|[\w.-]+\.(?:sh|bash))["']?\s*:/i;

/** The same for a script of PowerShell. */
const HOLDS_POWERSHELL =
  /^[\s-]*["']?(?:pwsh|powershell|(?:[\w.]+\.)?win_shell|[\w.-]+\.ps1)["']?\s*:/i;
/** What only a shell writes: a branch, a choice, a text that a command takes, a command that goes on. */
const IS_OF_SHELL =
  /(?:;|\])\s*(?:then|do)\s*$|^\s*case\s.*\sin\s*$|<<-?\s*["'\\]?[A-Z_]{2,}|\S\s\\$/m;

/** The file that a text of its own lines in YAML is read as, when it is a script. */
function scriptFileOf({
  lines,
  block: { first, last },
}: {
  lines: string[];
  block: LongText;
}): string | undefined {
  const opens = lines[first] ?? "";
  // For one of a list, the key is over it.
  const isOver = (line: string) =>
    /^\s*["']?[\w.-]+["']?\s*:/.test(line) && indentOf(line) <= indentOf(opens);
  const key = /^\s*-\s*[|>]/.test(opens)
    ? (lines.slice(0, first).findLast(isOver) ?? "")
    : opens;
  if (HOLDS_POWERSHELL.test(key)) {
    return "run.ps1";
  }
  const isScript =
    HOLDS_SCRIPT.test(key) ||
    /^\s*#!.*sh\b/.test(lines[first + 1] ?? "") ||
    IS_OF_SHELL.test(lines.slice(first + 1, last + 1).join("\n"));
  return isScript ? SHELL_FILE : undefined;
}

/** A script inside YAML as its shell gets it: without its indent, and with a word for what is put in. */
function scriptIn({
  lines,
  block: { first, last },
}: {
  lines: string[];
  block: LongText;
}): string[] {
  const written = lines.slice(first + 1, last + 1);
  const edge = Math.min(...written.filter(isOfYaml).map(indentOf));
  const isFolded = />[-+\d]*\s*(?:#.*)?$/.test(lines[first] ?? "");
  return written.map((line, index) => {
    const goesOn = IS_CONTINUED.test(written[index - 1] ?? "");
    if (/^\s*(?:\{\{.*\}\}|\{%.*%\})\s*$/.test(line)) {
      // A branch with nothing in it would be wrong, and so a command that does nothing stands there.
      return goesOn ? ": \\" : ":";
    }
    const words = line
      .slice(edge)
      .replace(/\$?\{\{.*?\}\}/g, (put) => "x".repeat(put.length));
    // `>` makes one line of those that stand together. A `;` ends a command as a line does.
    const isJoined =
      isFolded &&
      /[^\s;]\s*$/.test(line) &&
      /\S/.test(written[index + 1] ?? "");
    return isJoined ? `${words} \\` : words;
  });
}

/** What stands before a query in its text: the quotes that open it, and remarks. */
const BEFORE_QUERY =
  /^(?:[\s"'`(|]|[@$\w]{0,3}#*["'`]+|--.*\n|\/\*[\s\S]*?\*\/)*/;
/** How a query starts, also after another statement: `begin;`. Words of a sentence can stand in one case too, so more has to follow. */
const QUERY =
  /(?:^|;\s*)(?:explain\s+(?:analyze\s+)?)?(?:select\b[\s\S]*\bfrom\b|select\s+\w+\(|from\s+\w+(?:\s+(?:as\s+)?\w+)?\s+(?:where|order\s+by|(?:(?:left|inner)\s+)?join)\b|with\s+(?:recursive\s+)?["`[]?\w+["`\]]?\s*(?:\([^)]*\)\s*)?as\b|insert\s+(?:\w+\s+){0,2}into\b|update\s[\s\S]*\bset\b|delete\s+(?:from\b|\w+\s+(?:\w+\s+)?where\b)|merge\s+into\b|replace\s+into\b|truncate\s|(?:create|alter|drop)\s+(?:\w+\s+){0,4}(?:table|index|view|function|procedure|trigger|type|policy|schema|sequence)\b)/i;

/** A part of a query that stands in the text of another language, which holds what a file of SQL does. */
function queryAt({
  lines,
  start,
  text: { first, opens, last, closes },
}: {
  lines: string[];
  start: number;
  text: LongText;
}): string | undefined {
  const written = lines.slice(first, last + 1);
  // Ruby's grammar counts the word that ends a heredoc to its text.
  const isEnd = heredocEnd({ lines, index: first }) === last && last > first;
  written[last - first] = (lines[last] ?? "").slice(0, isEnd ? 0 : closes);
  written[0] = (written[0] ?? "").slice(opens);
  const query = written.join("\n").replace(BEFORE_QUERY, "");
  // `Select those from a shop` is a sentence.
  if (/^[A-Z][a-z]/.test(query) || !QUERY.test(query)) {
    return undefined;
  }
  // The quotes of the text are none of the query.
  written[0] = (written[0] ?? "").replace(/["'`]+/, "");
  written[last - first] = (written.at(-1) ?? "").replace(/["'`]+#*$/, "");
  const part = statementAt({ lines: written, start: start - first });
  return lines.slice(start, start + part.split("\n").length).join("\n");
}

/** Lines of Markdown, with a word for each that is code between fences, where `#` is no heading. */
function withoutFenced(lines: string[]): string[] {
  let fence: string | undefined;
  return lines.map((line) => {
    const [, mark, info = ""] = /^\s*(`{3,}|~{3,})(.*)$/.exec(line) ?? [];
    if (fence === undefined) {
      fence = mark;
      return line;
    }
    if (mark?.startsWith(fence) && info.trim() === "") {
      fence = undefined;
      return line;
    }
    return `${" ".repeat(indentOf(line))}code`;
  });
}

/**
 * What starts on a line of Markdown: a section to the next heading like its own, an item of a list
 * with what is under it, or a paragraph.
 */
function passageAt({
  lines: all,
  start,
}: {
  lines: string[];
  start: number;
}): string {
  const lines = withoutFenced(all);
  const levels = headingsOf(lines);
  if (LIST_ITEM.test(lines[start] ?? "")) {
    const indent = indentOf(lines[start] ?? "");
    const others = lines.slice(start + 1);
    const next = others.findIndex(
      (line, index) =>
        line.trim() !== "" &&
        indentOf(line) <= indent &&
        // A line of the same paragraph can stand at the edge.
        (LIST_ITEM.test(line) ||
          levels[start + 1 + index] !== undefined ||
          others[index - 1]?.trim() === "")
    );
    const end = next === -1 ? lines.length : start + 1 + next;
    return all.slice(start, end).join("\n").trimEnd();
  }
  const level = levels[start];
  const length = lines.slice(start + 1).findIndex((line, index) => {
    const other = levels[start + 1 + index];
    return level === undefined
      ? line.trim() === "" || other !== undefined
      : other !== undefined && other <= level;
  });
  return all
    .slice(start, length === -1 ? undefined : start + 1 + length)
    .join("\n");
}

/** The section that a title of AsciiDoc or reStructuredText opens, or nothing when none starts here. */
function sectionAt({
  levels,
  lines,
  start,
}: {
  levels: (number | undefined)[];
  lines: string[];
  start: number;
}): string | undefined {
  const level = levels[start];
  if (level === undefined) {
    return undefined;
  }
  const length = levels
    .slice(start + 1)
    .findIndex((other) => other !== undefined && other <= level);
  return lines
    .slice(start, length === -1 ? undefined : start + 1 + length)
    .join("\n");
}

/**
 * What only holds others, and starts where the first of them does. The text of a page in PHP is
 * one, since its grammar parts the text at each `<?php` and not at its elements.
 */
const HOLDS_OTHERS =
  /^(?:block|statement_list|body_statement|then|do|text|text_interpolation|block_body)$/;
/** The attributes of a definition, which are a part of it, as each grammar calls them. */
const ATTRIBUTE =
  /^(?:(?:inner_)?attribute_(?:item|list|group|declaration|specifier)|decorator|(?:marker_)?annotation|modifiers)$/;
/** What says something of the part after it. */
const SAYS_OF_NEXT = /comment$/;

/** Whether a kind of node stands in a definition before its first words, on lines of its own. */
function isInFront(type: string): boolean {
  return ATTRIBUTE.test(type) || SAYS_OF_NEXT.test(type);
}

/**
 * The call that a string names, which stands first in it on a line of its own as a formatter puts
 * it: `app.post(`, then `"/orders",`. The line above can be there many times.
 */
function callNamedBy(node: SyntaxNode): SyntaxNode | undefined {
  // Some grammars have each thing a call is given in a node of its own, which starts there too.
  const name = node.type === "argument" ? node.firstNamedChild : node;
  const { parent: all } = node;
  const isName =
    /string/.test(name?.type ?? "") &&
    all !== null &&
    /^arguments?(?:_list)?$/.test(all.type) &&
    all.firstNamedChild?.id === node.id &&
    all.namedChildCount > 1 &&
    all.startPosition.row < node.startPosition.row;
  return isName ? (all.parent ?? undefined) : undefined;
}

/**
 * The call of a chain that a name starts, where the dot before it ends the line above, as gofmt puts
 * it: `Where(sq.Eq{`. The name alone would end on its line.
 */
function linkNamedBy(node: SyntaxNode): SyntaxNode | undefined {
  const { parent: member } = node;
  const call = member?.parent ?? null;
  const isLink =
    member !== null &&
    call !== null &&
    member.lastNamedChild?.id === node.id &&
    member.startIndex < node.startIndex &&
    call.childForFieldName("function")?.id === member.id;
  return isLink ? call : undefined;
}

/** A name in C and C++ after the `*` or `&` of its type, which can stand on the line above. */
const POINTS_TO = /^(?:pointer|reference)_declarator$/;

/** The definition a node is only the first words of, such as `public void` under an attribute. */
function wholeOf(node: SyntaxNode): SyntaxNode {
  const { parent } = node;
  if (parent !== null && POINTS_TO.test(parent.type)) {
    const whole = wholeOf(parent);
    return whole.id === parent.id ? node : whole;
  }
  if (parent?.type === "init_declarator" && POINTS_TO.test(node.type)) {
    return parent;
  }
  if (parent === null || parent.parent === null) {
    return node;
  }
  const body = parent.childForFieldName("body");
  const isHead =
    body !== null && body.id !== node.id && body.startIndex >= node.endIndex;
  // The first tells for most, and a class can have thousands.
  const first = parent.firstNamedChild;
  const isUnderAttributes =
    first !== null &&
    first.id !== node.id &&
    first.startIndex === parent.startIndex &&
    isInFront(first.type) &&
    parent.namedChildren.every(
      (child) =>
        child === null ||
        child.startIndex >= node.startIndex ||
        isInFront(child.type)
    );
  return isHead || isUnderAttributes ? parent : node;
}

/** What the grammars call a branch of a `switch` that goes on into the next one when it is empty. */
const BRANCH =
  /^(?:switch_(?:case|default|section|block_statement_group)|(?:case|default)_statement)$/;

/** The branch that a label shares, which is the next one while it has none of its own. */
function sharedBranch(node: SyntaxNode): SyntaxNode {
  if (!BRANCH.test(node.type)) {
    return node;
  }
  const last = node.children.findLast(
    (child) => child !== null && !SAYS_OF_NEXT.test(child.type)
  );
  let next = node.nextNamedSibling;
  while (next !== null && SAYS_OF_NEXT.test(next.type)) {
    next = next.nextNamedSibling;
  }
  const isEmpty = last?.type === ":";
  return isEmpty && next !== null && BRANCH.test(next.type)
    ? sharedBranch(next)
    : node;
}

/**
 * The last line of the part the cursor stands on, with the one it leads to. To the grammar of a
 * shell almost any words are a command, so one beside or among what it cannot read tells nothing.
 */
function lastLineAt({
  cursor,
  isShell,
}: {
  cursor: TreeCursor;
  isShell: boolean;
}): number | undefined {
  let node = cursor.currentNode;
  const call = callNamedBy(node);
  if (call?.parent && ATTRIBUTE.test(call.parent.type)) {
    // A decorator over several lines: `@app.post(`, then `"/orders",`.
    node = call.parent;
  }
  while (isInFront(node.type) && node.nextNamedSibling !== null) {
    node = node.nextNamedSibling;
    // A comment before all else in a body stands beside the body, and says something of its first.
    while (HOLDS_OTHERS.test(node.type) && node.firstNamedChild !== null) {
      node = node.firstNamedChild;
    }
  }
  node = wholeOf(node);
  while (ATTRIBUTE.test(node.type) && node.parent?.parent) {
    node = node.parent;
  }
  node = sharedBranch(callNamedBy(node) ?? linkNamedBy(node) ?? node);
  const { row, column } = node.endPosition;
  const { parent, nextSibling } = node;
  const isAmongErrors =
    isShell &&
    (nextSibling?.type === "ERROR" ||
      (parent?.hasError === true && parent.type !== "program"));
  // A part that is not as its grammar expects can end anywhere, and to a macro of Rust its words
  // are no more than words.
  return node.hasError ||
    isAmongErrors ||
    /^(?:ERROR|token_tree)$/.test(parent?.type ?? "")
    ? undefined
    : row - (column === 0 ? 1 : 0);
}

const IS_PHP = /(?<!\.blade)\.(?:php|phtml|ctp)$/i;
/** The tag a line of a template starts with, before its code. A branch has no end of its own. */
const PHP_TAG = /^\s*<\?(?:php\b|=)\s*(?=\S)(?!\?>|\}|else|end)/;
/** What can stand after more on such a line: `<?php get_header(); if ( have_posts() ) : ?>`. */
const PHP_STATEMENT = /_(?:statement|definition|declaration)$/;

/** Where the code of a line starts. */
function codeStartOf({ file, line }: { file: string; line: string }): number {
  const tag = IS_PHP.test(file) ? PHP_TAG.exec(line) : null;
  return tag === null ? indentOf(line) : tag[0].length;
}

/** What a file's grammar tells: the last line of what starts on each line, and its longer texts. */
type Reading = {
  ends: Map<number, number>;
  texts: LongText[] | undefined;
};

/** Two variables on a line of a shell that are set for no command: `tries=0 max=3`. */
const TWO_SET =
  /^\s*(?:\w+=(?:[^\s"'`$;|&<>()#\\]|"[^"`]*"|'[^']*'|\$\w+|\$\{[^{}]*\}|\$\([^()]*\))*(?:\s+(?=\w+=)|\s*(?:#.*)?$)){2,}/;

/** A script with signs between such variables, whose line its grammar joins with the next one. */
function withSetsApart(text: string): string {
  return text
    .split("\n")
    .map((line) =>
      TWO_SET.test(line) ? line.replace(/(?<=\S)\s(?=\s*\w+=)/g, ";") : line
    )
    .join("\n");
}

function readByGrammar({
  file,
  text,
}: {
  file: string;
  text: string;
}): Reading {
  const ends = new Map<number, number>();
  const isShell = IS_SCRIPT.test(file);
  const tree = treeOf({ file, text: isShell ? withSetsApart(text) : text });
  if (tree === undefined) {
    return { ends, texts: undefined };
  }
  const texts: LongText[] = [];
  const lines = text.split("\n");
  const starts = lines.map((line) => codeStartOf({ file, line }));
  const seen = new Set<number>();
  const cursor = tree.walk();

  /** Goes on to what comes after, unless nothing is left. */
  function goOn(): boolean {
    while (!cursor.gotoNextSibling()) {
      if (!cursor.gotoParent()) {
        return false;
      }
    }
    return true;
  }

  // The file itself is no part of it.
  let isLeft = cursor.gotoFirstChild();
  while (isLeft) {
    const { row, column } = cursor.startPosition;
    const to = cursor.endPosition;
    if (
      to.row > row &&
      TEXT_NODE.test(cursor.nodeType) &&
      cursor.currentNode.parent?.type !== "concatenation"
    ) {
      texts.push({
        first: row,
        opens: column,
        last: to.row,
        closes: to.column,
      });
    }
    // The first to start a line is the largest that does.
    if (
      cursor.nodeIsNamed &&
      (seen.has(row)
        ? column > (starts[row] ?? 0) &&
          PHP_STATEMENT.test(cursor.nodeType) &&
          PHP_TAG.test(lines[row] ?? "")
        : column === starts[row]) &&
      !HOLDS_OTHERS.test(cursor.nodeType) &&
      !TEXT_CONTENT.test(cursor.nodeType)
    ) {
      seen.add(row);
      const end = lastLineAt({ cursor, isShell });
      // After a sign that the grammar does not know, it can take the first line for the whole.
      const isCut = end === row && /[([{]\s*$/.test(lines[row] ?? "");
      if (end !== undefined && !isCut) {
        ends.set(row, Math.max(end, row, ends.get(row) ?? 0));
      }
    }
    isLeft = cursor.gotoFirstChild() || goOn();
  }
  cursor.delete();
  tree.delete();
  return { ends, texts };
}

/** A link of a chain that names what the links after it are of: `.route("/")`, `.command("add <name>")`. */
const NAMES_ROUTE =
  /^\s*\.(?:(route)\(\s*""\s*|(command)\(\s*""\s*(?:,\s*""\s*)?(?:,\s*\{.*\}\s*)?)\)\s*$/;

/** The same of a query of Convex and of SQLAlchemy: `.query("orders")`, `.query(Order)`. */
const NAMES_QUERIED = /^\s*\.(query)\(\s*(?:""|[A-Z][\w.]*)\s*\)\s*$/;

/** A link that names a table, as in `.createTable("orders")`, `.from(orders)` and `->from('orders')`. */
const NAMES_TABLE =
  /^\s*(?:\.|\??->)(from_?|select_from|into|table|collection|insert|update|selectFrom|insertInto|updateTable|deleteFrom|mergeInto|createQueryBuilder|createTable|alterTable|createView|createIndex|createType)(?:(?:::)?<[^()]*>)?\((?!\s*\))/i;

/** The same in Go, whose dots end the line before. */
const NAMES_TABLE_IN_GO =
  /^\s*(From|Into|Table|Collection|Insert|Update|Delete|Model)\((?!\s*\)).*\.$/;

/** The code of a line, with its strings empty and no comment at its end. */
function bareCode(line: string): string {
  return line
    .replace(new RegExp(STRING.source, "g"), '""')
    .replace(/\s(?:\/\/|#).*$/, "")
    .trimEnd();
}

/** The name of a link that names what follows it. */
function namingLink(code: string): string | undefined {
  const [, ...names] =
    NAMES_ROUTE.exec(code) ??
    NAMES_QUERIED.exec(code) ??
    NAMES_TABLE.exec(code) ??
    NAMES_TABLE_IN_GO.exec(code) ??
    [];
  return names.find((name) => name !== undefined);
}

/** What a sign for a text can stand in and open none: a text that is whole, and an expression. */
const WHOLE = `${EXPRESSION.source}|${STRING.source}`;

/**
 * A text that a line leaves open, where one can stand: `` sql` ``, `text("""`, `Raw: '`, `@"`, `r#"`.
 * The `'b>` of Rust is the name of a lifetime.
 */
const OPEN_TEXT =
  /(?:(`)|(?:^|[([{,=:+]|\breturn\b)\s*(?:[a-z]{0,2}|[$@]{1,2}|r#+)("{3}|'{3}|"|'(?!\w+>)))[^"'`]*$/i;

/** Whether a line holds a sign that no backslash takes the meaning of, and what stands after it. */
function afterSign({ line, sign }: { line: string; sign: string }) {
  for (let at = line.indexOf(sign); at >= 0; at = line.indexOf(sign, at + 1)) {
    if (line[at - 1] !== "\\") {
      return line.slice(at + sign.length);
    }
  }
  return undefined;
}

/** The last line of a text that a line leaves open, with the code after it. */
function textFrom({ lines, start }: { lines: string[]; start: number }): {
  end: number;
  code: string;
} {
  let end = start;
  let code = lines[start] ?? "";
  while (true) {
    // Three quotes are first an empty string, and then an open one.
    const threes = code
      .replace(/("{3}|'{3})(?:(?!\1).)*\1/g, '""')
      .replace(new RegExp(`"{3}|'{3}|${WHOLE}`, "g"), (text) =>
        /^(?:"{3}|'{3})$/.test(text) ? text : ""
      );
    const bare = threes.replace(/\s(?:\/\/|#).*$/, "");
    const [, backtick, quote] = OPEN_TEXT.exec(bare) ?? [];
    const sign = backtick ?? quote;
    if (sign === undefined) {
      return { end, code };
    }
    const from = end;
    const last = lines.findIndex(
      (line, index) => index > from && afterSign({ line, sign }) !== undefined
    );
    if (last < 0) {
      return { end, code };
    }
    end = last;
    code = afterSign({ line: lines[last] ?? "", sign }) ?? "";
  }
}

/** What the link that starts a line is called, where it is given something: not `.update()`. */
const LINK_NAME = /^\s*(?:\.|\??->)?(\w+)(?!\w|\s*\(\s*\))/;

const IS_REMARK = /^\s*(?:\/\/|\/?\*|#)/;

/** Such a link, where its line holds all of it, with what follows to the next of its name or the chain's end. */
function linksAt({
  lines,
  start,
}: {
  lines: string[];
  start: number;
}): string | undefined {
  const first = lines[start] ?? "";
  const code = bareCode(first);
  const name = namingLink(code);
  const opened = code.match(/[([{]/g)?.length ?? 0;
  const closed = code.match(/[)\]}]/g)?.length ?? 0;
  if (name === undefined || opened !== closed) {
    return undefined;
  }
  let end = start;
  let isDotted = code.endsWith(".");
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? "";
    if (line.trim() === "" || IS_REMARK.test(line)) {
      // It may be of the next one.
      continue;
    }
    const isLink = isDotted || /^\s*(?:[?&]?\.|[)\]}]|\??->)/.test(line);
    const isWithin =
      indentOf(line) > indentOf(first) ||
      (indentOf(line) === indentOf(first) &&
        isLink &&
        LINK_NAME.exec(line)?.[1] !== name);
    if (!isWithin) {
      break;
    }
    const text = textFrom({ lines, start: index });
    isDotted = bareCode(text.code).endsWith(".");
    index = text.end;
    end = index;
  }
  return lines.slice(start, end + 1).join("\n");
}

const HAS_MATCHERS = /\.(?:java|kts?|groovy|scala)$/i;
/** The addresses that the links after one are of, in the rules of Spring Security. */
const MATCHER =
  /^\s*\.(?:requestMatchers|securityMatchers?|antMatchers|mvcMatchers|pathMatchers|dispatcherTypeMatchers|anyRequest|anyExchange)\s*\(/;

/** How many more brackets a line opens than it closes. */
function depthOf(line: string): number {
  const code = bareCode(line);
  const opened = code.match(/[([{]/g)?.length ?? 0;
  return opened - (code.match(/[)\]}]/g)?.length ?? 0);
}

/**
 * Such addresses, or some of them that stand on lines of their own, with who may open them: what
 * follows to the next addresses or the chain's end.
 */
function matcherAt({
  lines,
  start,
}: {
  lines: string[];
  start: number;
}): string | undefined {
  const head = lines.findLastIndex(
    (line, index) =>
      index <= start && (MATCHER.test(line) || /;\s*$/.test(line))
  );
  const first = lines[head] ?? "";
  if (!MATCHER.test(first)) {
    return undefined;
  }
  let depth = 0;
  let end = head;
  for (const [index, line] of lines.entries()) {
    if (index < head || line.trim() === "" || IS_REMARK.test(line)) {
      continue;
    }
    const isInside = depth > 0 || index === head;
    const isBeside = indentOf(line) === indentOf(first);
    const isLink =
      isBeside && /^\s*\??\./.test(line) && !/^\s*\.and\(\)/.test(line);
    if (
      !isInside &&
      (index <= start ||
        MATCHER.test(line) ||
        !(isLink || indentOf(line) > indentOf(first)))
    ) {
      break;
    }
    depth += depthOf(line);
    end = index;
    if (depth < 0) {
      break;
    }
  }
  return end < start ? undefined : lines.slice(start, end + 1).join("\n");
}

/** A line of a cell in a notebook of Jupyter, which is a text of its own in JSON. */
const CELL_LINE = /^\s*("(?:[^"\\]|\\.)*"),?\s*$/;

/** What starts on a line of a notebook's cell, to its end by how the lines in the cell are indented. */
function cellPartAt({ lines, start }: { lines: string[]; start: number }) {
  const code: string[] = [];
  for (const line of lines.slice(start)) {
    const written = CELL_LINE.exec(line)?.[1];
    if (written === undefined) {
      break;
    }
    const signs = new Map([
      ["n", " "],
      ["t", "\t"],
    ]);
    // As it was before JSON wrote it, and still one line.
    code.push(
      written
        .slice(1, -1)
        .replace(/\\n$/, "")
        .replace(/\\(.)/g, (_, sign: string) => signs.get(sign) ?? sign)
    );
  }
  const part = definitionAt({ file: "cell.py", lines: code, start: 0 });
  return lines.slice(start, start + part.split("\n").length).join("\n");
}

/** Many claims of a map can stand on one file. */
const known = new WeakMap<Repository, Map<string, Reading>>();

/** Files of text, where a line that looks like a remark is a heading. */
const IS_TEXT = /\.(?:mdx?|markdown|adoc|asciidoc|rst|txt|ipynb|org)$/i;
/** A remark that ends on its line, in most languages and templates. */
const REMARK =
  /^(?:#+(?:\s|$)|\/\/|\/\*.*\*\/$|<!--.*-->$|\{#.*#\}$|\{\/\*.*\*\/\}$|<%#.*%>$|\{\{--.*--\}\}$)/;
/** Where a remark needs no space after its sign, which can be a semicolon. */
const HAS_SETTINGS = /\.ya?ml$|(?:^|\/)[^./]+$/i;
const IS_LISP = /\.(?:clj[cs]?|edn|el|lisp|rkt|scm)$/i;

/** The line that remarks from a line on are about: the one right below them, as far in. */
function belowRemarks({
  file,
  lines,
  start,
}: {
  file: string;
  lines: string[];
  start: number;
}): number | undefined {
  if (IS_TEXT.test(file)) {
    return undefined;
  }
  const isOfSettings = [HAS_TABLES, HAS_SETTINGS, IS_DOCKERFILE].some((kind) =>
    kind.test(file)
  );
  // One of a template stands anywhere, however far in what it is about does.
  const ofTemplate = (/\.ya?ml$/i.test(file) ? templateLines(lines) : []).map(
    (tag) => tag?.kind === "remark"
  );
  const below = lines.findIndex((line, index) => {
    const written = line.trim();
    const isRemark =
      ofTemplate[index] === true ||
      REMARK.test(written) ||
      isDashRemark({ line: written, file }) ||
      (isOfSettings && /^[#;]/.test(written)) ||
      (IS_LISP.test(file) && written.startsWith(";"));
    return index >= start && !isRemark;
  });
  const line = lines[below] ?? "";
  const isOfThem =
    below > start &&
    line.trim() !== "" &&
    (ofTemplate[start] === true ||
      indentOf(line) === indentOf(lines[start] ?? "")) &&
    !/^\s*[)\]}]/.test(line);
  return isOfThem ? below : undefined;
}

/**
 * What starts on a line of a file, to its end. A remark holds what the line below it does, however
 * that is found.
 */
export function partAt(from: PartStart): string {
  const { file, lines, start } = from;
  const part = ownPartAt(from);
  const below = belowRemarks({
    file: filledFile({ file, lines }),
    lines,
    start,
  });
  if (below === undefined) {
    return part;
  }
  const last = below + ownPartAt({ ...from, start: below }).split("\n").length;
  return last - start > part.split("\n").length
    ? lines.slice(start, last).join("\n")
    : part;
}

interface PartStart {
  file: string;
  lines: string[];
  start: number;
  repository: Repository;
}

/** What starts on a line where lines at the edge do not end it, in the languages of `edge-parts`. */
function edgePartAt({
  file,
  lines,
  start,
}: {
  file: string;
  lines: string[];
  start: number;
}): string | undefined {
  const levels = edgeHeadings({ file, lines });
  const section = levels && sectionAt({ levels, lines, start });
  if (section !== undefined) {
    return section;
  }
  const length = linesAtEdge({ file, lines: lines.slice(start) });
  if (length !== undefined) {
    return lines.slice(start, start + length).join("\n");
  }
  const cards = withoutCardColumns({ file, lines });
  if (cards === undefined || (cards[start] ?? "").trim() === "") {
    return undefined;
  }
  const part =
    (IS_COBOL.test(file)
      ? sectionAt({ levels: cobolHeadings(cards), lines: cards, start })
      : undefined) ?? definitionAt({ file, lines: cards, start });
  const count = part.trimEnd().split("\n").length;
  return lines.slice(start, start + count).join("\n");
}

/** What YAML has on a line of its own: a key, an item, a remark or a template's tag. */
const IS_YAML_LINE =
  /^\s*(?:-(?:\s|$)|(?!(?:try|else|finally):)(?:"[^"]*"|'[^']*'|(?:[^\s"':{]|\{\{.*?\}\})+)\s*:(?:\s|$)|\{[{%]|[#\]}]\s*$|#|$)/;

const OPENS_NAMED_PART = /^\s*\{\{-?\s*define\b/;

/** The lines of a named part of a chart: what stands between its `define` and the next one. */
function namedPartAround({
  lines,
  start,
}: {
  lines: string[];
  start: number;
}): LongText {
  const first = lines.findLastIndex(
    (line, index) => index < start && OPENS_NAMED_PART.test(line)
  );
  const next = lines.findIndex(
    (line, index) => index > start && OPENS_NAMED_PART.test(line)
  );
  const last = next === -1 ? lines.length - 1 : next - 1;
  return { first, opens: 0, last, closes: 0 };
}

/** What starts on a line of a script that stands in another file, by the lines of that one. */
function scriptPartAt({
  file,
  lines,
  start,
  block,
  repository,
}: PartStart & { block: LongText }): string {
  const inside = {
    lines: scriptIn({ lines, block }),
    start: start - block.first - 1,
  };
  const part = [
    partAt({ file, ...inside, repository: { ...repository } }),
    // It can be in another language too, such as that of `actions/github-script`.
    definitionAt(inside),
  ].reduce((one, other) => (other.length > one.length ? other : one));
  return lines.slice(start, start + part.split("\n").length).join("\n");
}

/** Languages without a grammar here where a call can have a line for each thing it is given. */
const HAS_CALLS =
  /\.(?:kts?|swift|dart|scala|sc|groovy|gradle|exs?)$|(?:^|\/)Jenkinsfile[^/]*$/i;
/** What opens the brackets of a call, and not those of a list: `listOf(`, `Set(`. */
const OPENS_CALL = /(?<=\w)(?<!(?:Of|List|Set|Seq|Array|Vector|\bin))\(\s*$/;
/** The text or the constant a call is given first: `"clean-up",`, `name: "clean-up"`, `Jobs.CLEAN_UP,`. */
const IS_FIRST_NAME =
  /^\s*(?:\w+\s*[:=]\s*)?(?:"[^"]*"|'[^']*'|\w*(?:\.\w+)+|[A-Z]\w*|:\w+)\s*(?:,|$|\/\/|#)/;

/** A call from what it is given first, by which it is known, such as the name of a job. */
function callFromName({
  file,
  lines,
  start,
}: {
  file: string;
  lines: string[];
  start: number;
}): string | undefined {
  const first = lines[start] ?? "";
  const opens = lines[start - 1] ?? "";
  if (
    !HAS_CALLS.test(file) ||
    !OPENS_CALL.test(opens) ||
    !IS_FIRST_NAME.test(first)
  ) {
    return undefined;
  }
  // With the block that can stand after its brackets, which says what it does.
  const call = definitionAt({ file, lines, start: start - 1 });
  const given = call
    .replace(/\n\s*\)[,;]?\s*$/, "")
    .split("\n")
    .slice(1);
  return given.length > 0 ? given.join("\n") : undefined;
}

/** By the file's grammar when `loadGrammars` has it ready, or by how its lines are indented. */
function ownPartAt({
  file: named,
  lines,
  start,
  repository,
}: PartStart): string {
  const file = filledFile({ file: named, lines });
  const comment = commentStart({ lines, start });
  if (comment !== undefined) {
    // It says something of what the whole comment is about.
    const whole = partAt({ file: named, lines, start: comment, repository });
    const last = comment + whole.split("\n").length;
    return lines.slice(start, Math.max(start + 1, last)).join("\n");
  }

  function read(): Reading {
    const files = known.get(repository) ?? new Map<string, Reading>();
    known.set(repository, files);
    const reading =
      files.get(named) ??
      // A template is not in the language of what it makes.
      readByGrammar({ file: named, text: lines.join("\n") });
    files.set(named, reading);
    return reading;
  }

  function endByGrammar(): number | undefined {
    return read().ends.get(start);
  }

  // The grammar of PHP knows its blocks also where they close in the middle of other code.
  const isKnown =
    IS_PHP.test(file) &&
    PHP_TAG.test(lines[start] ?? "") &&
    endByGrammar() !== undefined;
  const block = isKnown
    ? undefined
    : (templateBlockAt({ file: named, lines, start }) ??
      (HAS_MATCHERS.test(file) ? matcherAt({ lines, start }) : undefined) ??
      linksAt({ lines, start }));
  if (block !== undefined) {
    return block;
  }
  if (/\.ipynb$/i.test(file)) {
    return cellPartAt({ lines, start });
  }
  if (/\.(?:mdx?|markdown)$/i.test(file)) {
    return passageAt({ lines, start });
  }
  // These hold code between their passages.
  if (/\.[rq]md$/i.test(file) && withoutFenced(lines)[start] === lines[start]) {
    return passageAt({ lines, start });
  }
  const edge = edgePartAt({ file, lines, start });
  if (edge !== undefined) {
    return edge;
  }
  const section = /\.(?:adoc|asciidoc)$/i.test(file)
    ? sectionAt({ levels: asciidocHeadings(lines), lines, start })
    : /\.rst$/i.test(file) &&
      sectionAt({ levels: restHeadings(lines), lines, start });
  const readme =
    /(?:^|\/)readme\.txt$/i.test(file) &&
    sectionAt({ levels: wordpressHeadings(lines), lines, start });
  if (readme) {
    return readme;
  }
  if (section) {
    return section;
  }
  const first = lines[start] ?? "";
  if (
    IS_SHELL.test(file) &&
    SHELL_CASE.test(first) &&
    endByGrammar() === undefined
  ) {
    const length = lines
      .slice(start)
      .findIndex(
        (line) => indentOf(line) === indentOf(first) && /^\s*esac\b/.test(line)
      );
    return length === -1
      ? definitionAt({ file, lines, start })
      : lines.slice(start, start + length + 1).join("\n");
  }
  const closes =
    IS_OBJECTIVE_C.test(file) && OBJECTIVE_C_CLASS.test(lines[start] ?? "")
      ? lines.findIndex((line, index) => index > start && /^@end\b/.test(line))
      : -1;
  if (closes !== -1) {
    return lines.slice(start, closes + 1).join("\n");
  }
  const routine = IS_PASCAL.test(file) && pascalAt({ lines, start });
  if (routine) {
    return routine;
  }
  if (IS_PLIST.test(file) && PLIST_KEY.test(lines[start] ?? "")) {
    return settingAt({ lines, start });
  }
  const settings = HAS_ROWS.test(file) ? withoutRows({ file, lines }) : lines;
  const opens = openedBy({ file, line: settings[start] ?? "" });
  if (opens !== undefined) {
    const table = tableAt({ lines: settings, start, opens });
    const last = start + table.split("\n").length;
    return lines.slice(start, last).join("\n").trimEnd();
  }
  if (/\.ya?ml$/i.test(file) && !IS_COMMENT.test(lines[start] ?? "")) {
    const { block, text } = yamlTextAround({ lines, start }) ?? {};
    const script = block && scriptFileOf({ lines, block });
    // A `ConfigMap` holds whole files, each under its name.
    const [, held = ""] =
      /^\s*["']?([\w.-]+)["']?\s*:/.exec(lines[block?.first ?? -1] ?? "") ?? [];
    if (block && HAS_TABLES.test(held) && TABLE.test(lines[start] ?? "")) {
      const inside = lines.slice(0, block.last + 1);
      return tableAt({ lines: inside, start, opens: TABLE });
    }
    // A named part of a chart can be a script or the settings of a program as well.
    const isOther =
      block === undefined &&
      /\.tpl$/i.test(named) &&
      !IS_YAML_LINE.test(lines[start] ?? "");
    if (isOther) {
      return scriptPartAt({
        file: "run.sh",
        lines,
        start,
        block: namedPartAround({ lines, start }),
        repository,
      });
    }
    if (block === undefined || script === undefined) {
      const query = text && queryAt({ lines, start, text });
      return query ?? keyAt({ lines, start });
    }
    return scriptPartAt({ file: script, lines, start, block, repository });
  }
  if (file !== "" && IS_SQL.test(file)) {
    return statementAt({ lines, start });
  }
  const end = endByGrammar();
  if (end === undefined) {
    const { texts } = read();
    // The innermost, which comes after those it stands in.
    const inTree = texts?.findLast(
      ({ first, last }) => first < start && start <= last
    );
    // In a script that is no whole one to its grammar, one can be left out.
    const text =
      inTree ??
      (texts === undefined || IS_SCRIPT.test(file)
        ? (textAround({ lines, start }) ?? quotedAround({ file, lines, start }))
        : undefined);
    const query = text && queryAt({ lines, start, text });
    if (query) {
      return query;
    }
    const part =
      callFromName({ file, lines, start }) ?? clausesAt({ file, lines, start });
    const length =
      texts === undefined && !HAS_FIELDS.test(file)
        ? linesToEndWord({ file, lines: lines.slice(start) })
        : undefined;
    return length !== undefined && length > part.split("\n").length
      ? lines.slice(start, start + length).join("\n")
      : part;
  }
  // The grammar of a shell can take what comes after a pipeline for more words of it, without an error.
  // One of the lines that a command goes on over stands for itself.
  const isOfCommand = /\\\s*$/.test(lines[start - 1] ?? "");
  const isStart = IS_SCRIPT.test(file) && !isOfCommand;
  const others = isStart
    ? definitionAt({ file, lines, start }).split("\n").length
    : 1;
  let last = Math.max(end, start + others - 1);
  // Ruby's grammar has the text of a heredoc beside what it is given to.
  for (let index = start; index <= last; index += 1) {
    index = heredocEnd({ lines, index });
    last = Math.max(last, index);
  }
  return lines.slice(start, last + 1).join("\n");
}
