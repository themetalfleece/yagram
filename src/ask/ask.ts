/** Has an agent answer a question, and holds its answer to the code before anyone sees it. */
import { z } from "zod";
import { loadChanges } from "../changes/load-changes.ts";
import { changesToMarkdown } from "../changes/to-markdown.ts";
import { describeAnswer } from "../code/answers.ts";
import { matchedFiles } from "../code/diagrams.ts";
import { loadGrammars } from "../code/lists/grammars.ts";
import { openRepository } from "../code/repository.ts";
import { withOwnTitles } from "../code/tidy-answer.ts";
import { type LoadedMap, loadMap } from "../config/load-map.ts";
import type { AnswerDraft, PageAnswer } from "../config/page-map.types.ts";
import { type Agent, runAgent } from "./agent.ts";
import { correctionSchema, draftSchema } from "./answer-schema.ts";
import { askPrompt, correctionPrompt, type Exchange } from "./prompt.ts";

/** How many replies an agent gets for one answer: the first, and corrections where it differs from the code. */
const MOST_REPLIES = 3;

/** A reply that cannot be shown. */
type Rejected = {
  reply: string;
  /** The answer in it, when it could be read. */
  draft: AnswerDraft | undefined;
  problems: string[];
};

type Read<Value> = { value: Value } | { problem: string };

/** A field without a value is one the agent left out. */
function withoutEmpty(this: unknown, _key: string, value: unknown): unknown {
  const isEmpty = value === null || value === "";
  return isEmpty && !Array.isArray(this) ? undefined : value;
}

/**
 * How an answer or a correction starts, also one that is no right JSON: with a short remark before its
 * first name, or with that in other quotes or in none.
 */
const STARTS_ANSWER =
  /\{\s*(?:(?:\/\/.{0,200}\n|\/\*[^*]{0,200}\*\/)\s*){0,3}["']?(?:question|conclusion|panels|at|isChange)["']?\s*:/;
/** How any object does. A brace among the words has no name in quotes after it. */
const STARTS_OBJECT = new RegExp(`\\{\\s*["}]|${STARTS_ANSWER.source}`);
/** The names that only an answer or a correction has. */
const IS_ANSWER =
  /["'](?:question|panels)["']\s*:|[{,]\s*(?:question|panels)\s*:/;

/** How many objects that are no answer by their names are tried as one, from the last. */
const MOST_TRIED = 20;

/** How many objects without an end are looked into. Each is read to the end of the reply. */
const MOST_WITHOUT_END = 20;

/** Where the object that starts at a brace ends, past its last one. -1 when it is cut off. */
function endOfObject({ text, start }: { text: string; start: number }): number {
  const signs = /\\.|["{}]/gs;
  signs.lastIndex = start;
  let depth = 0;
  let isQuoted = false;
  for (let sign = signs.exec(text); sign; sign = signs.exec(text)) {
    if (sign[0] === '"') {
      isQuoted = !isQuoted;
    } else if (!isQuoted && sign[0] === "{") {
      depth += 1;
    } else if (!isQuoted && sign[0] === "}") {
      depth -= 1;
    }
    if (depth === 0) {
      return signs.lastIndex;
    }
  }
  return -1;
}

/** The objects of a reply in their order, without those inside another. */
function objectsIn(reply: string): string[] {
  const objects: string[] = [];
  let withoutEnd = 0;
  let next = new RegExp(STARTS_OBJECT, "g");
  for (
    let found = next.exec(reply);
    found && withoutEnd < MOST_WITHOUT_END;
    found = next.exec(reply)
  ) {
    const end = endOfObject({ text: reply, start: found.index });
    if (end === -1) {
      withoutEnd += 1;
      objects.push(reply.slice(found.index));
      // What follows can be a part of it, or a whole answer.
      next = new RegExp(STARTS_ANSWER, "g");
      next.lastIndex = found.index + 1;
    } else {
      objects.push(reply.slice(found.index, end));
      next = new RegExp(STARTS_OBJECT, "g");
      next.lastIndex = end;
    }
  }
  return objects;
}

/**
 * The JSON in a reply, which may have words or a fence around it, or what is wrong with it. An agent
 * that prints what it thinks can have a sketch of an answer there, or a whole one that it took back.
 * So its last answer counts, right or wrong. Only when none is one does another object count.
 */
function readJson<Value>({
  reply,
  schema,
}: {
  reply: string;
  schema: z.ZodType<Value>;
}): Read<Value> {
  if (reply.trim() === "") {
    return { problem: "The reply is empty." };
  }

  function read(text: string): Read<Value> {
    try {
      const parsed = schema.safeParse(JSON.parse(text, withoutEmpty));
      return parsed.success
        ? { value: parsed.data }
        : { problem: z.prettifyError(parsed.error) };
    } catch (error) {
      return {
        problem: `The reply is no JSON object. ${error instanceof Error ? error.message : error}`,
      };
    }
  }

  const objects = objectsIn(reply);
  const answer = objects.findLast((text) => IS_ANSWER.test(text));
  if (answer !== undefined) {
    return read(answer);
  }
  // Empty braces among the words fit a correction too, and say nothing.
  const fitting = objects
    .filter((text) => !/^\{\s*\}$/.test(text))
    .slice(-MOST_TRIED)
    .map(read)
    .findLast((one) => "value" in one);
  return fitting ?? read(objects[0] ?? reply);
}

/** The answer in a reply, or what is wrong with it. */
export function readReply(reply: string): Read<AnswerDraft> {
  return readJson({ reply, schema: draftSchema });
}

/** An answer with the parts a reply corrects, found by their titles, or what is wrong with it. */
export function readCorrection({
  reply,
  draft,
}: {
  reply: string;
  draft: AnswerDraft;
}): Read<AnswerDraft> {
  const titles = new Set(draft.panels.map(({ title }) => title));

  /** The answer's panels with those that were given again. */
  function mended(given: AnswerDraft["panels"]): AnswerDraft["panels"] {
    // Two of one title were told apart in the answer, and can come back with the one they share.
    const corrected = new Map(
      withOwnTitles(given).map((panel) => [panel.title, panel])
    );
    return draft.panels.map((panel) => corrected.get(panel.title) ?? panel);
  }

  /**
   * An agent may give the whole answer all the same. What it was not asked for again still holds, and
   * so do the panels it left out when it gave none but the answer's.
   */
  function wholeOr(problem: { problem: string }): Read<AnswerDraft> {
    const whole = readReply(reply);
    if ("problem" in whole) {
      return problem;
    }
    const {
      at = draft.at,
      isChange = draft.isChange,
      panels: given,
      ...fields
    } = whole.value;
    const isPart = given.every(({ title }) => titles.has(title));
    return {
      value: {
        ...fields,
        panels: isPart ? mended(given) : given,
        at,
        isChange,
      },
    };
  }

  const read = readJson({ reply, schema: correctionSchema });
  if ("problem" in read) {
    return wholeOr(read);
  }
  const {
    panels = [],
    question = draft.question,
    conclusion = draft.conclusion,
    ...fields
  } = read.value;
  const stranger = panels.find(({ title }) => !titles.has(title));
  if (stranger !== undefined) {
    return wholeOr({
      problem: `The answer has no panel "${stranger.title}". Keep each title as it is.`,
    });
  }
  return {
    value: {
      ...draft,
      ...fields,
      question,
      conclusion,
      panels: mended(panels),
    },
  };
}

/** What a reader is told while the agent corrects its answer. */
function correctionText({
  agent,
  rejected: { draft, problems },
}: {
  agent: Agent;
  rejected: Rejected;
}): string {
  if (draft === undefined) {
    return `${agent.name} is writing its answer again, since the page could not read it`;
  }
  const [first = "", ...others] = problems;
  const more = others.length === 0 ? "" : ` And ${others.length} more`;
  return `${agent.name} is fixing its answer before you see it. ${first}${more}`.replace(
    /\.$/,
    ""
  );
}

async function describe({
  loaded: { root, config, items, map },
  draft,
}: {
  loaded: LoadedMap;
  draft: AnswerDraft;
}): Promise<PageAnswer> {
  await loadGrammars(
    matchedFiles(draft.panels.flatMap(({ diagram }) => diagram ?? []))
  );
  return describeAnswer({
    draft,
    system: config.system,
    map,
    repository: openRepository(root),
    items,
  });
}

async function changesSince({
  loaded,
  compareWith,
}: {
  loaded: LoadedMap;
  compareWith: string | undefined;
}): Promise<string | undefined> {
  if (compareWith === undefined) {
    return undefined;
  }
  const changes = await loadChanges({ loaded, base: compareWith });
  return changesToMarkdown({ changes, problems: loaded.problems });
}

/**
 * Answers a question asked at an address of the map, maybe about the answer that is there. One that
 * still differs from the code after the last try is given too, with that said on it. A change that
 * differs from the code is not, so what the reader has stays.
 */
export async function ask({
  folder,
  agent,
  question,
  at,
  current,
  thread,
  compareWith,
  signal,
  onProgress = () => undefined,
  onActivity = () => undefined,
}: {
  /** The map's. */
  folder: string;
  agent: Agent;
  question: string;
  /** Where on the map the reader is. */
  at: string;
  /** The answer they have there. */
  current?: AnswerDraft | undefined;
  /** What was asked before that answer, where the question follows up on it. */
  thread?: Exchange[] | undefined;
  /** The branch or commit the page shows the changes since. */
  compareWith?: string | undefined;
  signal?: AbortSignal | undefined;
  onProgress?: ((text: string) => void) | undefined;
  /** Hears each thing the agent does meanwhile. */
  onActivity?: ((text: string) => void) | undefined;
}): Promise<PageAnswer> {
  const loaded = await loadMap(folder);
  const changes = await changesSince({ loaded, compareWith });

  let rejected: Rejected | undefined;
  let answer: PageAnswer | undefined;
  for (let count = 1; count <= MOST_REPLIES; count += 1) {
    onProgress(
      rejected === undefined
        ? `${agent.name} is reading the code. This can take a few minutes`
        : correctionText({ agent, rejected })
    );
    const earlier = rejected?.draft;
    const running = runAgent({
      agent,
      folder: loaded.root,
      signal,
      onActivity: (text) => onActivity(`${agent.name} is ${text}`),
      prompt:
        rejected !== undefined && earlier !== undefined
          ? correctionPrompt({
              map: loaded.map,
              draft: earlier,
              problems: rejected.problems,
            })
          : askPrompt({
              map: loaded.map,
              question,
              at,
              current,
              thread,
              changes,
              rejected,
            }),
    });
    let reply: string;
    try {
      reply = await running;
    } catch (error) {
      // What it has answered already is of more use than why it could not correct that.
      if (answer === undefined || answer.isChange || signal?.aborted) {
        throw error;
      }
      return answer;
    }
    onProgress("Comparing the answer with the code");
    const read =
      earlier === undefined
        ? readReply(reply)
        : readCorrection({ reply, draft: earlier });
    if ("problem" in read) {
      rejected = {
        reply,
        draft: earlier,
        problems: [
          ...(earlier ? (rejected?.problems ?? []) : []),
          read.problem,
        ],
      };
      continue;
    }
    const isChange = current !== undefined && read.value.isChange === true;
    // As the agent wrote it, so what is left out of it is said again after a correction.
    const draft = {
      ...read.value,
      isChange,
      panels: withOwnTitles(read.value.panels),
    };
    answer = await describe({ loaded, draft });
    if (answer.problems.length === 0) {
      return answer;
    }
    rejected = {
      reply,
      draft,
      problems: answer.problems,
    };
  }

  if (answer === undefined) {
    throw new Error(
      `${agent.name} replied, but not with an answer that can be shown. Ask again, or ask for less at once. What was wrong: ${rejected?.problems.join("\n") ?? ""}`
    );
  }
  if (answer.isChange) {
    throw new Error(
      `The answer is as it was, since the change differs from the code. ${answer.problems.join("\n")}`
    );
  }
  return answer;
}
