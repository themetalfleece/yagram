/**
 * Parts that a word of their own closes, in the languages that have no grammar here: `End Sub`,
 * `end process;`, `ENDFORM`. Labels, remarks and the words between stand at the edge in many of them.
 */

/** The words a line starts with, after which a name can stand and what it takes. */
const FIRST_WORDS =
  /^\s*(?:\w+\s*:\s*)?((?:[\w$]+(?:\s+|(?=[^\w\s=.]|$))){1,5})/;
/** What only names a part: `Exit Sub`, `Declare Function`, or an end itself. */
const NAMES_ONLY =
  /^\s*(?:end|exit|goto|return|call|leave|next|raise|declare|import|external|use|wait|perform)/i;

/** A line that closes a part, with its kind or its name, or with neither. `end_row = 1` closes none. */
const END = /^\s*end(?:[ \t_-]*([\w$]+)(?![\w$]|\s*=)|\s*[;.]?\s*$)/i;

/** Where `end` alone closes a `begin` within a part, and never the part. */
const IS_VERILOG = /\.s?vh?$/i;

/** Where a routine can be declared in one place and written in another, as in a header. */
const HAS_DECLARATIONS = /\.(?:vhdl?|ad[abs])$/i;
/** What always has a body there, over which signals and variables can be declared without an `is`. */
const HAS_BODY = /^\s*component\b|\b(?:process|generate|block)\b/i;

/** Whether what starts here is only declared: its `;` comes before the `is` that opens a body. */
function isDeclaration({ file, lines }: { file: string; lines: string[] }) {
  if (!HAS_DECLARATIONS.test(file) || HAS_BODY.test(lines[0] ?? "")) {
    return false;
  }
  let depth = 0;
  const text = lines.join("\n").replace(/--.*/g, "");
  for (const [sign] of text.matchAll(/[();]|\b(?:is|begin|then|loop)\b/gi)) {
    if (sign === "(" || sign === ")") {
      depth += sign === "(" ? 1 : -1;
    } else if (depth <= 0) {
      return sign === ";";
    }
  }
  return true;
}

/** A step of SAS, or a macro, and the end of one. */
const SAS_START = /^\s*(?:data\s+[\w.&%"']|proc\s+\w|%macro\s|%mend\b)/i;

/**
 * A macro of SAS goes to its `%mend`. A step goes to its `run;` or `quit;`, or to the next step, which
 * ends it too, and any other statement to its `;`.
 */
function linesOfSas(lines: string[]): number | undefined {
  const code = lines
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, (remark) => remark.replace(/[^\n]/g, " "))
    .replace(/"[^"\n]*"|'[^'\n]*'/g, (text) => text.replace(/;/g, " "))
    .split("\n");
  const [first = ""] = code;
  if (/^\s*%macro\s/i.test(first)) {
    let depth = 0;
    const end = code.findIndex((line) => {
      depth += line.match(/%macro\s/gi)?.length ?? 0;
      depth -= line.match(/%mend\b/gi)?.length ?? 0;
      return depth <= 0;
    });
    return end === -1 ? undefined : end + 1;
  }
  if (!SAS_START.test(first)) {
    // A statement goes to its `;`, however far in its clauses stand.
    const closes = code.findIndex((line) => line.includes(";"));
    return closes < 1 ? undefined : closes + 1;
  }
  const next = code.findIndex(
    (line, index) => index > 0 && SAS_START.test(line)
  );
  const step = next === -1 ? code : code.slice(0, next);
  const quit = step.findIndex((line) => /(?:^|;)\s*quit\s*;/i.test(line));
  const run = step.findIndex((line) =>
    /(?:^|;)\s*run(?:\s+cancel)?\s*;/i.test(line)
  );
  const end = /^\s*proc\s/i.test(first) && quit !== -1 ? quit : run;
  if (end !== -1) {
    return end + 1;
  }
  return next === -1 ? undefined : next;
}

/** How many lines there are to the one that closes what the first opens, by the word it closes. */
export function linesToEndWord({
  file,
  lines,
}: {
  file: string;
  lines: string[];
}): number | undefined {
  const [first = ""] = lines;
  const ofSas = /\.sas$/i.test(file) ? linesOfSas(lines) : undefined;
  if (ofSas !== undefined) {
    return ofSas;
  }
  if (NAMES_ONLY.test(first) || isDeclaration({ file, lines })) {
    return undefined;
  }
  const words = (FIRST_WORDS.exec(first)?.[1] ?? "")
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => /^[a-z]/.test(word));
  const indent = first.search(/\S/);
  // Only the first word that something closes, which is the kind before the name.
  for (const word of words) {
    const length = linesToEndOf({ file, lines, word, indent });
    if (length !== undefined) {
      return length;
    }
  }
  return undefined;
}

function linesToEndOf({
  file,
  lines,
  word,
  indent,
}: {
  file: string;
  lines: string[];
  word: string;
  indent: number;
}): number | undefined {
  const opens = new RegExp(
    String.raw`^\s*(?:[\w$]+\s*:?\s+){0,3}?${word}\b`,
    "i"
  );
  /** The lines that opened what is not closed yet. */
  const open: string[] = [];
  for (const [index, line] of lines.entries()) {
    if (line.trim() === "" || line.search(/\S/) > indent) {
      continue;
    }
    const end = END.exec(line);
    if (end !== null && end[1] === undefined && IS_VERILOG.test(file)) {
      continue;
    }
    if (end !== null) {
      const [, closed = word] = end;
      if (end[1] === undefined && line.search(/\S/) < indent) {
        // It closes what this one is in.
        return undefined;
      }
      const isOfLast =
        closed.toLowerCase() === word ||
        open.at(-1)?.split(/\W+/).includes(closed);
      if (isOfLast) {
        open.pop();
      }
      if (open.length === 0) {
        // An `end` alone is one that tells nothing more than how far in it stands.
        return end[1] === undefined ? undefined : index + 1;
      }
    } else if (index === 0 || (!NAMES_ONLY.test(line) && opens.test(line))) {
      // One that ends on its line opens nothing: `if (a) goto 10`, or `function f return x;`.
      const isWhole =
        index > 0 &&
        (isDeclaration({ file, lines: lines.slice(index) }) ||
          (word === "if" && !/\bthen\b\W*$/i.test(line)));
      if (!isWhole) {
        open.push(line);
      }
    }
  }
  return undefined;
}
