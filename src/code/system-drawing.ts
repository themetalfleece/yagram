import { checkBoxes } from "../check/boxes.ts";
import type { Box, SystemMap } from "../config/map.types.ts";
import type { PageConnection, PageDrawing } from "../config/page-map.types.ts";
import type { Repository } from "../sources/source.types.ts";
import { excerptReader } from "./excerpts.ts";
import { groupsById, layoutGraph } from "./graph-layout.ts";

/** Whether the map says where the boxes are. One box with a place asks for all the others'. */
function isPlaced({ nodes }: SystemMap): boolean {
  return Object.values(nodes).some(({ box }) => box !== undefined);
}

/** Where everything of the system's drawing is, as written, or as the package arranges it. */
function placesOf({ size, nodes, connections, zones, direction }: SystemMap): {
  size: PageDrawing["size"];
  zones: PageDrawing["zones"];
  boxes: Map<string, Box>;
  arrows: Pick<PageConnection, "path" | "label">[];
  problems: string[];
} {
  const parts = Object.entries(nodes);
  const placed = parts.flatMap(([id, { box }]): [string, Box][] =>
    box === undefined ? [] : [[id, box]]
  );
  if (placed.length > 0) {
    const boxes = new Map(placed);
    const problems = parts
      .filter(([id]) => !boxes.has(id))
      .map(
        ([, { title }]) =>
          `"${title}" has no place in the drawing of the system. Give every box a \`box\`, or none.`
      );
    if (size === undefined) {
      problems.push("The system's boxes have places. Give it a `size` too.");
    }
    return {
      problems: [
        ...problems,
        ...connections
          .filter(({ path }) => path === undefined)
          .map(
            ({ signal }) =>
              `The arrow of "${signal}" has no \`path\`, and the boxes have places.`
          ),
        ...connections
          .filter(({ label }) => typeof label === "string")
          .map(
            ({ signal }) =>
              `The label of "${signal}" needs an \`x\` and a \`y\`, since the boxes have places.`
          ),
        ...(size === undefined
          ? []
          : checkBoxes({
              drawing: "system",
              boxes: parts.flatMap(([, { title, summary, box }]) =>
                box === undefined ? [] : [{ title, summary, box }]
              ),
              size,
            })),
      ],
      size: size ?? { width: 0, height: 0 },
      zones: zones ?? [],
      boxes,
      arrows: connections.map(({ path = "", label }) => ({
        path,
        label: typeof label === "string" ? undefined : label,
      })),
    };
  }

  const laid = layoutGraph({
    direction: direction ?? "right",
    nodes: parts.map(([id, { title, summary, group, kind }]) => ({
      id,
      title,
      summary,
      rows: [],
      shape: "box",
      group,
      kind,
    })),
    arrows: connections.map(({ from, to, label }) => ({
      from,
      to,
      text: typeof label === "string" ? label : label?.text,
    })),
  });
  return {
    ...laid,
    problems:
      zones === undefined
        ? []
        : [
            "The system has `zones` and boxes without places. Name each box's zone in its `group`.",
          ],
  };
}

/** The system's drawing, with everything in its place. `nodes` have their counts filled in. */
export function describeSystemDrawing({
  system,
  repository,
}: {
  system: SystemMap;
  repository: Repository;
}): { drawing: PageDrawing; problems: string[] } {
  const { size, zones, boxes, arrows, problems } = placesOf(system);
  const excerptOf = excerptReader({
    place: "The drawing of the system",
    repository,
    problems,
  });
  return {
    problems,
    drawing: {
      label: system.label,
      size,
      zones,
      arranged: isPlaced(system)
        ? undefined
        : {
            direction: system.direction ?? "right",
            groups: groupsById(Object.entries(system.nodes)),
          },
      nodes: Object.fromEntries(
        Object.entries(system.nodes).map(
          ([id, { title, summary, details, technical = [], kind, code }]) => [
            id,
            {
              title,
              summary,
              details,
              rows: [],
              shape: "box",
              technical,
              kind,
              box: boxes.get(id) ?? { x: 0, y: 0, width: 0, height: 0 },
              code: excerptOf(code),
            },
          ]
        )
      ),
      connections: system.connections.map(
        ({ signal, from, to, isLater = false, code }, index) => ({
          signal,
          from,
          to,
          path: arrows[index]?.path ?? "",
          label: arrows[index]?.label,
          isLater,
          code: excerptOf(code),
        })
      ),
    },
  };
}
