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

/** Whether the case and its flow's title hold every word, and the case itself at least one. */
function isCaseFound({
  words,
  flow,
  flowCase,
}: {
  words: string[];
  flow: PageFlow;
  flowCase: PageCase;
}): boolean {
  const texts = [flowCase.when, ...textsOf(flowCase.steps)];
  return (
    holdsWords({ words, texts: [flow.title, ...texts] }) &&
    words.some((word) => holdsWords({ words: [word], texts }))
  );
}

/**
 * How well something fits a search, the lower the better: by its own name, whole, in part or by its
 * words, then by its flow's name, and last by what its steps say.
 */
function rankOf({
  found: { flow, flowCase },
  words,
}: {
  found: Found;
  words: string[];
}): number {
  const phrase = words.join(" ");
  const name = plain(flowCase?.when ?? flow.title);
  if (name === phrase) {
    return 0;
  }
  if (name.includes(phrase)) {
    return 1;
  }
  if (holdsWords({ words, texts: [name] })) {
    return 2;
  }
  return holdsWords({ words, texts: [flow.title, name] }) ? 3 : 4;
}

/**
 * Every flow and every case that holds all the words of `query`, the best fit first. Those that fit
 * as well as each other stay in the order they are written.
 */
export function searchFlows({
  groups,
  query,
}: {
  groups: PageFlowGroup[];
  query: string;
}): Found[] {
  const words = plain(query)
    .split(/\s+/)
    .filter((word) => word !== "");

  const all = groups.flatMap(({ title: group, flows }) =>
    flows.flatMap((flow): Found[] => {
      const isFound = holdsWords({
        words,
        texts: [group, flow.title, flow.startedBy, ...textsOf(flow.steps)],
      });
      const cases = flow.cases
        .filter((flowCase) => isCaseFound({ words, flow, flowCase }))
        .map((flowCase) => ({ flow, flowCase }));
      return isFound ? [{ flow, flowCase: undefined }, ...cases] : cases;
    })
  );
  return all
    .map((found) => ({ found, rank: rankOf({ found, words }) }))
    .toSorted((first, second) => first.rank - second.rank)
    .map(({ found }) => found);
}
