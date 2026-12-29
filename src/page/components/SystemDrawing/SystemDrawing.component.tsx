import { withKeys } from "#page/model/keys.ts";
import { nodesOfSteps } from "#page/model/relations.ts";
import { Arrow } from "../Drawing/Arrow.component.tsx";
import { isWordAtEnd } from "../Drawing/Drawing.changes.ts";
import { Drawing } from "../Drawing/Drawing.component.tsx";
import { DrawnNode } from "../Drawing/DrawnNode.component.tsx";
import { Zone } from "../Drawing/Zone.component.tsx";
import { ZoneTitle } from "../Drawing/ZoneTitle.component.tsx";
import { ConnectionLabel } from "./ConnectionLabel.component.tsx";
import { useScrollToNodes } from "./SystemDrawing.hooks.ts";
import type { SystemDrawingProps } from "./SystemDrawing.types.ts";

/** Boxes and arrows: outlines every box the steps use, and lights up what is busy in one. */
export function SystemDrawing({
  id: elementId = "system-drawing",
  title = "System diagram",
  system: { label: description, size, zones, nodes, connections },
  path,
  step,
  kinds,
  picked,
  onPick,
  isShown,
  added,
  changes,
}: SystemDrawingProps) {
  const drawn = Object.entries(nodes);
  const used = nodesOfSteps({ connections, steps: path ?? [] });
  const atWork = nodesOfSteps({
    connections,
    steps: step === undefined ? [] : [step],
  });
  const busy = added === undefined ? atWork : new Set(added);
  const signals = new Set(step?.signals);
  const isNarrowed = kinds.length > 0;
  const isFading =
    !isNarrowed &&
    changes === undefined &&
    added === undefined &&
    path !== undefined;
  const usedSignals = new Set(
    (path ?? []).flatMap((each) => each.signals ?? [])
  );
  const arrows = withKeys(connections, ({ path: arrowPath }) => arrowPath);
  const paths = connections.map((connection) => connection.path);
  const frameRef = useScrollToNodes({ step, kinds, isShown });

  /** Whether none of these boxes is of a kind the drawing is narrowed to. */
  function isOut(...ids: string[]): boolean {
    return (
      isNarrowed &&
      !ids.some((id) => kinds.some((kind) => kind === nodes[id]?.kind))
    );
  }

  return (
    <Drawing
      id={elementId}
      title={title}
      label={description}
      size={size}
      frameRef={frameRef}
      isBuilding={added !== undefined}
      dims={isFading ? "unused" : undefined}
    >
      {zones.map((zone) => (
        <Zone key={zone.title} {...zone} />
      ))}
      {arrows.map(
        ({ key, item: { signal, from, to, path: arrowPath, isLater } }) => (
          <Arrow
            key={key}
            path={arrowPath}
            isLater={isLater}
            isBusy={signals.has(signal)}
            isUsed={usedSignals.has(signal)}
            isOut={isOut(from, to)}
            change={changes?.arrows[arrowPath]}
          />
        )
      )}
      {arrows.map(({ key, item: { signal, from, to, label } }) => (
        <ConnectionLabel
          key={key}
          label={label}
          isBusy={signals.has(signal)}
          isOut={isOut(from, to)}
          isFaded={isFading && !usedSignals.has(signal)}
        />
      ))}
      {zones.map((zone) => (
        <ZoneTitle key={zone.title} {...zone} />
      ))}
      {drawn.map(([id, node]) => (
        <DrawnNode
          key={id}
          id={id}
          drawn={node}
          isPicked={id === picked}
          isBusy={busy.has(id)}
          isUsed={used.has(id)}
          isOut={isOut(id)}
          change={changes?.nodes[id]}
          isChangeAtEnd={
            changes !== undefined &&
            isWordAtEnd({ box: node.box, kind: node.kind, paths })
          }
          onPick={onPick}
        />
      ))}
    </Drawing>
  );
}
