import { useComponents } from "#page/components.hooks.ts";
import { reachOf } from "#page/model/relations.ts";
import { Arrow } from "../Drawing/Arrow.component.tsx";
import { Drawing } from "../Drawing/Drawing.component.tsx";
import { DrawnNode } from "../Drawing/DrawnNode.component.tsx";
import { Zone } from "../Drawing/Zone.component.tsx";
import { ZoneTitle } from "../Drawing/ZoneTitle.component.tsx";
import { Stage } from "../Stage/Stage.component.tsx";
import { WorkspaceDetails } from "./WorkspaceDetails.component.tsx";
import { importArrows, isTraced } from "./WorkspacesDrawing.data.ts";
import { usePicked } from "./WorkspacesDrawing.hooks.ts";
import type { WorkspacesDrawingProps } from "./WorkspacesDrawing.types.ts";
import styles from "./WorkspacesDrawing.module.css";

/** The workspaces, and what the picked one depends on and what depends on it. */
export function WorkspacesDrawing({
  part,
  isShown,
  item,
}: WorkspacesDrawingProps) {
  const { workspaces, first, label, size, zones, captions } = part;
  const { Surface } = useComponents();
  const { frameRef, picked, pick } = usePicked({ part, first, item, isShown });
  const workspace = workspaces.find(({ path }) => path === picked);
  if (workspace === undefined) {
    return null;
  }
  const { below, above } = reachOf({ workspaces, workspace });

  return (
    <Stage
      drawing={
        <Drawing
          id="workspaces-drawing"
          title="Codebase diagram"
          label={label}
          size={size}
          frameRef={frameRef}
          dims="unrelated"
        >
          {zones.map((zone) => (
            <Zone key={zone.title} {...zone} />
          ))}
          {captions.map(({ text, x, y }) => (
            <text key={text} className={styles.caption} x={x} y={y}>
              {text}
            </text>
          ))}
          {importArrows(workspaces).map(({ from, to, path }) => (
            <Arrow
              key={`${from} ${to}`}
              path={path}
              isBusy={
                isTraced({ from, to, picked, reached: below }) ||
                isTraced({ from, to, picked, reached: above })
              }
            />
          ))}
          {zones.map((zone) => (
            <ZoneTitle key={zone.title} {...zone} />
          ))}
          {workspaces.map((drawn) => (
            <DrawnNode
              key={drawn.path}
              id={drawn.path}
              drawn={drawn}
              isPicked={drawn.path === picked}
              isSought={drawn.path === item?.name}
              isBusy={below.has(drawn.path) || above.has(drawn.path)}
              onPick={pick}
            />
          ))}
        </Drawing>
      }
    >
      <Surface>
        <WorkspaceDetails workspaces={workspaces} workspace={workspace} />
      </Surface>
    </Stage>
  );
}
