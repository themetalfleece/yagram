/** What the page draws: the configuration joined with what the code says, all of it plain JSON. */
import type {
  Box,
  Caption,
  CodeReference,
  ConnectionLabel,
  Diagram,
  DrawnBox,
  Flow,
  FlowCase,
  FlowGroup,
  FlowStep,
  GraphDirection,
  NodeKind,
  NodeShape,
  Size,
  Zone,
} from "./map.types.ts";

/** A stretch of a file, as it stood when the page was made. */
export type Excerpt = {
  file: string;
  firstLine: number;
  text: string;
  /** The same text, a list of pieces for each line. */
  lines: CodePiece[][];
};

/** What a piece of code is, as far as its colour tells. */
export type CodeKind =
  "plain" | "comment" | "keyword" | "string" | "value" | "name";

export type CodePiece = { text: string; kind: CodeKind };

/** The flows with the code they were read from in place of where it is. */
export type PageStep = FlowStep<Excerpt>;
export type PageCase = FlowCase<Excerpt> & {
  /** A way an answer adds, whose `when` is the question. */
  isAnswer?: boolean | undefined;
};
export type PageFlow = Omit<Flow<Excerpt>, "cases"> & { cases: PageCase[] };
export type PageFlowGroup = Omit<FlowGroup<Excerpt>, "flows"> & {
  flows: PageFlow[];
};

/** A box of a drawing, in its place. */
export type PageNode = {
  title: string;
  summary: string[];
  rows: string[];
  details: string[];
  box: Box;
  shape: NodeShape;
  /** For an engineer. Only a box of the system has any. */
  technical: string[];
  /** Only a box of the system has one. */
  kind: NodeKind | undefined;
  code: Excerpt | undefined;
};

/** An arrow of a drawing, as it is drawn. */
export type PageConnection = {
  signal: string;
  from: string;
  to: string;
  path: string;
  label: ConnectionLabel | undefined;
  isLater: boolean;
  code: Excerpt | undefined;
};

/** Boxes and arrows, all in their places. */
export type PageDrawing = {
  label: string;
  size: Size;
  nodes: Record<string, PageNode>;
  connections: PageConnection[];
  zones: Zone[];
  /** How the package arranged it, to arrange it again with more in it. None on one with places. */
  arranged:
    | { direction: GraphDirection; groups: Record<string, string> }
    | undefined;
};

export type PageActor = { id: string; title: string; summary: string[] };

export type PageMessage = {
  from: string;
  to: string;
  text: string;
  isReply: boolean;
  code: Excerpt | undefined;
};

export type PageSequence = {
  label: string;
  actors: PageActor[];
  messages: PageMessage[];
};

/** A diagram as the page draws it. The steps are those that play on a drawing. */
export type PageDiagram =
  | { kind: "graph"; drawing: PageDrawing; steps: PageStep[] }
  | { kind: "sequence"; sequence: PageSequence };

/** Something in a group that uses others of its kind. */
export type MapEntry = {
  name: string;
  group: string;
  description: string;
  uses: string[];
};

export type Workspace = DrawnBox & {
  path: string;
  description: string;
  /** The paths of the workspaces among its dependencies. */
  imports: string[];
  libraries: string[];
};

/**
 * One row of a table: its name, shown as code, and a cell for each other column. Two can have one
 * name for the reader, and an `id` each.
 */
export type Row = { id?: string | undefined; name: string; facts: string[] };

type Titled = { title: string; text: string | undefined };

export type LinksPart = Titled & {
  kind: "links";
  id: string;
  entries: MapEntry[];
  first: string;
  hint: string;
  words: { uses: string; usedBy: string };
};

export type TablePart = Titled & {
  kind: "table";
  id: string;
  columns: string[];
  rows: Row[];
};

export type FactsPart = Titled & {
  kind: "facts";
  facts: { value: string; description: string }[];
};

export type WorkspacesPart = Titled & {
  kind: "workspaces";
  label: string;
  size: Size;
  zones: Zone[];
  captions: Caption[];
  first: string;
  workspaces: Workspace[];
};

export type DiagramPart = Titled & {
  kind: "diagram";
  id: string;
  diagram: PageDiagram;
};

export type PagePart =
  DiagramPart | LinksPart | TablePart | FactsPart | WorkspacesPart;

/** A list of what a flow tells, shown under its steps. */
export type Citation = {
  id: string;
  before: string;
  address: string | undefined;
};

/** A step of the tour, with everything that comes in it. */
export type PageTourStep = {
  title: string;
  /** A paragraph each. */
  texts: string[];
  /** The ids of the boxes it adds. */
  adds: string[];
  /** Which of the drawing's arrows it adds, by their index. */
  arrows: number[];
  code: Excerpt | undefined;
  /** The flow or case that shows it at work. */
  flow: { id: string; title: string } | undefined;
};

export type PageSystem = PageDrawing & {
  flows: PageFlowGroup[];
  tour: PageTourStep[];
  /** Whether someone wrote the tour, or it was made from the boxes. */
  hasOwnTour: boolean;
  citations: Citation[];
  searchHint: string | undefined;
  parts: PagePart[];
};

/**
 * One point of an answer. It has a `text`, a drawing, a `table` or `code`, or several of them, which
 * show in that order. The drawing is the system's, with `steps`, or a `diagram` of its own.
 */
export type AnswerPanel = {
  title: string;
  text?: string | undefined;
  /** What happens, step by step, on the panel's `diagram`, or on the system's drawing. */
  steps?: FlowStep[] | undefined;
  /** What the system's drawing does not show. */
  diagram?: Diagram | undefined;
  /** What is compared or listed. */
  table?: { columns: string[]; rows: string[][] } | undefined;
  /** What the point stands on. */
  code?: CodeReference[] | undefined;
};

/** What an agent replies to a question a reader asks on the page. */
export type AnswerDraft = {
  question: string;
  /** The address of the page it is added to. Without one it gets a page of its own. */
  at?: string | undefined;
  /** Whether it takes the place of the answer the reader asked from. */
  isChange?: boolean | undefined;
  /** The answer itself, in a sentence or two. The panels say why. */
  conclusion: string;
  panels: AnswerPanel[];
  /** The flows and cases it is about, such as `order/sold-out`. */
  flows?: string[] | undefined;
  /** What could not be confirmed in the code, a sentence each. */
  unconfirmed?: string[] | undefined;
  /** What the map says and the code does not, a sentence each, for whoever corrects the map. */
  corrections?: string[] | undefined;
};

export type PageAnswerPanel = Pick<AnswerPanel, "title" | "text" | "table"> & {
  /** What happens on the system's drawing. */
  steps: PageStep[];
  diagram: PageDiagram | undefined;
  code: Excerpt[];
};

/** An answer with the code it shows. */
export type PageAnswer = Omit<AnswerDraft, "panels" | "flows"> & {
  panels: PageAnswerPanel[];
  flows: { id: string; title: string }[];
  /** What in it is not true of the code or the map. */
  problems: string[];
  /** What the agent gave and the page could not show, a sentence each. */
  notes: string[];
  /** As the agent gave it, tidied, to go with a question about it. */
  draft: AnswerDraft;
};

export type Change = "added" | "changed" | "removed";

/** One thing said before and after. Neither side is there for what is new or gone. */
export type ChangedLine = {
  label: string;
  before: string | undefined;
  after: string | undefined;
};

export type ChangedItem = {
  id: string;
  title: string;
  change: Change;
  lines: ChangedLine[];
  /** Where the page shows it, for what it still has. */
  address: string | undefined;
};

export type ChangedSection = { title: string; items: ChangedItem[] };

/** A sentence whose words stayed while the code that bears it out changed. */
export type ClaimToReread = {
  /** Where it stands: `Someone orders, step 2`. */
  place: string;
  address: string | undefined;
  text: string;
  /** The files of that code, or the thing of a catalog it is about. */
  because: string[];
};

/** A flow whose words stayed while something it tells of changed. */
export type FlowToReread = { id: string; title: string; because: string[] };

/** One drawing of two versions, with what became of its boxes and arrows. */
export type MarkedDrawing<Drawing extends PageDrawing = PageDrawing> = {
  system: Drawing;
  nodes: Record<string, Change>;
  /** By the arrow's path. */
  arrows: Record<string, Change>;
};

/** What a branch did to the files and folders of the code, and to what imports what. */
export type StructureChanges = {
  drawing: MarkedDrawing;
  /** What the drawing leaves out, a sentence each. */
  notes: string[];
};

/**
 * One way through a workflow. Its steps play on the system's drawing, or on a `diagram` of its own.
 * A sequence has no steps: its messages are them.
 */
export type StoryPath = {
  steps?: FlowStep[] | undefined;
  diagram?: Diagram | undefined;
};

/** Something that happens otherwise with a branch than without it. */
export type StoryFlow = {
  /** For its address, `#changes/<id>`: a-z, 0-9 and hyphens. */
  id: string;
  /** What someone or something does: "A user resets a password". */
  title: string;
  /** What is different, and what that means to who does it. */
  text?: string | undefined;
  /** How it went, held to the code as it was. None for what is new. */
  before?: StoryPath | undefined;
  /** How it goes now. None for what is gone. */
  after?: StoryPath | undefined;
};

/** What an agent tells of a branch, for whoever reviews it. */
export type Story = {
  /** What the branch does, in a sentence or two. */
  summary: string;
  flows: StoryFlow[];
};

export type PageStoryPath = {
  /** What happens on the system's drawing. */
  steps: PageStep[];
  diagram: PageDiagram | undefined;
};

export type PageStoryFlow = Pick<StoryFlow, "id" | "title" | "text"> & {
  change: Change;
  before: PageStoryPath | undefined;
  after: PageStoryPath | undefined;
};

/** A story with the code it shows. */
export type PageStory = {
  summary: string | undefined;
  flows: PageStoryFlow[];
  /** Why a workflow, or the whole story, is left out. */
  problems: string[];
  /** The system as it was drawn, for the steps that play on it. */
  earlier: PageDrawing | undefined;
};

/** What differs from an earlier version of the map. */
export type MapChanges = {
  /** What it is compared with, as it was named, and that commit. */
  base: { name: string; revision: string };
  /** The earlier version had no map. */
  isFirst: boolean;
  sections: ChangedSection[];
  /** Sentences to read again, and flows that tell of something that changed. */
  claims: ClaimToReread[];
  reread: FlowToReread[];
  /** The drawing of both versions together, with what changed in it. */
  drawing: MarkedDrawing<PageSystem> | undefined;
  /** None when no file came, went or moved, and no import changed. */
  structure: StructureChanges | undefined;
  /** None unless one was given. */
  story: PageStory | undefined;
};

/** What a page served by `yagram dev` can do and a built one cannot. */
export type Live = {
  /** Goes with every request, so no other site can make one. */
  token: string;
  /** What answers questions, such as `claude`, when there is one. */
  agent: string | undefined;
};

export type PageMap = {
  title: string;
  intro: string | undefined;
  system: PageSystem | undefined;
  /** The codebase's parts, or none when the map does not show it. */
  codebase: PagePart[];
  live: Live | undefined;
  /** What changed, on a page made to compare. */
  changes: MapChanges | undefined;
  /** The address to open on when none is given. */
  opensOn: string | undefined;
};
