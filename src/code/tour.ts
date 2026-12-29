import { repeated } from "../check/flows.ts";
import type { SystemMap, TourStep } from "../config/map.types.ts";
import type { PageTourStep } from "../config/page-map.types.ts";
import type { Repository } from "../sources/source.types.ts";
import { excerptReader } from "./excerpts.ts";

type DraftStep = Omit<TourStep, "text"> & { texts: string[] };

/** The flow or case an id names, with its title. */
function flowOf({
  system,
  id,
}: {
  system: SystemMap;
  id: string;
}): PageTourStep["flow"] {
  const [flowId, caseId] = id.split("/");
  const flow = system.flows
    .flatMap(({ flows }) => flows)
    .find((candidate) => candidate.id === flowId);
  if (flow === undefined || caseId === undefined) {
    return flow && { id, title: flow.title };
  }
  const flowCase = flow.cases.find((candidate) => candidate.id === caseId);
  return flowCase && { id, title: `${flow.title}: ${flowCase.when}` };
}

/** A tour of a map that has written none: a box at a time, in the order the flows first use them. */
function plainTour({ nodes, connections, flows }: SystemMap): DraftStep[] {
  const used = flows
    .flatMap((group) => group.flows)
    .flatMap(({ steps }) => steps)
    .flatMap(({ signals = [], boxes = [] }) => [
      ...signals.flatMap((signal) =>
        connections
          .filter((connection) => connection.signal === signal)
          .flatMap(({ from, to }) => [from, to])
      ),
      ...boxes,
    ]);
  return [...new Set([...used, ...Object.keys(nodes)])].flatMap((id) => {
    const node = nodes[id];
    return node === undefined
      ? []
      : [{ title: node.title, texts: node.details, adds: [id] }];
  });
}

/** What is wrong with a tour that someone wrote. */
function checkTour({
  system,
  steps,
}: {
  system: SystemMap;
  steps: DraftStep[];
}): string[] {
  const { nodes, connections } = system;
  const added = steps.flatMap(({ adds = [] }) => adds);
  const signals = steps.flatMap((step) => step.signals ?? []);
  const known = new Set(connections.map(({ signal }) => signal));
  return [
    ...steps
      .filter((step) => (step.adds ?? []).length === 0 && !step.signals?.length)
      .map(({ title }) => `The tour's step "${title}" adds nothing.`),
    ...added
      .filter((id) => !Object.hasOwn(nodes, id))
      .map((id) => `The tour adds "${id}", which is no box.`),
    ...repeated(added).map((id) => `The tour adds the box ${id} twice.`),
    ...Object.keys(nodes)
      .filter((id) => !added.includes(id))
      .map((id) => `The tour never adds the box ${id}. Give it a step.`),
    ...signals
      .filter((signal) => !known.has(signal))
      .map((signal) => `The tour adds "${signal}", which no arrow carries.`),
    ...repeated(signals).map((signal) => `The tour adds "${signal}" twice.`),
    ...repeated(steps.map(({ title }) => title)).map(
      (title) => `Two steps of the tour are called "${title}".`
    ),
    ...steps.flatMap(({ title, flow }) =>
      flow === undefined || flowOf({ system, id: flow }) !== undefined
        ? []
        : [
            `The tour's step "${title}" leads to the flow ${flow}, which is gone.`,
          ]
    ),
  ];
}

/** The tour, with the step each arrow comes in, and what is wrong with it. */
export function describeTour({
  system,
  repository,
}: {
  system: SystemMap;
  repository: Repository;
}): { steps: PageTourStep[]; problems: string[] } {
  const drafts: DraftStep[] =
    system.tour?.map(({ text, ...step }) => ({ ...step, texts: [text] })) ??
    plainTour(system);
  const problems =
    system.tour === undefined ? [] : checkTour({ system, steps: drafts });
  const excerptOf = excerptReader({
    place: "The tour",
    repository,
    problems,
  });

  const comesAt = system.connections.map(({ signal, from, to }) => {
    const [fromAt, toAt] = [from, to].map((id) =>
      drafts.findIndex(({ adds = [] }) => adds.includes(id))
    );
    const bothAt = Math.max(fromAt ?? -1, toAt ?? -1);
    const namedAt = drafts.findIndex(({ signals = [] }) =>
      signals.includes(signal)
    );
    if (namedAt !== -1 && namedAt < bothAt) {
      problems.push(
        `The tour adds "${signal}" before the boxes at its ends are there.`
      );
    }
    return Math.max(bothAt, namedAt);
  });

  // Before the problems are told, since a step whose code is gone adds one.
  const steps = drafts.map(
    ({ title, texts, adds = [], code, flow }, index) => ({
      title,
      texts,
      adds,
      arrows: comesAt.flatMap((at, arrow) => (at === index ? [arrow] : [])),
      code: excerptOf(code),
      flow: flow === undefined ? undefined : flowOf({ system, id: flow }),
    })
  );
  return { problems: [...new Set(problems)], steps };
}
