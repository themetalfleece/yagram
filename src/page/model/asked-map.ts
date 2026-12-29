/** The map with the answers of this visit in their places. */
import {
  answerAddress,
  flowAddress,
  isFlowAddress,
  placesOf,
} from "#config/addresses.ts";
import type { PageAnswer, PageFlow, PageMap } from "#config/page-map.types.ts";

/** An answer the reader has, until they close it or the page. */
export type KeptAnswer = PageAnswer & {
  id: string;
  /** The address it was asked from, to go back to. */
  askedAt: string;
  /** The id of the answer it follows up on, while the reader has that one. */
  follows?: string | undefined;
};

export type PlacedAnswer = KeptAnswer & {
  /** Where it shows: the page it is added to, its own way through a flow, or a page of its own. */
  address: string;
};

export type AskedMap = PageMap & { answers: PlacedAnswer[] };

/** The case an answer with steps makes of a flow. */
function caseIdOf({ id }: KeptAnswer): string {
  return `answer-${id}`;
}

function flowIdOf(address: string): string {
  const [, id = ""] = address.split("/");
  return id;
}

/** Whether an answer plays on the drawing of the flow it is added to. */
function hasOwnWay({ at = "", panels }: KeptAnswer): boolean {
  return isFlowAddress(at) && (panels[0]?.steps.length ?? 0) > 0;
}

type Placing = {
  answer: KeptAnswer;
  /** All there are. */
  answers: KeptAnswer[];
  places: Map<string, string>;
};

/** Whether an answer is on no page of the map, also when its page has gone from it since. */
function isApart({ answer: { at }, places }: Placing): boolean {
  return at === undefined || !places.has(at);
}

/** The answer whose page an answer apart is on: the first of those it follows up on, or itself. */
function pageOwnerOf(placing: Placing): KeptAnswer {
  const { answer, answers } = placing;
  const followed = answers.find(({ id }) => id === answer.follows);
  return followed !== undefined && isApart({ ...placing, answer: followed })
    ? pageOwnerOf({ ...placing, answer: followed })
    : answer;
}

function placed(placing: Placing): PlacedAnswer {
  const { answer } = placing;
  const { at } = answer;
  if (at === undefined || isApart(placing)) {
    const address = answerAddress(pageOwnerOf(placing).id);
    return { ...answer, at: undefined, address };
  }
  if (hasOwnWay(answer)) {
    const address = flowAddress(`${flowIdOf(at)}/${caseIdOf(answer)}`);
    return { ...answer, address };
  }
  return { ...answer, address: at };
}

/** A flow with a way of its own for each answer that plays on its drawing. */
function flowWithAnswers({
  flow,
  answers,
}: {
  flow: PageFlow;
  answers: PlacedAnswer[];
}): PageFlow {
  const added = answers.filter(
    (answer) => hasOwnWay(answer) && flowIdOf(answer.at ?? "") === flow.id
  );
  return added.length === 0
    ? flow
    : {
        ...flow,
        cases: [
          ...flow.cases,
          ...added.map((answer) => ({
            id: caseIdOf(answer),
            when: answer.question,
            after: 0,
            isAnswer: true,
            steps: answer.panels[0]?.steps ?? [],
          })),
        ],
      };
}

/** Each answer with what follows up on it after it, in the order it was asked. */
function inThreads(answers: PlacedAnswer[]): PlacedAnswer[] {
  const ids = new Set(answers.map(({ id }) => id));

  function threadOf(answer: PlacedAnswer): PlacedAnswer[] {
    const followers = answers
      .filter(({ follows }) => follows === answer.id)
      .toSorted((first, second) => Number(first.id) - Number(second.id));
    return [answer, ...followers.flatMap(threadOf)];
  }

  return answers
    .filter(({ follows }) => follows === undefined || !ids.has(follows))
    .flatMap(threadOf);
}

export function withAnswers({
  map,
  answers: kept,
}: {
  map: PageMap;
  answers: KeptAnswer[];
}): AskedMap {
  const places = placesOf(map);
  const answers = inThreads(
    kept.map((answer) => placed({ answer, answers: kept, places }))
  );
  const { system } = map;
  return {
    ...map,
    answers,
    system: system && {
      ...system,
      flows: system.flows.map((group) => ({
        ...group,
        flows: group.flows.map((flow) => flowWithAnswers({ flow, answers })),
      })),
    },
  };
}

/**
 * Where to go when an address names an answer that is no more, such as one from before the server
 * was started again: the flow it was on, or none. Undefined for every other address. If the page
 * kept such an address, the next answer to get its number could not be opened: its link would lead
 * to where the reader is already.
 */
export function leftBehind({
  map,
  hash,
}: {
  map: AskedMap;
  hash: string;
}): string | undefined {
  const [address = ""] = hash.split(":");
  const named = /^(?:#answer\/|(#flow\/.+)\/answer-)\d+$/.exec(address);
  const isThere = map.answers.some((answer) => answer.address === address);
  return named === null || isThere ? undefined : (named[1] ?? "#");
}
