import { lettersIn } from "#config/letters.ts";
import type { PageActor } from "#config/page-map.types.ts";
import { plainText } from "../FormattedText/FormattedText.data.ts";
import type { SequenceRow } from "./SequenceDrawing.types.ts";

/** Sizes in the drawing's units. */
const LEAST_COLUMN = 210;
export const HEAD = { gap: 34, top: 12, lineHeight: 18 };
const LINE_HEIGHT = 18;
const ROW_GAP = 26;
/** About how wide a letter of a message is. */
const LETTER = 7.4;
/** And one of an actor's title. */
const TITLE_LETTER = 9.4;
/** How far work of its own reaches to the right of its column. */
export const LOOP = 44;
/** Where its words start. */
export const LOOP_TEXT = LOOP - 18;

/** How wide each column is, so the longest title fits its head. */
export function columnFor(actors: { title: string; summary: string[] }[]) {
  const text = Math.max(
    0,
    ...actors.flatMap(({ title, summary }) => [
      lettersIn(title) * TITLE_LETTER,
      ...summary.map((line) => lettersIn(line) * LETTER),
    ])
  );
  return Math.max(LEAST_COLUMN, Math.ceil(text) + HEAD.gap + 24);
}

/** What only opens what comes next, so that no line ends with it. */
const OPENS = /[\p{Ps}\p{Pi}]$/u;

/**
 * What a text without spaces can be broken between. Thai, Chinese and Japanese write their words
 * without them. A sign stays with the word before it.
 */
function piecesOf(text: string): string[] {
  const words = new Intl.Segmenter(undefined, { granularity: "word" });
  const pieces: string[] = [];
  for (const { segment, isWordLike } of words.segment(text)) {
    const last = pieces.at(-1);
    const isOpening = OPENS.test(segment);
    if (
      last !== undefined &&
      (OPENS.test(last) || !(isWordLike === true || isOpening))
    ) {
      pieces[pieces.length - 1] = `${last}${segment}`;
    } else {
      pieces.push(segment);
    }
  }
  return pieces;
}

/** A text in parts of at most so many letters. A word that is too long itself is cut between letters. */
function partsOf({ text, most }: { text: string; most: number }): string[] {
  // A letter with its marks is one, and so is a picture of several signs.
  const letters = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const pieces = piecesOf(text).flatMap((piece) =>
    lettersIn(piece.trimEnd()) > most
      ? Array.from(letters.segment(piece), ({ segment }) => segment)
      : [piece]
  );
  const parts: string[] = [];
  for (const piece of pieces) {
    const last = parts.at(-1);
    if (last === undefined || lettersIn(`${last}${piece}`.trimEnd()) > most) {
      parts.push(piece);
    } else {
      parts[parts.length - 1] = `${last}${piece}`;
    }
  }
  return parts.map((part) => part.trim()).filter((part) => part !== "");
}

/** The text in lines of at most so many letters, broken between words where it can be. */
function wrapped({ text, most }: { text: string; most: number }): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines.at(-1);
    if (last !== undefined && lettersIn(word) > most) {
      // It is broken anyway, so it starts where there is room, such as after its number.
      lines.splice(-1, 1, ...partsOf({ text: `${last} ${word}`, most }));
    } else if (last === undefined || lettersIn(`${last} ${word}`) > most) {
      lines.push(...partsOf({ text: word, most }));
    } else {
      lines[lines.length - 1] = `${last} ${word}`;
    }
  }
  return lines;
}

/**
 * Where each message goes, under the one before it, how high they are together, and how far to the
 * right the words beside a loop reach.
 */
export function placeRows({
  ids,
  rows,
  top,
  column,
}: {
  /** The actors', from left to right. */
  ids: string[];
  rows: SequenceRow[];
  top: number;
  column: number;
}) {
  let y = top;
  let right = 0;
  const placed = rows.map((row) => {
    const first = ids.indexOf(row.from);
    const second = ids.indexOf(row.to);
    const columns = Math.max(Math.abs(second - first), 1);
    const words = `${row.step + 1}. ${row.text.replaceAll("`", "")}`;
    const lines = wrapped({
      text: words,
      most: Math.floor((columns * column - 30) / LETTER),
    });
    y += ROW_GAP;
    const place = {
      row,
      words,
      lines,
      y,
      from: (first + 0.5) * column,
      to: (second + 0.5) * column,
    };
    y += lines.length * LINE_HEIGHT;
    if (first === second) {
      const longest = Math.max(...lines.map(lettersIn));
      right = Math.max(right, place.from + LOOP_TEXT + longest * LETTER);
    }
    return place;
  });
  return { placed, bottom: y + ROW_GAP, right: Math.ceil(right) };
}

/** Whom a message goes between, in the words that the arrow alone shows. */
export function betweenOf({
  row,
  actors,
}: {
  row: SequenceRow;
  actors: PageActor[];
}): string {
  const [from, to] = [row.from, row.to].map((id) =>
    plainText(actors.find((actor) => actor.id === id)?.title ?? id)
  );
  return row.from === row.to ? `by ${from}` : `from ${from} to ${to}`;
}
