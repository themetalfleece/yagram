import { flowAddress } from "#config/addresses.ts";
import type {
  PageCase,
  PageFlow,
  PageFlowGroup,
  PageStep,
} from "#config/page-map.types.ts";

/** A flow, or one of its cases. */
export type Found = { flow: PageFlow; flowCase: PageCase | undefined };

const PREFIX = flowAddress("");

/** A flow or case as the address and the page's buttons name it: `new-game` or `new-game/busy`. */
export function idOf({ flow, flowCase }: Found): string {
  return flowCase === undefined ? flow.id : `${flow.id}/${flowCase.id}`;
}

export function hashOf(found: Found): string {
  return flowAddress(idOf(found));
}

/** The address of one step, by its index. The step it opens on needs no number. */
export function hashOfStep({
  found,
  stepIndex,
}: {
  found: Found;
  stepIndex: number;
}): string {
  const isFirst = stepIndex === (found.flowCase?.after ?? 0);
  return isFirst ? hashOf(found) : `${hashOf(found)}:${stepIndex + 1}`;
}

/** The flow or case an id names. A case the flow doesn't have gives the flow. */
export function findById({
  flows,
  id,
}: {
  flows: PageFlow[];
  id: string;
}): Found | undefined {
  const [flowId, caseId] = id.split("/");
  const flow = flows.find((candidate) => candidate.id === flowId);
  if (flow === undefined) {
    return undefined;
  }
  return { flow, flowCase: flow.cases.find(({ id }) => id === caseId) };
}

/** The flow or case an address names, with the number of its step if it names one. */
export function findByHash({
  flows,
  hash,
}: {
  flows: PageFlow[];
  hash: string;
}): { found: Found; step: number | undefined } | undefined {
  if (!hash.startsWith(PREFIX)) {
    return undefined;
  }
  const [id = "", step] = hash.slice(PREFIX.length).split(":");
  const found = findById({ flows, id });
  return found === undefined
    ? undefined
    : { found, step: /^\d+$/.test(step ?? "") ? Number(step) : undefined };
}

function plain(text: string): string {
  return text.toLowerCase().replaceAll("`", "").replaceAll("’", "'");
}

function holdsWords({
  words,
  texts,
}: {
  words: string[];
  texts: string[];
}): boolean {
  const all = plain(texts.join(" "));
  return words.every((word) => all.includes(word));
}

function textsOf(steps: PageStep[]): string[] {
  return steps.map(({ text }) => text);
}

/** The words that are looked for. */
export function wordsOf(query: string): string[] {
  return plain(query)
    .split(/\s+/)
    .filter((word) => word !== "");
}

/**
 * How well something fits a search, the lower the better: by its own name, whole, in part or by its
 * words, then with the name of what it is in, and last by what it says. Nothing when it lacks a word,
 * or has none of its own.
 */
export function rankOf({
  words,
  name,
  within,
  text,
}: {
  words: string[];
  name: string;
  within: string;
  text: string;
}): number | undefined {
  const phrase = words.join(" ");
  const own = plain(name);
  if (own === phrase) {
    return 0;
  }
  if (own.includes(phrase)) {
    return 1;
  }
  if (holdsWords({ words, texts: [own] })) {
    return 2;
  }
  const hasOwn = words.some((word) =>
    holdsWords({ words: [word], texts: [own, text] })
  );
  if (!hasOwn || !holdsWords({ words, texts: [within, own, text] })) {
    return undefined;
  }
  return holdsWords({ words, texts: [within, own] }) ? 3 : 4;
}

/**
 * Every flow and every case that holds all the words of `query`, the best fit first, with how well it
 * fits. Those that fit as well as each other stay in the order they are written.
 */
export function searchFlows({
  groups,
  query,
}: {
  groups: PageFlowGroup[];
  query: string;
}): (Found & { rank: number })[] {
  const words = wordsOf(query);
  return groups
    .flatMap(({ title: group, flows }) =>
      flows.flatMap((flow) => {
        const { title, startedBy, steps, cases } = flow;
        const all: (Found & { rank: number | undefined })[] = [
          {
            flow,
            flowCase: undefined,
            rank: rankOf({
              words,
              name: title,
              within: "",
              text: [group, startedBy, ...textsOf(steps)].join(" "),
            }),
          },
          ...cases.map((flowCase) => ({
            flow,
            flowCase,
            rank: rankOf({
              words,
              name: flowCase.when,
              within: title,
              text: textsOf(flowCase.steps).join(" "),
            }),
          })),
        ];
        return all.flatMap(({ rank, ...found }) =>
          rank === undefined ? [] : [{ ...found, rank }]
        );
      })
    )
    .toSorted((first, second) => first.rank - second.rank);
}
