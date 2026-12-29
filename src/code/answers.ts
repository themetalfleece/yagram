/** Joins an agent's answer with the code it shows, and says what in it is not true of the two. */
import { checkStep, repeated } from "../check/flows.ts";
import { placesOf } from "../config/addresses.ts";
import type { Flow, SystemMap } from "../config/map.types.ts";
import type {
  AnswerDraft,
  AnswerPanel,
  PageAnswer,
  PageAnswerPanel,
  PageDrawing,
  PageMap,
} from "../config/page-map.types.ts";
import type { Repository, SourceItem } from "../sources/source.types.ts";
import { describeDiagram } from "./diagrams.ts";
import { excerptReader } from "./excerpts.ts";
import { tidyAnswer } from "./tidy-answer.ts";

/** The flows and cases of a system, by the ids an answer names them with. */
function titlesOf(system: SystemMap | undefined): Map<string, string> {
  const flows: Flow[] = (system?.flows ?? []).flatMap((group) => group.flows);
  return new Map(
    flows.flatMap((flow): [string, string][] => [
      [flow.id, flow.title],
      ...flow.cases.map(({ id, when }): [string, string] => [
        `${flow.id}/${id}`,
        `${flow.title}: ${when}`,
      ]),
    ])
  );
}

/** What is wrong with how a panel is put together. */
function checkPanel({
  place,
  panel: { text, steps, diagram, table, code = [] },
  drawing,
}: {
  /** Starts each problem. */
  place: string;
  panel: AnswerPanel;
  /** The system's. */
  drawing: PageDrawing | undefined;
}): string[] {
  const problems: string[] = [];
  const isEmpty =
    code.length === 0 &&
    [text, steps, diagram, table].every((form) => form === undefined);
  if (isEmpty) {
    problems.push(`${place} is empty.`);
  }
  if (steps?.length === 0) {
    problems.push(`${place} has no steps in its \`steps\`.`);
  }
  if (table?.rows.some((row) => row.length !== table.columns.length)) {
    problems.push(
      `${place} has a table whose rows and columns differ in number.`
    );
  }
  // The steps of a diagram are checked with it.
  if (steps === undefined || diagram !== undefined) {
    return problems;
  }
  if (drawing === undefined) {
    return [
      ...problems,
      `${place} has steps, and the map has no system to draw them on. Give the panel a \`diagram\`.`,
    ];
  }
  const signals = new Set(drawing.connections.map(({ signal }) => signal));
  const boxes = new Set(Object.keys(drawing.nodes));
  return [
    ...problems,
    ...repeated(steps.map((step) => step.text)).map(
      (said) => `${place} says the same in two steps: "${said}"`
    ),
    ...steps.flatMap((step) => checkStep({ place, step, signals, boxes })),
  ];
}

/** An answer with the code it shows, and whatever in it is not true. */
export function describeAnswer({
  draft,
  system,
  map,
  repository,
  items,
}: {
  draft: AnswerDraft;
  /** The config's. */
  system: SystemMap | undefined;
  map: PageMap;
  repository: Repository;
  items: Map<string, SourceItem[]>;
}): PageAnswer {
  const titles = titlesOf(system);
  const { draft: tidied, notes } = tidyAnswer({
    draft,
    places: placesOf(map),
    flowTitles: titles,
    repository,
    items,
  });
  const { panels, flows = [] } = tidied;
  const problems: string[] = [];

  function describePanel(panel: AnswerPanel): PageAnswerPanel {
    const { title, text, table, steps = [], diagram, code = [] } = panel;
    const place = `The point "${title}"`;
    const excerptOf = excerptReader({ place, repository, problems });
    problems.push(...checkPanel({ place, panel, drawing: map.system }));
    const drawn =
      diagram === undefined
        ? undefined
        : describeDiagram({ diagram, steps, place, repository, items });
    problems.push(...(drawn?.problems ?? []));
    return {
      title,
      text,
      table,
      diagram: drawn?.diagram,
      steps:
        drawn === undefined
          ? steps.map((step) => ({ ...step, code: excerptOf(step.code) }))
          : [],
      code: code.flatMap((each) => excerptOf(each) ?? []),
    };
  }

  return {
    ...tidied,
    panels: panels.map(describePanel),
    flows: flows.map((flow) => ({
      id: flow,
      title: titles.get(flow) ?? flow,
    })),
    problems,
    notes,
    draft: tidied,
  };
}
