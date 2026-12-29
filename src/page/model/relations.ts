import type {
  MapEntry,
  PageActor,
  PageCase,
  PageConnection,
  PageDrawing,
  PageFlow,
  PageStep,
  Workspace,
} from "#config/page-map.types.ts";
import type { SequenceRow } from "../components/SequenceDrawing/SequenceDrawing.types.ts";

type InWorkspaces = { workspaces: Workspace[]; workspace: Workspace };

/** The workspaces this one lists among its dependencies. */
export function importsOf({ workspaces, workspace }: InWorkspaces) {
  return workspaces.filter(({ path }) => workspace.imports.includes(path));
}

/** The workspaces that list this one among theirs. */
export function importersOf({ workspaces, workspace }: InWorkspaces) {
  return workspaces.filter(({ imports }) => imports.includes(workspace.path));
}

function reach({
  workspaces,
  workspace,
  next,
}: InWorkspaces & { next: typeof importsOf }): Set<string> {
  const reached = new Set<string>();
  const waiting = [workspace];

  for (const current of waiting) {
    for (const found of next({ workspaces, workspace: current })) {
      if (!reached.has(found.path)) {
        reached.add(found.path);
        waiting.push(found);
      }
    }
  }

  return reached;
}

/** Everything a workspace depends on, and everything that depends on it, however far. */
export function reachOf({ workspaces, workspace }: InWorkspaces) {
  return {
    below: reach({ workspaces, workspace, next: importsOf }),
    above: reach({ workspaces, workspace, next: importersOf }),
  };
}

/** The boxes these steps use: at either end of their arrows, and those they name. */
export function nodesOfSteps({
  connections,
  steps,
}: {
  connections: PageConnection[];
  steps: PageStep[];
}): Set<string> {
  const signals = new Set(steps.flatMap((step) => step.signals ?? []));
  return new Set([
    ...connections
      .filter(({ signal }) => signals.has(signal))
      .flatMap(({ from, to }) => [from, to]),
    ...steps.flatMap(({ boxes }) => boxes ?? []),
  ]);
}

/** The steps of a flow: its usual path, or up to where `flowCase` leaves it and then the case's. */
export function pathOf({
  flow,
  flowCase,
}: {
  flow: PageFlow;
  flowCase: PageCase | undefined;
}): PageStep[] {
  if (flowCase === undefined) {
    return flow.steps;
  }
  return [...flow.steps.slice(0, flowCase.after), ...flowCase.steps];
}

/**
 * Steps as a sequence: who takes part, in the order they come up, and what each step sends. A step
 * that moves nothing is work of the boxes it names. Those that a step names beside what moves take
 * part too, since its sentence is about them.
 */
export function sequenceOf({
  system: { nodes, connections },
  path,
}: {
  system: PageDrawing;
  path: PageStep[];
}): { actors: PageActor[]; rows: SequenceRow[] } {
  const rows = path.flatMap(({ text, signals = [], boxes = [] }, step) => {
    // In the order the step tells them. The arrows of the system are listed in no order of time.
    const sent = signals.flatMap((name) =>
      connections.filter(({ signal }) => signal === name)
    );
    // The first message has the step's words. The others only say what they carry.
    const messages = sent.map(
      ({ from, to, label, signal, isLater }, index) => ({
        step,
        from,
        to,
        text: index === 0 ? text : (label?.text ?? signal),
        isReply: isLater,
      })
    );
    return messages.length > 0
      ? messages
      : boxes.map((box) => ({
          step,
          from: box,
          to: box,
          text,
          isReply: false,
        }));
  });
  const ids = new Set(
    path.flatMap(({ boxes = [] }, step) => [
      ...rows
        .filter((row) => row.step === step)
        .flatMap(({ from, to }) => [from, to]),
      ...boxes,
    ])
  );
  return {
    rows,
    actors: [...ids].flatMap((id) => {
      const node = nodes[id];
      return node === undefined
        ? []
        : [{ id, title: node.title, summary: node.summary }];
    }),
  };
}

/** The names of the entries that use this one. */
export function usersOf({
  entries,
  name,
}: {
  entries: MapEntry[];
  name: string;
}): string[] {
  return entries
    .filter((entry) => entry.uses.includes(name))
    .map((entry) => entry.name);
}

/** The entries by group, both in the order they are written. */
export function groupsOf(entries: MapEntry[]): Map<string, MapEntry[]> {
  const groups = new Map<string, MapEntry[]>();
  for (const entry of entries) {
    groups.set(entry.group, [...(groups.get(entry.group) ?? []), entry]);
  }
  return groups;
}
