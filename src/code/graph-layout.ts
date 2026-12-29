/** Finds places for the parts of a diagram, and draws the arrows between them. */
import { Graph, layout, type Point } from "@dagrejs/dagre";
import { lettersIn } from "../config/letters.ts";
import type {
  Box,
  ConnectionLabel,
  GraphDirection,
  NodeShape,
  Size,
  Zone,
} from "../config/map.types.ts";
import type { PageDrawing } from "../config/page-map.types.ts";

/** What the layout needs to know of a part. */
export type LaidNode = {
  id: string;
  title: string;
  summary: string[];
  rows: string[];
  shape: NodeShape;
  group: string | undefined;
  /** What it is, which the page shows with an icon on its top left corner. */
  kind?: string | undefined;
};

export type LaidArrow = { from: string; to: string; text: string | undefined };

/** Where an arrow bends, and the middle of its label. */
type LaidLine = { points?: Point[]; x?: number; y?: number };

type Layout = {
  size: Size;
  boxes: Map<string, Box>;
  /** In the order of the arrows given. */
  arrows: { path: string; label: ConnectionLabel | undefined }[];
  zones: Zone[];
};

/** About how wide a letter is, in the drawing's units, at the sizes `Drawing.module.css` sets. */
const TITLE_LETTER = 9.4;
const SMALL_LETTER = 7.6;
const LINE_HEIGHT = 18;
/** The title, the rule under it and its summary, and the space around the rows. */
const ROWS_HEAD = 52;
/** What the lid of a store takes, under which its text stands. */
const STORE_LID = 18;
const LABEL_HEIGHT = 22;
const LEAST_WIDTH = 120;
/** What a zone keeps free around its boxes, more at its top, for its title. */
const ZONE_PADDING = 18;
const ZONE_HEAD = 54;
/** What the drawing keeps free around everything. */
const MARGIN = 20;
/** An arrow stops this short of its box, so its head shows. */
const HEAD_GAP = 4;
/** What stays free between parts of a drawing that nothing connects. */
const BETWEEN = 48;
/** About how wide a drawing of many such parts may get, before they stand in rows. */
const ROW_WIDTH = 1200;

function sizeOf({ title, summary, rows, shape }: LaidNode): Size {
  const text = Math.max(
    lettersIn(title) * TITLE_LETTER,
    ...[...summary, ...rows].map((line) => lettersIn(line) * SMALL_LETTER)
  );
  const width = Math.max(LEAST_WIDTH, Math.ceil(text + 40));
  if (rows.length > 0) {
    return {
      width,
      height:
        ROWS_HEAD +
        (summary.length + rows.length) * LINE_HEIGHT +
        (shape === "store" ? STORE_LID : 0),
    };
  }
  const height =
    48 + summary.length * LINE_HEIGHT + (shape === "store" ? STORE_LID : 0);
  if (shape === "decision") {
    // Its text stands in the middle half of a diamond.
    return { width: Math.ceil(width * 1.4), height: height + 48 };
  }
  return { width, height };
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function at({ x, y }: Point): string {
  return `${round(x)} ${round(y)}`;
}

/** How far down a corner starts, or a store's lid bends, as `NodeOutline` draws them. */
function cornerOf({ box, shape }: { box: Box; shape: NodeShape }): number {
  const isPill = shape === "round" || shape === "start" || shape === "end";
  return isPill ? Math.min(box.height / 2, 28) : 14;
}

/**
 * How far from the middle of a side an arrow meets it, toward something `away` from that middle.
 * It is straight where it can be, and never past `most`. Two arrows meet the side in the order
 * of the places they lead to.
 */
function alongSide({ away, most }: { away: number; most: number }): number {
  const straight = most / 2;
  const over = Math.abs(away) - straight;
  return over <= 0
    ? away
    : Math.sign(away) * (straight + (straight * over) / (over + straight));
}

/** What stays free on a side between an arrow that leaves and one that comes, for its head. */
const BETWEEN_WAYS = 11;

/** An end of an arrow, before the others on its side make room for each other. */
type End = {
  box: Box;
  shape: NodeShape;
  /** The place it leads to, or comes from. */
  toward: Point;
  isComing: boolean;
  direction: GraphDirection;
  kind?: string | undefined;
};

/** How far from the left the icon of a box reaches along its top, with room for an arrow's head. */
const ICON_ROOM = 34;

/** Half of the side an arrow meets, how far the box reaches to it, and which of the two sides it is. */
function sideOf({ box, toward, direction }: End) {
  const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const isRight = direction === "right";
  return {
    center,
    half: (isRight ? box.height : box.width) / 2,
    reach: (isRight ? box.width : box.height) / 2,
    away: isRight ? toward.y - center.y : toward.x - center.x,
    way: Math.sign(isRight ? toward.x - center.x : toward.y - center.y),
  };
}

/** How far from the middle each arrow of one side meets it, in order, with room for the heads. */
function spreadAlong(ends: End[]): Map<End, number> {
  const wanted = ends
    .map((end) => {
      const { half, away } = sideOf(end);
      const { shape } = end;
      const most =
        shape === "decision"
          ? half / 2
          : Math.max(half - cornerOf(end), half / 4);
      return { end, away, along: alongSide({ away, most }) };
    })
    .toSorted(
      (first, second) => first.along - second.along || first.away - second.away
    );
  const [first] = ends;
  if (first === undefined) {
    return new Map();
  }
  const { half, way } = sideOf(first);
  const limit = Math.max(
    half * (first.shape === "decision" ? 0.5 : 0.8),
    ...wanted.map(({ along }) => Math.abs(along))
  );
  // An icon there would cover the head of an arrow.
  const isUnderIcon =
    first.kind !== undefined && first.direction === "down" && way < 0;
  const least = isUnderIcon ? Math.max(-limit, ICON_ROOM - half) : -limit;
  const places = wanted.map(({ along }) => Math.max(along, least));
  // Two that go the same way can meet the side at one place.
  const isCrowded = wanted.map(
    ({ end }, index) =>
      index > 0 && wanted[index - 1]?.end.isComing !== end.isComing
  );
  const count = isCrowded.filter(Boolean).length;
  const gap = Math.min(BETWEEN_WAYS, (limit - least) / Math.max(count, 1));

  function moveDown(start: number[]): number[] {
    const moved: number[] = [];
    for (const [index, place] of start.entries()) {
      const before = moved[index - 1] ?? least;
      moved.push(
        Math.max(place, before + (isCrowded[index] === true ? gap : 0))
      );
    }
    return moved;
  }
  const pushed =
    moveDown(places).reduce(
      (sum, place, index) => sum + place - (places[index] ?? 0),
      0
    ) / places.length;
  // Down alone would leave the middle, so all start as much higher.
  const spread = moveDown(places.map((place) => place - pushed));
  for (let index = spread.length - 1; index >= 0; index -= 1) {
    const after = spread[index + 1];
    const most =
      after === undefined
        ? limit
        : after - (isCrowded[index + 1] === true ? gap : 0);
    spread[index] = Math.min(spread[index] ?? 0, most);
  }
  return new Map(wanted.map(({ end }, index) => [end, spread[index] ?? 0]));
}

/** Where an arrow meets a box's outline, on the side the drawing leads to or from. */
function edgeAt({ end, along }: { end: End; along: number }): Point {
  const { box, shape, direction } = end;
  const { center, half, reach, way } = sideOf(end);
  const isRight = direction === "right";
  const share = Math.min(1, Math.abs(along) / half);
  const corner = cornerOf({ box, shape });
  const inCorner = Math.max(0, Math.abs(along) - (half - corner));
  // How far the outline draws back from the rectangle around it, there.
  function drawnBack(): number {
    if (shape === "decision") {
      return reach * share;
    }
    if (shape === "store") {
      return isRight ? 0 : (STORE_LID / 2) * (1 - Math.sqrt(1 - share ** 2));
    }
    return corner - Math.sqrt(corner ** 2 - inCorner ** 2);
  }
  const out = way * (reach - drawnBack());
  return isRight
    ? { x: center.x + out, y: center.y + along }
    : { x: center.x + along, y: center.y + out };
}

/** How far an arrow to its own box reaches out of it, half of how wide it is there, and how much more each other one takes. */
const LOOP = { reach: 34, half: 9, more: 5, further: 16 };
/** What stays free between such an arrow and its label. */
const LOOP_GAP = 6;

/** The room that a box's arrows to itself take on their side of it, with their labels. */
function loopRoom({
  texts,
  direction,
}: {
  texts: (string | undefined)[];
  direction: GraphDirection;
}): number {
  if (texts.length === 0) {
    return 0;
  }
  const widest = Math.max(...texts.map((text = "") => lettersIn(text)));
  const labels =
    direction === "right"
      ? texts.length * LABEL_HEIGHT
      : widest * SMALL_LETTER + LOOP_GAP;
  return LOOP.reach + (texts.length - 1) * LOOP.further + labels;
}

/**
 * An arrow that comes back to its own box, where no other arrow leads: at the box's right, or
 * under it when the drawing leads to the right.
 */
function loopAt({
  box: { x, y, width, height },
  shape,
  text = "",
  direction,
  nth,
  count,
}: {
  box: Box;
  shape: NodeShape;
  text: string | undefined;
  direction: GraphDirection;
  /** Which of the box's own arrows it is, from 0, and how many there are. */
  nth: number;
  count: number;
}): LaidLine {
  const isRight = direction === "right";
  // As if at the right. Under the box, across and along change places.
  const [side, reach, middle] = isRight
    ? [width / 2, height / 2, x + width / 2]
    : [height / 2, width / 2, y + height / 2];
  const edge = isRight ? y + height : x + width;
  const half = Math.min(LOOP.half + nth * LOOP.more, side - 4);
  const start = edge - (shape === "decision" ? (half / side) * reach : 0);
  const out = edge + LOOP.reach + nth * LOOP.further;
  // The labels stand under each other, past the widest.
  const past = edge + LOOP.reach + (count - 1) * LOOP.further;

  function point({ along, across }: { along: number; across: number }): Point {
    return isRight ? { x: along, y: across } : { x: across, y: along };
  }
  return {
    points: [
      point({ along: middle - half, across: start }),
      point({ along: middle - 2 * half, across: out }),
      point({ along: middle + 2 * half, across: out }),
      point({ along: middle + half, across: start + HEAD_GAP }),
    ],
    ...(isRight
      ? { x: middle, y: past + (nth + 0.5) * LABEL_HEIGHT }
      : {
          x: past + LOOP_GAP + (lettersIn(text) * SMALL_LETTER) / 2,
          y: middle + (nth - (count - 1) / 2) * LABEL_HEIGHT,
        }),
  };
}

/** The curve those four points shape. */
function loopThrough(points: Point[]): string {
  const [start, ...others] = points.map(at);
  return `M${start} C${others.join(" ")}`;
}

/**
 * A line through all of these points, so also through the middle of its label. It bends between
 * them, and at each one leads where the drawing does.
 */
function pathThrough({
  points,
  direction,
}: {
  points: Point[];
  direction: GraphDirection;
}): string {
  const last = points.at(-1);
  const before = points.at(-2);
  if (last === undefined || before === undefined) {
    return "";
  }
  const isRight = direction === "right";
  const end = isRight
    ? { x: last.x - Math.sign(last.x - before.x) * HEAD_GAP, y: last.y }
    : { x: last.x, y: last.y - Math.sign(last.y - before.y) * HEAD_GAP };
  const all = [...points.slice(0, -1), end];
  return all
    .map((point, index) => {
      const previous = all[index - 1];
      if (previous === undefined) {
        return `M${at(point)}`;
      }
      const middle = {
        x: (previous.x + point.x) / 2,
        y: (previous.y + point.y) / 2,
      };
      const first = isRight
        ? { x: middle.x, y: previous.y }
        : { x: previous.x, y: middle.y };
      const second = isRight
        ? { x: middle.x, y: point.y }
        : { x: point.x, y: middle.y };
      return `C${at(first)} ${at(second)} ${at(point)}`;
    })
    .join(" ");
}

/** The group of each part that has one, by the part's id. */
export function groupsById(
  parts: [string, { group?: string | undefined }][]
): Record<string, string> {
  return Object.fromEntries(
    parts.flatMap(([id, { group }]) =>
      group === undefined ? [] : [[id, group]]
    )
  );
}

/** Arranges a drawing's boxes and arrows again, with those that were added to it. */
export function arrangeAgain<Drawing extends PageDrawing>({
  drawing,
  arranged: { direction, groups },
}: {
  drawing: Drawing;
  arranged: NonNullable<PageDrawing["arranged"]>;
}): Drawing {
  const laid = layoutGraph({
    direction,
    nodes: Object.entries(drawing.nodes).map(([id, node]) => ({
      ...node,
      id,
      group: groups[id],
    })),
    arrows: drawing.connections.map(({ from, to, label }) => ({
      from,
      to,
      text: label?.text,
    })),
  });
  return {
    ...drawing,
    size: laid.size,
    zones: laid.zones,
    nodes: Object.fromEntries(
      Object.entries(drawing.nodes).map(([id, node]) => [
        id,
        { ...node, box: laid.boxes.get(id) ?? node.box },
      ])
    ),
    connections: drawing.connections.map((connection, index) => ({
      ...connection,
      ...laid.arrows[index],
    })),
  };
}

/** How wide a zone must be to hold its title. */
function titleWidth(title: string): number {
  return lettersIn(title) * TITLE_LETTER + 2 * ZONE_PADDING;
}

/** The zone around the places of a group's boxes. */
function zoneAround({ title, boxes }: { title: string; boxes: Box[] }): Zone {
  const x = Math.min(...boxes.map((box) => box.x)) - ZONE_PADDING;
  const y = Math.min(...boxes.map((box) => box.y)) - ZONE_HEAD;
  const right = Math.max(...boxes.map((box) => box.x + box.width));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  return {
    title,
    box: {
      x,
      y,
      width: Math.max(right + ZONE_PADDING - x, titleWidth(title)),
      height: bottom + ZONE_PADDING - y,
    },
  };
}

/** `place` is the box with what must stay free around it. */
type PlacedNode = LaidNode & { box: Box; place: Box };

/** An arrow with its place among those given. */
type Drawn = LaidArrow & { index: number };

/** What has arrows between it, or shares a zone. */
type Cluster = { nodes: LaidNode[]; arrows: Drawn[] };

type PlacedCluster = { nodes: PlacedNode[]; lines: Map<number, LaidLine> };

/** Splits a drawing where no arrow and no group leads from one part to another. */
function clustersOf({
  nodes,
  arrows,
}: {
  nodes: LaidNode[];
  arrows: Drawn[];
}): Cluster[] {
  const clusterOf = new Map(nodes.map(({ id }, index) => [id, index]));
  function join(first: string, second: string) {
    const [kept, joined] = [clusterOf.get(first), clusterOf.get(second)];
    if (kept === undefined || joined === undefined || kept === joined) {
      return;
    }
    for (const [id, cluster] of clusterOf) {
      if (cluster === joined) {
        clusterOf.set(id, kept);
      }
    }
  }
  const firstOf = new Map<string, string>();
  for (const { id, group } of nodes) {
    if (group !== undefined) {
      join(firstOf.get(group) ?? id, id);
      firstOf.set(group, firstOf.get(group) ?? id);
    }
  }
  for (const { from, to } of arrows) {
    join(from, to);
  }
  return [...new Set(clusterOf.values())].map((cluster) => ({
    nodes: nodes.filter(({ id }) => clusterOf.get(id) === cluster),
    arrows: arrows.filter(({ from }) => clusterOf.get(from) === cluster),
  }));
}

/** Puts each part after the ones that lead to it, with the fewest crossings it finds. */
function placeCluster({
  cluster: { nodes, arrows },
  direction,
}: {
  cluster: Cluster;
  direction: GraphDirection;
}): PlacedCluster {
  const graph = new Graph({ multigraph: true, compound: true });
  graph.setGraph({
    rankdir: direction === "right" ? "LR" : "TB",
    nodesep: 60,
    edgesep: 24,
    ranksep: direction === "right" ? 60 : 50,
  });
  graph.setDefaultEdgeLabel(() => ({}));

  // A group's name could be a part's id, and a number cannot be one of ours.
  const groupIds = new Map(
    groupsIn(nodes).map((group, index) => [group, `group ${index}`])
  );
  for (const id of groupIds.values()) {
    graph.setNode(id, {});
  }
  const wide = new Set(widestOfGroups(nodes));
  const sizes = new Map<string, Size>();
  for (const node of nodes) {
    const size = sizeOf(node);
    sizes.set(node.id, size);
    const texts = arrows
      .filter(({ from, to }) => from === node.id && to === node.id)
      .map(({ text }) => text);
    // The same on both sides, so the box stays in the middle, and arrows to it straight.
    const room = 2 * loopRoom({ texts, direction });
    const least =
      wide.has(node.id) && node.group !== undefined
        ? titleWidth(node.group) - 2 * ZONE_PADDING
        : 0;
    graph.setNode(`part ${node.id}`, {
      width: Math.max(size.width + (direction === "right" ? 0 : room), least),
      height: size.height + (direction === "right" ? room : 0),
    });
    const group =
      node.group === undefined ? undefined : groupIds.get(node.group);
    if (group !== undefined) {
      graph.setParent(`part ${node.id}`, group);
    }
  }
  for (const { from, to, text, index } of arrows) {
    const label =
      text === undefined
        ? {}
        : {
            width: lettersIn(text) * SMALL_LETTER + 12,
            height: LABEL_HEIGHT,
            labelpos: "c",
          };
    graph.setEdge(`part ${from}`, `part ${to}`, label, String(index));
  }
  layout(graph);

  const placed = nodes.map((node) => {
    const { x, y, ...taken } = graph.node(`part ${node.id}`);
    function around({ width, height }: Size): Box {
      return { x: x - width / 2, y: y - height / 2, width, height };
    }
    return {
      ...node,
      box: around(sizes.get(node.id) ?? taken),
      place: around(taken),
    };
  });
  const partOf = new Map(placed.map((part) => [part.id, part]));
  const lines = new Map<number, LaidLine>();
  for (const { from, to, text, index } of arrows) {
    const source = partOf.get(from);
    if (from === to && source !== undefined) {
      const own = arrows.filter(
        (arrow) => arrow.from === from && arrow.to === from
      );
      const nth = own.findIndex((arrow) => arrow.index === index);
      const { box, shape } = source;
      lines.set(
        index,
        loopAt({ box, shape, text, direction, nth, count: own.length })
      );
    } else {
      lines.set(index, graph.edge(`part ${from}`, `part ${to}`, String(index)));
    }
  }
  return { nodes: placed, lines };
}

/** The widest part of each group, which gets the room that the group's title needs. */
function widestOfGroups(nodes: LaidNode[]): string[] {
  return groupsIn(nodes).flatMap((group) => {
    const [widest] = nodes
      .filter((node) => node.group === group)
      .toSorted((first, second) => sizeOf(second).width - sizeOf(first).width);
    return widest === undefined ? [] : [widest.id];
  });
}

function groupsIn(nodes: LaidNode[]): string[] {
  return [...new Set(nodes.flatMap(({ group }) => group ?? []))];
}

/** The zones around the groups of these parts. */
function zonesOf(nodes: PlacedNode[]): Zone[] {
  return groupsIn(nodes).map((title) =>
    zoneAround({
      title,
      boxes: nodes.flatMap(({ group, place }) =>
        group === title ? [place] : []
      ),
    })
  );
}

/** The rectangle around all of these parts, their zones, their arrows and the labels. */
function boundsOf({
  nodes,
  lines,
  arrows,
}: PlacedCluster & { arrows: Drawn[] }): Box {
  const all: Box[] = [
    ...nodes.map(({ box }) => box),
    ...zonesOf(nodes).map(({ box }) => box),
    ...arrows.flatMap(({ index, text = "" }) => {
      const { points = [], x = 0, y = 0 } = lines.get(index) ?? {};
      const width = lettersIn(text) * SMALL_LETTER;
      return [
        ...points.map((point) => ({ ...point, width: 0, height: 0 })),
        ...(width === 0
          ? []
          : [
              {
                x: x - width / 2,
                y: y - LABEL_HEIGHT / 2,
                width,
                height: LABEL_HEIGHT,
              },
            ]),
      ];
    }),
  ];
  const x = Math.min(...all.map((box) => box.x));
  const y = Math.min(...all.map((box) => box.y));
  return {
    x,
    y,
    width: Math.max(...all.map((box) => box.x + box.width)) - x,
    height: Math.max(...all.map((box) => box.y + box.height)) - y,
  };
}

/** Moves placed parts, with their arrows, by whole units. */
function movedBy({
  cluster: { nodes, lines },
  x: across,
  y: down,
}: {
  cluster: PlacedCluster;
  x: number;
  y: number;
}): PlacedCluster {
  function movedBox(box: Box): Box {
    return {
      ...box,
      x: Math.round(box.x + across),
      y: Math.round(box.y + down),
    };
  }
  function moved(point: Point): Point {
    return { x: point.x + across, y: point.y + down };
  }
  return {
    nodes: nodes.map((node) => ({
      ...node,
      box: movedBox(node.box),
      place: movedBox(node.place),
    })),
    lines: new Map(
      [...lines].map(([index, { points = [], x = 0, y = 0 }]) => [
        index,
        { points: points.map(moved), ...moved({ x, y }) },
      ])
    ),
  };
}

/**
 * Arranges a drawing. Parts that nothing connects stand in rows of their own, the largest first,
 * so many of them make no endless line.
 */
export function layoutGraph({
  nodes,
  arrows,
  direction,
}: {
  nodes: LaidNode[];
  arrows: LaidArrow[];
  direction: GraphDirection;
}): Layout {
  const ids = new Set(nodes.map(({ id }) => id));
  const drawn = arrows
    .map((arrow, index) => ({ ...arrow, index }))
    .filter(({ from, to }) => ids.has(from) && ids.has(to));
  const clusters = clustersOf({ nodes, arrows: drawn })
    .map((cluster) => {
      const placed = placeCluster({ cluster, direction });
      return {
        placed,
        bounds: boundsOf({ ...placed, arrows: cluster.arrows }),
      };
    })
    .toSorted((first, second) => second.bounds.height - first.bounds.height);
  const widest = Math.max(
    ROW_WIDTH,
    ...clusters.map(({ bounds }) => bounds.width)
  );

  const isRight = direction === "right";
  const size = { width: 0, height: 0 };
  const row = { x: 0, y: 0, height: 0 };
  const parts = new Map<string, PlacedNode>();
  const lines = new Map<number, LaidLine>();
  /** From where to where, along the drawing, each part reaches that this one is connected with. */
  const spansBeside = new Map<string, { from: number; to: number }[]>();
  const zones: Zone[] = [];
  for (const { placed, bounds } of clusters) {
    if (row.x > 0 && row.x + bounds.width > widest) {
      row.y += row.height + BETWEEN;
      row.x = 0;
      row.height = 0;
    }
    const moved = movedBy({
      cluster: placed,
      x: MARGIN + row.x - bounds.x,
      y: MARGIN + row.y - bounds.y,
    });
    const spans = moved.nodes.map(({ box: { x, y, width, height } }) =>
      isRight ? { from: x, to: x + width } : { from: y, to: y + height }
    );
    for (const node of moved.nodes) {
      parts.set(node.id, node);
      spansBeside.set(node.id, spans);
    }
    for (const [index, line] of moved.lines) {
      lines.set(index, line);
    }
    zones.push(...zonesOf(moved.nodes));
    row.height = Math.max(row.height, bounds.height);
    size.width = Math.max(size.width, row.x + bounds.width + 2 * MARGIN);
    size.height = Math.max(size.height, row.y + row.height + 2 * MARGIN);
    row.x += bounds.width + BETWEEN;
  }

  const ends = arrows.map(({ from, to }, index) => {
    const { points = [], x = 0, y = 0 } = lines.get(index) ?? {};
    const [source, target] = [parts.get(from), parts.get(to)];
    if (from === to || source === undefined || target === undefined) {
      return undefined;
    }
    const [, second = { x, y }] = points;
    const beforeLast = points.at(-2) ?? second;
    return {
      start: { ...source, toward: second, isComing: false, direction },
      end: { ...target, toward: beforeLast, isComing: true, direction },
    };
  });
  const sides = Map.groupBy(
    ends.flatMap((both) => (both === undefined ? [] : [both.start, both.end])),
    (end) => `${sideOf(end).way} ${end.id}`
  );
  const alongs = new Map(
    [...sides.values()].flatMap((side) => [...spreadAlong(side)])
  );
  function meets(end: End): Point {
    return edgeAt({ end, along: alongs.get(end) ?? 0 });
  }

  /**
   * From where to where the boxes reach that stand in one line across the drawing, by its middle. Those
   * that nothing connects with this one stand elsewhere, and can have their middle there by chance.
   */
  function lineAt({
    middle,
    id,
  }: {
    middle: number;
    id: string;
  }): { from: number; to: number } | undefined {
    const own = (spansBeside.get(id) ?? []).filter(
      ({ from, to }) => Math.abs((from + to) / 2 - middle) < 2
    );
    return own.length === 0
      ? undefined
      : {
          from: Math.min(...own.map(({ from }) => from)),
          to: Math.max(...own.map(({ to }) => to)),
        };
  }

  function movedTo({ point, along }: { point: Point; along: number }): Point {
    return isRight ? { x: along, y: point.y } : { x: point.x, y: along };
  }

  /**
   * Where an arrow is clear of the boxes beside its own. One that is wider reaches further out, and
   * an arrow that bent before that would run behind it.
   */
  function clearOf(end: End & { id: string }): Point[] {
    const { center, way } = sideOf(end);
    const line = lineAt({ middle: isRight ? center.x : center.y, id: end.id });
    const out = way < 0 ? line?.from : line?.to;
    const point = meets(end);
    // A diamond or a rounded box is met further in than it reaches. A turn right at the box would
    // leave the arrow's head no room, and it would point back.
    return out === undefined ||
      Math.abs(out - (isRight ? point.x : point.y)) <= 2 * HEAD_GAP
      ? []
      : [movedTo({ point, along: out })];
  }

  /** The points between its ends. Past a line of boxes it goes straight, from one side to the other. */
  function bendsOf({ points, id }: { points: Point[]; id: string }): Point[] {
    return points.slice(1, -1).flatMap((point, index) => {
      const line = lineAt({ middle: isRight ? point.x : point.y, id });
      if (line === undefined) {
        return [point];
      }
      const before = points[index] ?? point;
      const isOnward = isRight ? before.x < point.x : before.y < point.y;
      const { from, to } = line;
      return (isOnward ? [from, to] : [to, from]).map((along) =>
        movedTo({ point, along })
      );
    });
  }

  return {
    size: { width: Math.ceil(size.width), height: Math.ceil(size.height) },
    boxes: new Map([...parts].map(([id, { box }]) => [id, box])),
    zones,
    arrows: arrows.map(({ text }, index) => {
      const line = lines.get(index);
      if (line === undefined) {
        return { path: "", label: undefined };
      }
      const { points = [], x = 0, y = 0 } = line;
      const both = ends[index];
      return {
        path:
          both === undefined
            ? loopThrough(points)
            : pathThrough({
                points: [
                  meets(both.start),
                  ...clearOf(both.start),
                  ...bendsOf({ points, id: both.start.id }),
                  ...clearOf(both.end),
                  meets(both.end),
                ],
                direction,
              }),
        label:
          text === undefined
            ? undefined
            : { text, x: round(x), y: round(y + 5) },
      };
    }),
  };
}
