/** Reads the enums of a database out of SQL. */
import { bracketAt } from "../brackets.ts";
import { STRING, withoutComments } from "../comments.ts";
import { type Listed, NONE, PARTLY, SEVERAL, whole } from "./listed.ts";

/** SQL without its comments, among them those that end a line. */
function sqlOf(text: string): string {
  // Elixir and Kotlin have statements between three quotes, which are no comment here.
  const written = text.replaceAll('"""', "\n");
  return withoutComments({ text: written, hasHashComments: false }).replace(
    new RegExp(`(${STRING.source})|--[^\n]*`, "g"),
    (_, string: string | undefined) => string ?? ""
  );
}

/** One word of a name, with the quotes it can have. */
function wordIn(word: string): string {
  return `"?${RegExp.escape(word)}"?`;
}

/** A name in a statement that makes it, which can say more of what it stands in: `"public"."status"`. */
function nameIn(list: string): string {
  return `(?:"?\\w+"?\\.)?${list.split(".").map(wordIn).join("\\.")}`;
}

/** Where SQL makes an enum of a name. */
function madeInSql(name: string): RegExp {
  return new RegExp(
    `\\bcreate\\s+type\\s+${name}\\s+as\\s+enum\\s*(?=\\()`,
    "gi"
  );
}

/** Whether SQL gives an enum another value or another name, or another enum its name. */
function isAltered({ sql, name }: { sql: string; name: string }): boolean {
  return new RegExp(
    `\\balter\\s+type\\s+${name}\\s+(?:(?:add|rename)\\s+value|rename\\s+to\\b)|\\brename\\s+to\\s+${name}(?!\\w)`,
    "i"
  ).test(sql);
}

/** Whether a migration changes an enum that another one made, or makes it anew. */
export function isMigratedIn({
  text,
  list,
}: {
  text: string;
  list: string;
}): boolean {
  const sql = sqlOf(text);
  // The one that made it can say what it stands in where the next does not.
  const at = list.lastIndexOf(".") + 1;
  const holder = list.slice(0, at).split(".").filter(Boolean);
  const name =
    at === 0
      ? nameIn(list)
      : `(?:${holder.map(wordIn).join("\\.")}\\.)?${wordIn(list.slice(at))}`;
  return isAltered({ sql, name }) || madeInSql(name).test(sql);
}

/** The strings between the brackets of an enum, which hold nothing else. */
function stringsIn(inside: string): Listed {
  const string = /'([^'\\\n]+)'/;
  const isWhole = new RegExp(
    `^\\s*(?:${string.source}\\s*(?:,\\s*(?=')|$))*$`
  ).test(inside);
  return isWhole
    ? whole([...inside.matchAll(/'([^']+)'/g)].map(([, name]) => name))
    : PARTLY;
}

/** The values of an enum that SQL makes. */
export function readSql({
  text,
  list,
}: {
  text: string;
  list: string;
}): Listed {
  const sql = sqlOf(text);
  const name = nameIn(list);
  const [made, another] = sql.matchAll(madeInSql(name));
  if (made === undefined) {
    return NONE;
  }
  if (another !== undefined) {
    return SEVERAL;
  }
  return isAltered({ sql, name })
    ? PARTLY
    : stringsIn(
        bracketAt(sql.slice(made.index + made[0].length))?.inside ?? ""
      );
}
