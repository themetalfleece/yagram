import type { SqlReading } from "./sql-statements.ts";

/**
 * Where a block of a routine in SQL ends. The words that open and close one tell it, since every
 * database and every formatter has its own way to break and indent the lines between them.
 */

/** Every end of one, and the words that open one or announce that another word will. `a.end` is a column. */
const TOKEN =
  /(?<!\.)\bend\s+(?:case|for|foreach|if|loop|repeat|while)\b|(?<!\.)\b(?:begin|case|do|elseif|elsif|end|for|foreach|if|loop|repeat|then|while)\b|;/gi;
/** What `begin` starts is a transaction then, and no block. */
const OF_TRANSACTION =
  /\s*(?:;|$|(?:transaction|tran|work|isolation|read)\b)/iy;
/** A line that starts a block, or says what one goes through. It can have a label. */
const STARTS_BLOCK =
  /^\s*(?:<<\s*\w+\s*>>\s*|\w+\s*:\s*)?(?:begin|case|for|foreach|if|loop|repeat|while)\b/i;
/** A label over what a block declares first, each with its `;`. The label is of all of it. */
const DECLARES_FIRST = /^\s*<<\s*\w+\s*>>\s*declare\b/i;

/** A name that can be any word: `"end"`, `` `begin` `` or `[case]`. */
const QUOTED_NAME = /"[^"]*"|`[^`]*`|\[\w+\]/g;
/** SQL Server says no `then`, and often no `;`, so only these tell where they end there. */
const CLOSES_ANYWHERE = /^\s*(?:begin|case)\b/i;

/** The text without what says nothing of its blocks, in as many lines and letters. */
function bareOf({
  text,
  reading,
}: {
  text: string;
  reading: SqlReading;
}): string {
  return text
    .replace(reading.withoutWords, (found) => found.replace(/[^\n]/g, " "))
    .replace(QUOTED_NAME, (found) => found.replace(/[^\n]/g, " "));
}

/** Whether the `begin` before this place is of a transaction. A long remark can stand between. */
function isOfTransaction(text: string, at: number): boolean {
  OF_TRANSACTION.lastIndex = at;
  return OF_TRANSACTION.test(text);
}

function linesTo({ text, end }: { text: string; end: number }): number {
  return text.slice(0, end).split("\n").length;
}

/**
 * How many lines a block takes that starts with this text, such as a loop or a condition with all its
 * branches. Nothing for what starts none, or for one that nothing closes.
 */
export function linesOfBlock(
  text: string,
  reading: SqlReading
): number | undefined {
  const declaresFirst = DECLARES_FIRST.test(text);
  if (
    !(STARTS_BLOCK.test(text) || declaresFirst) ||
    (reading.isSqlServer && !CLOSES_ANYWHERE.test(text))
  ) {
    return undefined;
  }
  const bare = bareOf({ text, reading });
  let depth = 0;
  /** Whether what is open is a `case` that the condition of the block says first. */
  let isOfCondition = false;
  /** What waits for the word that opens its block, by how deep it stands: `if` for a `then`. */
  const awaited = new Map<number, string>();
  for (const { 0: found, index } of bare.matchAll(TOKEN)) {
    const word = found.toLowerCase();
    const after = index + found.length;
    const rest = bare.slice(after, after + 40);
    const waits = awaited.get(depth);
    if (word === ";") {
      if (depth === 0 && !declaresFirst) {
        // It is a statement of one line, or `FOR EACH ROW` and the like.
        return undefined;
      }
      awaited.delete(depth);
    } else if (word.startsWith("end")) {
      depth -= 1;
      if (depth <= 0 && !isOfCondition) {
        return linesTo({ text: bare, end: after });
      }
      isOfCondition &&= depth > 0;
    } else if (/^(?:if|elseif|elsif|for|foreach|while)$/.test(word)) {
      awaited.set(depth, word);
    } else if (word === "case") {
      isOfCondition ||= depth === 0 && waits !== undefined;
      depth += 1;
    } else if (word === "begin" && depth === 0 && waits !== undefined) {
      // Of SQL Server, though the file does not show it.
      return undefined;
    } else if (
      word === "loop" ||
      (word === "repeat" && !/^\s*\(/.test(rest)) ||
      (word === "begin" && !isOfTransaction(bare, after)) ||
      (word === "then" && waits === "if") ||
      (word === "do" && /^(?:for|foreach|while)$/.test(waits ?? ""))
    ) {
      awaited.delete(depth);
      depth += 1;
    }
  }
  return undefined;
}

/** What Oracle ends with an `end` of its own, past those of the routines or sections in it. */
const HOLDS_ROUTINES =
  /^\s*create\s+(?:or\s+replace\s+)?(?:(?:non)?editionable\s+)?(?:package|type\s+body|trigger\b[^;]*?\bcompound\s+trigger)\b/i;
/** A routine of Oracle that declares others before its own `begin`. */
const DECLARES_ROUTINES =
  /^\s*create\s+(?:or\s+replace\s+)?(?:(?:non)?editionable\s+)?(?=(?:function|procedure)\b(?:(?!\bbegin\b)[^;])*?\b(?:as|is)\b(?:(?!\bbegin\b)[\s\S])*?\n\s*(?:function|procedure)\s+\w)/i;
/** The start of the statement after one that nothing closes. */
const NEXT = /\n[ \t]*(?:\/[ \t]*(?:\n|$)|(?:create|alter|drop|grant)\b)/i;
const OUTER_TOKEN = /\bend\s+case\b|\b(?:begin|case|end)\b/gi;
const OF_INNER = /^\s+(?:for|if|loop|repeat|while)\b/i;

/** The lines of what holds routines, to its own `end`, which can also close what it does first. */
function linesOfHolder(bare: string): number | undefined {
  const next = NEXT.exec(bare)?.index ?? bare.length;
  let depth = 0;
  let last: number | undefined;
  for (const { 0: found, index } of bare.slice(0, next).matchAll(OUTER_TOKEN)) {
    const after = index + found.length;
    if (!found.toLowerCase().startsWith("end")) {
      depth += 1;
    } else if (!OF_INNER.test(bare.slice(after, after + 40))) {
      last = linesTo({ text: bare, end: after });
      if (depth === 0) {
        return last;
      }
      depth -= 1;
    }
  }
  return last;
}

/** How many lines something of Oracle takes that has routines in it. Nothing for any other text. */
export function linesOfOracle({
  text,
  reading,
  linesOfRoutine,
}: {
  text: string;
  reading: SqlReading;
  /** The lines of a routine without its `create`, past those that it declares. */
  linesOfRoutine: (text: string) => number | undefined;
}): number | undefined {
  if (!/^\s*create\b/i.test(text)) {
    return undefined;
  }
  const bare = bareOf({ text, reading });
  if (HOLDS_ROUTINES.test(bare)) {
    return linesOfHolder(bare);
  }
  const [, create] = /^(\s*create\b)/i.exec(bare) ?? [];
  const declares = DECLARES_ROUTINES.exec(bare)?.[0];
  return create === undefined || declares === undefined
    ? undefined
    : linesOfRoutine(text.slice(declares.length));
}
