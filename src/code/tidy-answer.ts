/** Puts right what an agent's answer has wrong in its form alone, so nobody waits for that. */
import { isFlowAddress, TOUR_ADDRESS } from "../config/addresses.ts";
import type { CodeReference, Diagram } from "../config/map.types.ts";
import type { AnswerDraft, AnswerPanel } from "../config/page-map.types.ts";
import type { Repository, SourceItem } from "../sources/source.types.ts";
import { namesOf } from "./diagrams.ts";
import { findLines, MOST_LINES } from "./excerpts.ts";

/** Whether a place is on the map and has room for the answer. */
function hasRoom({
  at,
  panels,
  places,
}: {
  at: string;
  panels: AnswerPanel[];
  places: Map<string, string>;
}): boolean {
  if (!places.has(at)) {
    return false;
  }
  if (at === TOUR_ADDRESS) {
    return panels.length === 0;
  }
  if (!isFlowAddress(at)) {
    return true;
  }
  // A flow's drawing plays steps, and shows nothing else.
  const [first, ...others] = panels;
  return (
    first === undefined ||
    (others.length === 0 &&
      first.steps !== undefined &&
      first.diagram === undefined &&
      first.table === undefined &&
      (first.code ?? []).length === 0)
  );
}

/** Panels told apart by their titles, which a correction names them with. */
export function withOwnTitles(panels: AnswerPanel[]): AnswerPanel[] {
  const taken = new Set<string>();
  return panels.map((panel) => {
    let title = panel.title;
    for (let count = 2; taken.has(title); count += 1) {
      title = `${panel.title} (${count})`;
    }
    taken.add(title);
    return { ...panel, title };
  });
}

/** A reference as the check wants it: a path from the root, and the first line of what is quoted. */
function tidyReference({ file, from, lines }: CodeReference): CodeReference {
  const quoted = from.trim().split(/\r?\n/);
  return {
    file: file.replace(/^\.\//, ""),
    from: quoted[0]?.trim() ?? "",
    lines: Math.min(lines ?? quoted.length, MOST_LINES),
  };
}

/**
 * An answer without the slips that change nothing it says, and what had to be left out for that, a
 * sentence each. A place without room for it is dropped, which gives the answer a page of its own.
 */
export function tidyAnswer({
  draft,
  places,
  flowTitles,
  repository,
  items,
}: {
  draft: AnswerDraft;
  /** The map's pages, by their addresses. */
  places: Map<string, string>;
  /** The map's flows and cases, by their ids. */
  flowTitles: Map<string, string>;
  repository: Repository;
  items: Map<string, SourceItem[]>;
}): { draft: AnswerDraft; notes: string[] } {
  const notes = new Set<string>();

  function placedCode(code: CodeReference | undefined) {
    if (code === undefined) {
      return undefined;
    }
    const reference = tidyReference(code);
    if (typeof findLines({ code: reference, repository }) !== "string") {
      return reference;
    }
    notes.add(
      `Lines of \`${reference.file}\` are not shown, since what the agent quoted is not on exactly one line of such a file here.`
    );
    return undefined;
  }

  function withPlacedCode<Part extends { code?: CodeReference | undefined }>(
    part: Part
  ): Part {
    return { ...part, code: placedCode(part.code) };
  }

  function tidyDiagram(diagram: Diagram): Diagram {
    if (diagram.kind === "sequence") {
      return { ...diagram, messages: diagram.messages.map(withPlacedCode) };
    }
    const { matches, nodes, arrows, label } = diagram;
    const isUnread =
      matches !== undefined &&
      typeof namesOf({ matches, repository, items }) === "string";
    if (isUnread) {
      notes.add(
        `The parts of the diagram "${label}" are not compared with the code, since the list the agent named could not be read.`
      );
    }
    return {
      ...diagram,
      matches: isUnread ? undefined : matches,
      nodes: Object.fromEntries(
        Object.entries(nodes).map(([id, node]) => [id, withPlacedCode(node)])
      ),
      arrows: arrows.map(withPlacedCode),
    };
  }

  function tidyPanel(panel: AnswerPanel): AnswerPanel {
    const { text, steps, diagram, table, code = [] } = panel;
    const isOnlyCode = [text, steps, diagram, table].every(
      (form) => form === undefined
    );
    const references = code.map(tidyReference);
    const isLost = references.every(
      (reference) =>
        typeof findLines({ code: reference, repository }) === "string"
    );
    return {
      ...panel,
      steps: steps?.map(withPlacedCode),
      diagram: diagram && tidyDiagram(diagram),
      // A point that is nothing but its code is lost without it, so that is the agent's to correct.
      code:
        isOnlyCode && isLost
          ? references
          : references.flatMap((reference) => placedCode(reference) ?? []),
    };
  }

  const panels = withOwnTitles(draft.panels).map(tidyPanel);
  const { at } = draft;
  const flows =
    draft.flows &&
    [...new Set(draft.flows)].map((flow) => flow.replace(/^#flow\//, ""));
  for (const flow of flows ?? []) {
    if (!flowTitles.has(flow)) {
      notes.add(`A link to the flow "${flow}", which the map does not have.`);
    }
  }
  return {
    draft: {
      ...draft,
      at: at !== undefined && hasRoom({ at, panels, places }) ? at : undefined,
      panels,
      flows: flows?.filter(
        (flow, index) => flowTitles.has(flow) && flows.indexOf(flow) === index
      ),
    },
    notes: [...notes],
  };
}
