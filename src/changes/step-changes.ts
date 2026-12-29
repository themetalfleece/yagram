/** What changed in things whose order says something: a flow's steps, or the messages of a sequence. */
import type { ChangedLine, PageStep } from "../config/page-map.types.ts";

export type OrderedSteps = {
  /** What one is called on the page, "Step" unless given. */
  word?: string | undefined;
  /** The number of the first one on the page, where a case goes on from its flow's. */
  numbersFrom?: number | undefined;
  steps: PageStep[];
};

/** Which steps of two paths say the same, as pairs of indexes, by the longest common sequence. */
function sameSteps({
  before,
  after,
}: {
  before: PageStep[];
  after: PageStep[];
}): [number, number][] {
  const lengths = Array.from({ length: before.length + 1 }, () =>
    new Array<number>(after.length + 1).fill(0)
  );
  function lengthAt(first: number, second: number): number {
    return lengths[first]?.[second] ?? 0;
  }
  for (let first = before.length - 1; first >= 0; first -= 1) {
    for (let second = after.length - 1; second >= 0; second -= 1) {
      const row = lengths[first];
      if (row !== undefined) {
        row[second] =
          before[first]?.text === after[second]?.text
            ? lengthAt(first + 1, second + 1) + 1
            : Math.max(
                lengthAt(first + 1, second),
                lengthAt(first, second + 1)
              );
      }
    }
  }

  const pairs: [number, number][] = [];
  let first = 0;
  let second = 0;
  while (first < before.length && second < after.length) {
    if (before[first]?.text === after[second]?.text) {
      pairs.push([first, second]);
      first += 1;
      second += 1;
    } else if (lengthAt(first + 1, second) >= lengthAt(first, second + 1)) {
      first += 1;
    } else {
      second += 1;
    }
  }
  return pairs;
}

/** What a step lights up, in words, whatever order it is written in. */
function lightsOf({ signals = [], boxes = [] }: PageStep): string {
  return [
    ...signals.toSorted(),
    ...boxes.toSorted().map((box) => `the box ${box}`),
  ].join(", ");
}

/**
 * The steps that came, went, were reworded or light up something else. Between two steps that
 * stayed, the first that went is shown beside the first that came, as one that was reworded.
 */
export function stepChanges({
  before,
  after,
  word = "Step",
  numbersFrom = 1,
}: Pick<OrderedSteps, "word" | "numbersFrom"> & {
  before: PageStep[];
  after: PageStep[];
}): ChangedLine[] {
  const lines: ChangedLine[] = [];

  /** Adds what a step that is still there lights up, where that is not the same. */
  function addLights({
    index,
    stayed,
    now,
  }: {
    index: number;
    stayed: PageStep | undefined;
    now: PageStep | undefined;
  }) {
    if (
      stayed !== undefined &&
      now !== undefined &&
      lightsOf(stayed) !== lightsOf(now)
    ) {
      lines.push({
        label: `${word} ${index + numbersFrom} lights up`,
        before: lightsOf(stayed),
        after: lightsOf(now),
      });
    }
  }

  let first = 0;
  let second = 0;
  const end: [number, number] = [before.length, after.length];
  for (const [nextFirst, nextSecond] of [
    ...sameSteps({ before, after }),
    end,
  ]) {
    const gone = before.slice(first, nextFirst);
    const come = after.slice(second, nextSecond);
    for (
      let index = 0;
      index < Math.max(gone.length, come.length);
      index += 1
    ) {
      const isNumberedAfter = index < come.length;
      const number = (isNumberedAfter ? second : first) + index + numbersFrom;
      // One that came by itself, and did not only move.
      const isNew =
        index >= gone.length &&
        !before.some(({ text }) => text === come[index]?.text);
      const suffix = isNew ? ", new" : "";
      lines.push({
        label: isNumberedAfter
          ? `${word} ${number}${suffix}`
          : `${word} ${number} before`,
        before: gone[index]?.text,
        after: come[index]?.text,
      });
      addLights({
        index: second + index,
        stayed: gone[index],
        now: come[index],
      });
    }
    addLights({
      index: nextSecond,
      stayed: before[nextFirst],
      now: after[nextSecond],
    });
    first = nextFirst + 1;
    second = nextSecond + 1;
  }
  return lines;
}
