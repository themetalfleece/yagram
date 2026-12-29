/** Where a statement of SQL ends, in the ways Postgres, MySQL, SQL Server, Oracle and SQLite write them. */

/** Texts, whose words mean nothing here: `'it''s'`, by what a backslash is in them. */
const TEXTS = {
  /** It has the next letter mean itself, as in `'it\'s'` of MySQL, which also has `"it's"`. */
  escapes: /'(?:''|\\[\s\S]|[^'\\])*'|"(?:""|\\[\s\S]|[^"\\])*"|#[^\n]*/,
  /** It is a letter like any other, as in `'D:\Exports\'`. */
  plain: /'(?:''|[^'])*'/,
  /** Nobody says which: `\'` counts where the text clearly goes on, as in `'can\'t'` or `'the buyers\' names'`. */
  unknown:
    /'(?:''|\\'(?=[\p{L}\p{N}_]|'(?!'))|(?<=s)\\'(?=\s+[\p{L}\p{N}_])|[^'])*'/u,
};

/** A text of Postgres that has escapes, whatever the others of its file have. */
const ESCAPED = /\be'(?:''|\\[\s\S]|[^'\\])*'/gi;

/** Comments, those of dbt's templates too, and the texts of Oracle's `q'[...]'`, of Postgres's `E'it\'s'` and between its `$$`. */
const ALWAYS = [
  /--[^\n]*/,
  /\/\*[\s\S]*?\*\//,
  /\{#[\s\S]*?#\}/,
  /\bn?q'(?:\[[\s\S]*?\]|\{[\s\S]*?\}|\([\s\S]*?\)|<[\s\S]*?>|(?<sign>[^\s\w[{(<])[\s\S]*?\k<sign>)'/,
  ESCAPED,
  /(?<dollar>\$\w*\$)[\s\S]*?\k<dollar>/,
];
/** Quoted names, and the words and signs that say how a statement is built. */
const SAYS =
  /"[^"]*"|`[^`]*`|\bend\s+case\b|\b(?:begin|case|end)\b|;|^(?:go|\/)[ \t]*$/;

/** How the comments, texts and words of a file are found. */
export type SqlReading = {
  /** What says nothing of how a statement is built. */
  withoutWords: RegExp;
  /** The same, and then what does. */
  token: RegExp;
  /** Whether it is of SQL Server, where a routine takes all up to `go`. Nobody says so in some. */
  isSqlServer: boolean | undefined;
};

function readingWith({
  texts,
  isSqlServer,
}: {
  texts: RegExp;
  isSqlServer: boolean | undefined;
}): SqlReading {
  const wordless = [...ALWAYS, texts].map(({ source }) => source).join("|");
  return {
    withoutWords: new RegExp(wordless, "giu"),
    token: new RegExp(`${wordless}|${SAYS.source}`, "gimu"),
    isSqlServer,
  };
}

const READINGS = {
  escapes: readingWith({ texts: TEXTS.escapes, isSqlServer: false }),
  plain: readingWith({ texts: TEXTS.plain, isSqlServer: true }),
  unknown: readingWith({ texts: TEXTS.unknown, isSqlServer: undefined }),
};

/** What only MySQL and MariaDB write. A remark can have a word in backticks anywhere. */
const IS_MYSQL =
  /^[ \t]*delimiter\s|\bengine\s*=\s*\w|\bauto_increment\b|\bsignal\s+sqlstate\b|\bon\s+duplicate\s+key\b|\binsert\s+ignore\b|\b(?:un)?lock\s+tables\b|^[^'"\n*-]*`\w+`/im;
/** What only SQL Server writes. */
const IS_SQL_SERVER =
  /^[ \t]*go[ \t]*$|\bset\s+nocount\b|\bdeclare\s+@\w|\bnvarchar\b|\bdbo\.|\[dbo\]|^[ \t]*(?:create|alter)\s+proc\b/im;

/** `can\'t`: were this the end of the text, no word would stand right after it. */
const HAS_ESCAPED = /\\'\p{L}/u;

/** How to read a file of SQL, by the database that it shows it is for. */
export function readingOf(file: string): SqlReading {
  if (IS_MYSQL.test(file)) {
    return READINGS.escapes;
  }
  if (IS_SQL_SERVER.test(file)) {
    return READINGS.plain;
  }
  const doesEscape = HAS_ESCAPED.test(file.replace(ESCAPED, ""));
  return doesEscape ? READINGS.escapes : READINGS.unknown;
}

/** What `begin` starts is a transaction then, and no block. */
const OF_TRANSACTION =
  /^\s*(?:;|$|(?:transaction|tran|work|isolation|read)\b)/i;
/** `end if;` closes what `if` opened, which is inside a block already. */
const OF_INNER = /^\s+(?:if|loop|while|repeat|for)\b/i;
/** An export of MySQL also says who made it, as in "DEFINER=`root`@`localhost`". */
const ROUTINE =
  /^\s*(?:create|alter)\s+(?:or\s+(?:replace|alter)\s+)?(?:definer\s*=\s*\S+(?:\s*@\s*\S+)?\s+)?(?:\w+\s+)?(?:function|procedure|proc|trigger|event)\b/i;
/** Oracle has what a routine declares, each with its `;`, before its `begin`. */
const BEGINS_LATER =
  /^(?:(?!\n\s*(?:create|alter|drop|go|do)\b|\n\/)[\s\S])*?\n\s*begin\b(?!\s*;)/i;

/** A `delimiter` of MySQL, which ends a routine there: `END //`, `END$$`, `END |`. */
const DELIMITER = /^\s*(?:\/\/|\$\$|\|{1,2})[ \t]*(?:\n|$)/;

/** What SQL Server has. A routine there needs no `begin`, and takes all up to `go`. */
const OF_SQL_SERVER = /@\w|\bset\s+nocount\b|^[ \t]*go[ \t]*$/im;
/**
 * How a routine starts there: with an `@` in what it is given, or an `as` before what it does. MySQL has
 * variables with an `@` too, but only in what a routine does, Snowflake names a `language`, and
 * BigQuery has a bracket after its `as`.
 */
const HEAD_OF_SQL_SERVER =
  /^(?:(?!\b(?:begin|for\s+each|language|set)\b|;)[\s\S])*?(?:@\w|\bas\b(?!\s*(?:[;(]|language\b|$)))/i;

/** How many lines the statement takes that starts with this text. */
export function linesOfStatement(
  text: string,
  { withoutWords, token, isSqlServer }: SqlReading = readingOf(text)
): number {
  let depth = 0;
  let hasBody = false;
  const isRoutine = ROUTINE.test(text);
  // A later statement can be of another kind, and an address in a string has an `@` too.
  const [own = ""] = text
    .replace(withoutWords, "")
    .split(/\n(?=\s*(?:create|alter)\s)/i);
  const goesOnToGo =
    isRoutine &&
    (isSqlServer ?? OF_SQL_SERVER.test(own)) &&
    HEAD_OF_SQL_SERVER.test(own);
  for (const { 0: found, index } of text.matchAll(token)) {
    const word = found.toLowerCase();
    const after = index + found.length;
    const rest = text.slice(after, after + 40);
    if (word === "case" || (word === "begin" && !OF_TRANSACTION.test(rest))) {
      depth += 1;
      hasBody ||= word === "begin";
    } else if (word.startsWith("end") && !OF_INNER.test(rest)) {
      depth -= 1;
      if (depth <= 0 && isRoutine && DELIMITER.test(rest)) {
        return text.slice(0, after).split("\n").length;
      }
    } else if (word.startsWith("$")) {
      hasBody = true;
    }
    const isBetween = /^(?:go|\/)\s*$/.test(word);
    const isEnd =
      depth <= 0 &&
      (isBetween ||
        (word === ";" &&
          !goesOnToGo &&
          !(!hasBody && isRoutine && BEGINS_LATER.test(text.slice(after)))));
    if (isEnd) {
      const end = isBetween ? text.slice(0, index).trimEnd().length : after;
      return text.slice(0, end).split("\n").length;
    }
  }
  return text.trimEnd().split("\n").length;
}

/** A part of a `with` after its first: `paid as (`, also right after the one before: `), paid as (`. */
const NAMED_QUERY =
  /^\s*(?:\)\s*)?(?:,\s*)?["`[]?\w+["`\]]?\s*(?:\([^)]*\)\s*)?as\s*(?:(?:not\s+)?materialized\s*)?\(/i;

/** One of several, such as what a function is given: `'0 3 * * *',`. */
const IS_ITEM = /,\s*$/;
/** What a clause starts with, whose list goes on over the next lines. */
const CLAUSE =
  /^\s*(?:select|with|from|where|group|order|partition|insert|values|returning|set|on|using|window)\b/i;

/** What opens the brackets of a call, and not those of a list such as an `enum` or an `in`. */
const OPENS_CALL = /(?<=\w)(?<!\b(?:any|enum|in|row|set|values))\s*\(\s*$/i;
/** The text a call is given first, which is what it is known by: `'clean-up',`. */
const IS_NAME =
  /^\s*(?:\w+\s*(?:=>|:=)\s*)?[a-z]?'[^']*'\s*,\s*(?:--.*|\/\*.*\*\/\s*)?$/i;

/** What a line goes on with after the bracket that it closes: `) with check (`, `) returns table (`. */
const GOES_ON_AFTER =
  /^\s*\)\s*(?:as\s*(?:\$|'|begin\b)|(?:select|with|from|where|group|order|having|partition|insert|update|delete|merge|union|values|returning|returns|language|set|on|using|window|tablespace|when|then|or|and)\b)/i;

/**
 * How many lines a part of a statement takes that brackets hold: a line inside them goes on to
 * where they close, and so does what a `with` names. Nothing for any other line.
 */
export function linesInBrackets({
  before,
  text,
  reading,
}: {
  /** What the statement says before, without words that mean nothing here. */
  before: string;
  text: string;
  reading: SqlReading;
}): number | undefined {
  const outside = before.split("(").length - before.split(")").length;
  const isNamed = /\bwith\b/i.test(before) && NAMED_QUERY.test(text);
  if (outside <= 0 && !isNamed) {
    return undefined;
  }
  if (!isNamed && GOES_ON_AFTER.test(text)) {
    return linesInBrackets({
      before: `${before})`,
      text: text.replace(")", " "),
      reading,
    });
  }
  // Of the same lines, so that the count holds.
  const bare = text.replace(reading.withoutWords, (found) =>
    found.replace(/[^\n]/g, " ")
  );
  // One before the name closes the query before.
  const said = isNamed ? bare.replace(/^(\s*)\)/, "$1 ") : bare;
  const [line = ""] = said.split("\n");
  // The name of a job stands for all of it: two of them start with the same line.
  const isNameOfCall =
    OPENS_CALL.test(before) && IS_NAME.test(text.split("\n")[0] ?? "");
  if (!isNamed && !isNameOfCall && IS_ITEM.test(line) && !CLAUSE.test(line)) {
    const isWhole = line.split("(").length === line.split(")").length;
    if (isWhole) {
      return 1;
    }
  }
  let depth = 0;
  for (const { 0: bracket, index } of said.matchAll(/[()]/g)) {
    depth += bracket === "(" ? 1 : -1;
    const count = said.slice(0, index).split("\n").length;
    if (depth === 0 && isNamed) {
      return count;
    }
    if (depth < 0) {
      // A line that only closes them is of what they are in.
      const before = said.slice(0, index).split("\n").at(-1) ?? "";
      return before.trim() === "" ? Math.max(1, count - 1) : count;
    }
  }
  return undefined;
}

/** A routine of an Oracle package or type, which says no `create`: `PROCEDURE close_old IS`. */
const MEMBER =
  /^\s*(?:(?:constructor|final|map|member|order|overriding|static)\s+)*(?:function|procedure)\s+\w/i;
/** Such a routine that has a body, and what starts and ends the blocks in one. */
const MEMBER_TOKEN =
  /\b(?:function|procedure)\b[^;]*?\b(?:as|is)\b(?!\s+(?:external|language)\b)|\bend\s+case\b|\b(?:begin|case|end)\b|;/gi;

/**
 * How many lines a routine of a package takes, to the `end` of its body, past the routines that it
 * declares itself. Nothing for any other text, and for a routine that is only announced.
 */
export function linesOfMember(
  text: string,
  { withoutWords }: SqlReading
): number | undefined {
  if (!MEMBER.test(text)) {
    return undefined;
  }
  // Of the same lines, so that the count holds.
  const bare = text.replace(withoutWords, (found) =>
    found.replace(/[^\n]/g, " ")
  );
  const open: string[] = [];
  let routines = 0;
  for (const { 0: found, index } of bare.matchAll(MEMBER_TOKEN)) {
    const word = found.toLowerCase();
    const after = index + found.length;
    if (/^(?:function|procedure)/.test(word)) {
      routines += 1;
    } else if (word === ";" && routines === 0) {
      return undefined;
    } else if (word === "case" || word === "begin") {
      open.push(word);
    } else if (
      word.startsWith("end") &&
      !OF_INNER.test(bare.slice(after, after + 40))
    ) {
      const isBody = open.pop() === "begin" && open.length === 0;
      routines -= isBody ? 1 : 0;
      if (isBody && routines === 0) {
        return bare.slice(0, after).split("\n").length;
      }
    }
  }
  return undefined;
}
