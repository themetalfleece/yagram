/**
 * Parts of files whose lines all stand at the edge, or further out than what they are in, so that
 * how they are indented does not tell where one ends: LaTeX, Nextflow, COBOL, Fortran and JCL.
 */

const TEX_LEVELS = [
  "part",
  "chapter",
  "section",
  "subsection",
  "subsubsection",
  "paragraph",
  "subparagraph",
];
const TEX_HEADING = new RegExp(
  String.raw`^\s*\\(${TEX_LEVELS.join("|")})\*?\s*[[{]`
);
const TEX_BEGIN = /^\s*\\begin\s*\{([^}]+)\}/;
/** What ends a paragraph in LaTeX. */
const TEX_ENDS = /^\s*(?:$|\\(?:item|begin|end|\[)|%)/;
/** What starts one: words, or a command that sets them. */
const TEX_TEXT =
  /^\s*(?:[^\s\\%&{}]|\\(?:text\w+|emph|underline|(?:no)?indent|(?:auto|foot)?cite\w*|(?:auto|c)?ref|gls|acr\w+|enquote)\b)/i;

/** The level of the heading on each line of LaTeX, Org or Typst. */
export function edgeHeadings({
  file,
  lines,
}: {
  file: string;
  lines: string[];
}): (number | undefined)[] | undefined {
  if (/\.(?:tex|ltx)$/i.test(file)) {
    return lines.map((line) => {
      const name = TEX_HEADING.exec(line)?.[1];
      return name === undefined ? undefined : TEX_LEVELS.indexOf(name);
    });
  }
  if (/\.org$/i.test(file)) {
    return lines.map((line) => /^(\*+)\s/.exec(line)?.[1]?.length);
  }
  if (/\.typ$/i.test(file)) {
    return lines.map((line) => /^(=+)\s/.exec(line)?.[1]?.length);
  }
  return undefined;
}

/** How many lines there are to the first that ends a part, or to the end of the file. */
function linesTo({
  lines,
  isEnd,
}: {
  lines: string[];
  isEnd: (line: string) => boolean;
}): number {
  const length = lines.findIndex((line, index) => index > 0 && isEnd(line));
  return length === -1 ? lines.length : length;
}

/** To the next item of the same list, or to where the list ends. Others can be within it. */
function linesOfItem(lines: string[]): number {
  let depth = 0;
  for (const [index, line] of lines.entries()) {
    if (index > 0 && depth === 0 && /^\s*\\item\b/.test(line)) {
      return index;
    }
    depth += line.split("\\begin{").length - 1;
    depth -= line.split("\\end{").length - 1;
    if (depth < 0) {
      return Math.max(1, index);
    }
  }
  return lines.length;
}

function linesOfTex(lines: string[]): number | undefined {
  const [first = ""] = lines;
  if (/^\s*\\item\b/.test(first)) {
    return linesOfItem(lines);
  }
  const name = TEX_BEGIN.exec(first)?.[1];
  if (name === undefined) {
    return TEX_TEXT.test(first)
      ? linesTo({
          lines,
          isEnd: (line) => TEX_ENDS.test(line) || TEX_HEADING.test(line),
        })
      : undefined;
  }
  let depth = 0;
  for (const [index, line] of lines.entries()) {
    depth += line.split(`\\begin{${name}}`).length - 1;
    depth -= line.split(`\\end{${name}}`).length - 1;
    if (depth <= 0) {
      return index + 1;
    }
  }
  return undefined;
}

/** A part of a process or a workflow in Nextflow: `script:`. */
const NEXTFLOW_LABEL = /^\s*[a-z]+:\s*(?:\/\/.*)?$/;

/** To the next label as far in, or to the brace that closes what the label is in. */
function linesOfLabel(lines: string[]): number | undefined {
  const [first = ""] = lines;
  if (!NEXTFLOW_LABEL.test(first)) {
    return undefined;
  }
  const indent = first.search(/\S/);
  let quote: string | undefined;
  let depth = 0;
  for (const [index, line] of lines.entries()) {
    const isCode = quote === undefined;
    if (
      index > 0 &&
      isCode &&
      depth === 0 &&
      NEXTFLOW_LABEL.test(line) &&
      line.search(/\S/) === indent
    ) {
      return index;
    }
    let code = "";
    for (const piece of line.split(/("""|''')/)) {
      if (quote === undefined && /^(?:"""|''')$/.test(piece)) {
        quote = piece;
      } else if (piece === quote) {
        quote = undefined;
      } else if (quote === undefined) {
        code += piece;
      }
    }
    const bare = code
      .replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, "")
      .replace(/\/\/.*$/, "");
    for (const [sign] of bare.matchAll(/[{}]/g)) {
      depth += sign === "{" ? 1 : -1;
      if (depth < 0) {
        return Math.max(1, index);
      }
    }
  }
  return undefined;
}

const JCL_STEP = /^\/\/\S*\s+EXEC\s/;
const JCL_DATA = /^\/\/\S*\s+(?:DD|JOB|SET|OUTPUT|JCLLIB|INCLUDE)\b/;

/** A step to the next one, or a data set to the next statement with a name. */
function linesOfJob(lines: string[]): number | undefined {
  const [first = ""] = lines;
  const ends = JCL_STEP.test(first)
    ? /^\/\/(?:\s*$|\S*\s+(?:EXEC|JOB|PROC|PEND)\b)/
    : /^\/\/(?:[^*\s]|\s*$|\s+(?:EXEC|JOB|SET|INCLUDE)\b)/;
  if (!JCL_STEP.test(first) && !JCL_DATA.test(first)) {
    return undefined;
  }
  const length = linesTo({ lines, isEnd: (line) => ends.test(line) });
  // The remarks before the next one are of that.
  return (
    lines.slice(0, length).findLastIndex((line) => !line.startsWith("//*")) + 1
  );
}

/** The clauses and functions of MATLAB, whose help stands at the edge below the first line. */
function linesOfMatlab(lines: string[]): number | undefined {
  if (!/^function\b/.test(lines[0] ?? "")) {
    return undefined;
  }
  const length = linesTo({
    lines,
    isEnd: (line) => /^(?:function|classdef)\b/.test(line),
  });
  // The remarks before the next one are of that, unless nothing parts them from this one.
  const last = lines
    .slice(0, length)
    .findLastIndex((line) => !/^\s*(?:%.*)?$/.test(line));
  return last + 1;
}

/** A routine of assembly, to the next label that is not one within it: `.loop:` or `1:`. */
function linesOfLabelled(lines: string[]): number | undefined {
  const label = /^[A-Za-z_$?@][\w$?@]*:/;
  return label.test(lines[0] ?? "")
    ? linesTo({ lines, isEnd: (line) => label.test(line) })
    : undefined;
}

/** A block of Org to its end, or a paragraph of Org or Typst to the empty line after it. */
function linesOfNotes(lines: string[]): number | undefined {
  const [first = ""] = lines;
  const block = /^\s*#\+begin_(\w+)/i.exec(first)?.[1]?.toLowerCase();
  if (block !== undefined) {
    const ends = `#+end_${block}`;
    const last = lines.findIndex((line) => line.trim().toLowerCase() === ends);
    return last === -1 ? undefined : last + 1;
  }
  return /^[A-Za-z\u{80}-\u{10FFFF}]/u.test(first) && !/[({[]\s*$/.test(first)
    ? linesTo({ lines, isEnd: (line) => /^(?:\s*$|[*=]+\s|#)/.test(line) })
    : undefined;
}

const FORTRAN_TYPE = String.raw`(?:(?:INTEGER|REAL|DOUBLE\s*PRECISION|COMPLEX|LOGICAL|CHARACTER|RECURSIVE)\S*\s+)`;
const FORTRAN_ROUTINE = new RegExp(
  String.raw`^\s*${FORTRAN_TYPE}*(?:SUBROUTINE|FUNCTION|PROGRAM|BLOCK\s*DATA)\b`,
  "i"
);
const FORTRAN_END =
  /^\s*END(?:\s*(?:SUBROUTINE|FUNCTION|PROGRAM|BLOCK\s*DATA)\b.*)?\s*$/i;

/** A routine of Fortran 77 to its end, or a loop to the label it names. */
function linesOfFortran(lines: string[]): number | undefined {
  const [first = ""] = lines;
  const code = first.slice(6);
  const label = /^\s*(?:\w+\s*:\s*)?DO\s+(\d+)\b/i.exec(code)?.[1];
  const isEnd = (line: string) =>
    label === undefined
      ? FORTRAN_END.test(line.slice(6))
      : Number(/^[\s\d]{5}/.exec(line)?.[0]) === Number(label);
  if (label === undefined && !FORTRAN_ROUTINE.test(code)) {
    return undefined;
  }
  const last = lines.findIndex((line, index) => index > 0 && isEnd(line));
  return last === -1 ? undefined : last + 1;
}

/** How many lines what starts on the first of these has, where that is known. */
export function linesAtEdge({
  file,
  lines,
}: {
  file: string;
  lines: string[];
}): number | undefined {
  if (/\.(?:tex|ltx)$/i.test(file)) {
    return linesOfTex(lines);
  }
  if (/\.nf$/i.test(file)) {
    return linesOfLabel(lines);
  }
  if (/\.jcl$/i.test(file)) {
    return linesOfJob(lines);
  }
  if (/\.m$/i.test(file)) {
    return linesOfMatlab(lines);
  }
  if (/\.(?:asm|nasm|s)$/i.test(file)) {
    return linesOfLabelled(lines);
  }
  if (/\.(?:org|typ)$/i.test(file)) {
    return linesOfNotes(lines);
  }
  return IS_FIXED_FORTRAN.test(file) ? linesOfFortran(lines) : undefined;
}

export const IS_COBOL = /\.(?:cbl|cob|cobol|cpy)$/i;
/** Six columns for a number or a tag, and one that says what the line is. */
const COBOL_LINE = /^[^\t]{6}(?:[ */$dD-]|$)/;
const IS_FIXED_FORTRAN = /\.(?:f|for|ftn|f77)$/i;
/** Six columns for a label and the sign of a line that goes on. */
const FORTRAN_LINE = /^(?:[cC*!]|[\s\d]{5}|\s*$|\t)/;

/** Whether a file is written on cards: a tag or a row of stars on some lines says nothing. */
function isOnCards({ lines, card }: { lines: string[]; card: RegExp }) {
  const written = lines.filter((line) => line.trim() !== "");
  const fitting = written.filter((line) => card.test(line));
  return fitting.length >= written.length * 0.8;
}

/**
 * The lines of COBOL and Fortran without the numbers, labels and remarks that stand further out than
 * the code. Nothing for a file in another language.
 */
export function withoutCardColumns({
  file,
  lines,
}: {
  file: string;
  lines: string[];
}): string[] | undefined {
  if (IS_FIXED_FORTRAN.test(file)) {
    return isOnCards({ lines, card: FORTRAN_LINE })
      ? lines.map((line) => {
          if (/^[cC*!]/.test(line)) {
            return "";
          }
          const isGoingOn = /^ {5}[^ 0]/.test(line);
          return line
            .replace(/^[ \d]{5}./, "      ")
            .replace(/^/, isGoingOn ? " ".repeat(66) : "");
        })
      : lines;
  }
  if (!IS_COBOL.test(file)) {
    return undefined;
  }
  if (!isOnCards({ lines, card: COBOL_LINE })) {
    return lines.map((line) => (/^(?:\s*\*>|[*/])/.test(line) ? "" : line));
  }
  return lines.map((line) =>
    /^(?:\*|.{6}[*/$])/.test(line) ? "" : line.slice(6).replace(/^\S/, " ")
  );
}

/** The levels of COBOL's divisions, sections and paragraphs, in lines without their columns. */
export function cobolHeadings(lines: string[]): (number | undefined)[] {
  // In free format all can stand at the edge, and a paragraph is a name alone.
  const isFree = lines.some((line) => /^\S/.test(line));
  const starts = isFree ? /^\s*[\w-]+\s*\.\s*$/ : /^ {1,4}[\w-]+\s*\.(?:\s|$)/;
  return lines.map((line) => {
    if (/^\s*[\w-]+\s+DIVISION\b/i.test(line)) {
      return 1;
    }
    if (/^\s*[\w-]+\s+SECTION\b/i.test(line)) {
      return 2;
    }
    const isParagraph =
      starts.test(line) &&
      !/^\s*(?:END-[\w-]+|EXIT|GOBACK|CONTINUE|ELSE)\s*\./i.test(line);
    return isParagraph ? 3 : undefined;
  });
}
