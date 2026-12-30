/**
 * What a repository writes about itself. In any `text`, `details` or `description`, a stretch
 * between backticks is shown as code; everything else is plain text.
 */
import type { PluginOption } from "vite";
import type { Source, WorkspaceSource } from "../sources/source.types.ts";

/** Where a box sits in its drawing, in the drawing's own units. */
export type Box = { x: number; y: number; width: number; height: number };

/**
 * Lines of a file, found by what they say, so they are still found when they move and the check
 * notices when they are gone.
 */
export type CodeReference = {
  /** The file, from the repository's root. */
  file: string;
  /** Text of the first line shown, enough of it to be found once in the file. */
  from: string;
  /** How many lines to show: 1 unless given, 40 at most. */
  lines?: number | undefined;
};

/**
 * Code that bears out what the map says there. The page does not show it. When it changes and the
 * words do not, `yagram due` and `yagram diff` name the sentence to read again.
 */
export type Proof = {
  /** The file, from the repository's root. */
  file: string;
  /**
   * Text of the line a definition starts on, enough of it to be found once in the file. All of the
   * definition counts. Without it, the whole file does.
   */
  from?: string | undefined;
};

/** What every drawing needs to know of a box. */
export type DrawnBox = { title: string; summary: string[]; box: Box };

/** A tinted ground behind boxes that belong together. */
export type Zone = {
  title: string;
  box: Box;
  /** A zone inside another. */
  isInner?: boolean | undefined;
};

/** Words on a drawing's own ground. */
export type Caption = { text: string; x: number; y: number };

/** What a box of the system is, shown as an icon on it with a key under the drawing. */
export const NODE_KINDS = [
  /** Someone who does something, such as an operator. */
  "person",
  /** What a user has in front of them on the web. */
  "browser",
  /** A program that answers requests, such as a website or an API, or an app on a phone. */
  "app",
  /** A program that works on its own, without anyone waiting. */
  "worker",
  "database",
  /** Where work or messages wait their turn. */
  "queue",
  /** Where files are kept. */
  "files",
  /** Something that another company or team runs. */
  "service",
] as const;

export type NodeKind = (typeof NODE_KINDS)[number];

/**
 * A part of the running system. `{count:tables}` in its `summary`, `details` and `technical`
 * becomes how many entries the catalog with the id `tables` has.
 */
export type SystemNode = {
  title: string;
  summary: string[];
  details: string[];
  /**
   * For an engineer, under the details: the technology, where its code is, how it is reached. A line
   * each.
   */
  technical?: string[] | undefined;
  /** What it is. Give every box one, or none. */
  kind?: NodeKind | undefined;
  /**
   * Its place. Without any, the package arranges the boxes and draws the arrows. Give every box a
   * place, or none.
   */
  box?: Box | undefined;
  /** The zone around it and the others that name the same one, in a drawing without places. */
  group?: string | undefined;
  /** Where the code shows it. */
  code?: CodeReference | undefined;
  /** What else in the code bears it out. */
  proof?: Proof[] | undefined;
};

export type ConnectionLabel = {
  text: string;
  x: number;
  y: number;
  /** Where `x` is on the text: its middle unless this says its start. */
  align?: "start" | undefined;
  /** Drawn over a tinted zone rather than the page. */
  isOnTint?: boolean | undefined;
};

/** One arrow of the running system. Two arrows share a signal when it passes through a third box. */
export type Connection = {
  /**
   * What travels along it. A flow's step names the signals that move in it, and lights every arrow
   * that has one.
   */
  signal: string;
  /** The ids of the boxes at its ends. */
  from: string;
  to: string;
  /** The arrow's SVG path. Only in a drawing whose boxes have places. */
  path?: string | undefined;
  /** What is written beside it: the words alone when the package draws the arrow. */
  label?: ConnectionLabel | string | undefined;
  /** Dashed: not part of a request. */
  isLater?: boolean | undefined;
  /** Where the code shows it. */
  code?: CodeReference | undefined;
  /** What else in the code bears it out. */
  proof?: Proof[] | undefined;
};

/** One step of a flow. It names at least one signal or box, or nothing would light up. */
export type FlowStep<Code = CodeReference> = {
  text: string;
  /** What moves, in the order it does. As a sequence, the first arrow has the step's `text`. */
  signals?: string[] | undefined;
  /** The boxes that work in this step without anything moving along an arrow. */
  boxes?: string[] | undefined;
  /** Where the code does it. The check fails once that line is gone. */
  code?: Code | undefined;
  /** What else in the code bears it out. */
  proof?: Proof[] | undefined;
};

/**
 * What a flow tells of, by the id of the catalog or the told list it is in, such as
 * `{ routes: ["/about"] }`. The check trusts it.
 */
export type Tells = Record<string, string[]>;

/** A way a flow leaves its usual path. */
export type FlowCase<Code = CodeReference> = {
  /** Its part of the address. No other case of the flow has it. */
  id: string;
  /** What makes it happen, as a sentence without its full stop. */
  when: string;
  /** How many steps of the usual path come before it. */
  after: number;
  /** What happens instead. The last step says how it ends. */
  steps: FlowStep<Code>[];
  tells?: Tells | undefined;
};

/** Something the system does from start to end, for whoever or whatever starts it. */
export type Flow<Code = CodeReference> = {
  /** Its part of the address. No other flow has it. */
  id: string;
  title: string;
  /** Who or what starts it. */
  startedBy: string;
  steps: FlowStep<Code>[];
  cases: FlowCase<Code>[];
  tells?: Tells | undefined;
};

export type FlowGroup<Code = CodeReference> = {
  title: string;
  flows: Flow<Code>[];
};

/** Something no flow tells, and why. */
export type Untold = {
  name: string;
  reason: string;
  /** The `id` of its catalog or `told` list, for a name that more than one of them has. */
  list?: string | undefined;
};

/** Things that are not on the page and that a flow must still tell, such as a spec's behaviours. */
export type Told = {
  /** What a flow's `tells` calls them. */
  id: string;
  /** One of them, in a sentence of the check: `behaviour`. */
  noun: string;
  source: Source;
  /**
   * Lists the ones a flow tells under its steps. Each is written as a document's name and a
   * number, such as `checkout 3`.
   */
  cite?:
    | {
        /** What the list starts with, such as `In the specs`. */
        before: string;
        /** Where a document is, with `{name}` for its name. Without it, names are no links. */
        address?: string | undefined;
      }
    | undefined;
};

type SectionText = {
  title: string;
  /** A sentence under the title. */
  text?: string | undefined;
};

/**
 * What one thing is for: a sentence, or an object that also holds the values of its catalog's
 * `fields`, by name.
 */
export type Description = string | ({ text: string } & Record<string, string>);

/** What the things of a catalog are for, by the names their source gives them. */
export type Descriptions = Record<string, Description>;

/** Some of a catalog's things, under a title of their own. */
export type CatalogGroup = { title: string; descriptions: Descriptions };

/** Something more to say of each entry of a table, shown in a column of its own. */
export type CatalogField = {
  /** What a description calls it, such as `when`. */
  name: string;
  /** What it says, in a sentence of the check: `when it runs`. */
  says: string;
};

/** Things of one kind that the code names, each described in the map's own files. */
export type CatalogSection = SectionText & {
  kind: "catalog";
  /** Unique in the map. A flow's `tells` uses it. */
  id: string;
  /** One of them, in a sentence of the check: `table`. */
  noun: string;
  source: Source;
  /** Whether each one needs a flow that tells it, or a reason in `untold`. */
  isTold?: boolean | undefined;
  /**
   * What each one is for. The check fails on one without a description, and on a description of
   * one that is gone. Entries keep the order of their source.
   */
  descriptions?: Descriptions | undefined;
  /** In place of `descriptions`, the same in groups. The page keeps the order written here. */
  groups?: CatalogGroup[] | undefined;
  fields?: CatalogField[] | undefined;
  show:
    | {
        /** Buttons in groups that light up what the pressed one uses and what uses it. */
        as: "links";
        /** The entry picked when the page opens: the first one unless named. */
        first?: string | undefined;
        hint: string;
        /** What comes before the names an entry uses, and before those that use it. */
        words: { uses: string; usedBy: string };
      }
    | {
        as: "table";
        /** One heading each for the name, the group if there are any, each field, and the text. */
        columns: string[];
      }
    | {
        /** Boxes, with an arrow to each other one an entry uses, and a zone around each group. */
        as: "diagram";
        direction?: GraphDirection | undefined;
      };
};

export type GraphDirection = "down" | "right";

/**
 * What a part of a diagram is, which its outline says: something that stands on its own (`box`), a
 * state (`round`), a question with an arrow for each answer (`decision`), kept data (`store`), or
 * where it all begins and ends (`start`, `end`).
 */
export type NodeShape =
  "box" | "round" | "decision" | "store" | "start" | "end";

/** A part of a diagram. The package finds its place. */
export type DiagramNode = {
  title: string;
  /** Short lines on it. */
  summary?: string[] | undefined;
  /** What it is made of, a line each, such as the columns of a table. */
  rows?: string[] | undefined;
  /** Sentences shown when it is pressed. */
  details?: string[] | undefined;
  /** `box` unless given. */
  shape?: NodeShape | undefined;
  /** The title of the zone it stands in with others, such as who does it. */
  group?: string | undefined;
  /** What of the map's lists it is, such as `{ jobs: ["letters"] }`. The check fails when that is gone. */
  names?: Tells | undefined;
  code?: CodeReference | undefined;
};

export type DiagramArrow = {
  /** The ids of the parts at its ends. */
  from: string;
  to: string;
  /** What is written on it: what moves, or what makes it happen. */
  text?: string | undefined;
  /**
   * What a step's `signals` call it: its `text` unless given. Needed where another arrow has the same
   * text and a step names one of them.
   */
  signal?: string | undefined;
  /** Dashed: it happens later, or only sometimes. */
  isLater?: boolean | undefined;
  code?: CodeReference | undefined;
};

/**
 * A list the code has, which a diagram must have a part for each of: the literals of an array, an
 * enum or a union in a file, or the names of one of the map's catalogs.
 */
export type CodeList = { file: string; list: string } | { catalog: string };

/** Parts and the arrows between them: a process, a life cycle, a data model, a tree. */
export type GraphDiagram = {
  kind: "graph";
  /** Says in words what the drawing shows. */
  label: string;
  /** Where the arrows lead: `down` unless given. */
  direction?: GraphDirection | undefined;
  /** By id. */
  nodes: Record<string, DiagramNode>;
  arrows: DiagramArrow[];
  /**
   * What the parts are, by their ids. The check fails on one the code has and the diagram does not,
   * and on one the code has no more. A `start`, an `end` and a `decision` are never of the list.
   */
  matches?: CodeList | undefined;
};

export type SequenceMessage = {
  /** The ids of who sends it and who gets it. The same one twice is work of its own. */
  from: string;
  to: string;
  text: string;
  /** Dashed: the answer to an earlier one. */
  isReply?: boolean | undefined;
  code?: CodeReference | undefined;
};

/** Who tells whom what, from top to bottom. Its messages are its steps. */
export type SequenceDiagram = {
  kind: "sequence";
  label: string;
  /** By id, from left to right. */
  actors: Record<string, { title: string; summary?: string[] | undefined }>;
  messages: SequenceMessage[];
};

export type Diagram = GraphDiagram | SequenceDiagram;

/** A diagram of one thing, held to the code. */
export type DiagramSection = SectionText & {
  kind: "diagram";
  /** Its part of the address. No other diagram or catalog has it. */
  id: string;
  diagram: Diagram;
  /** Plays on a `graph`, lighting up the parts and arrows each step names. */
  steps?: FlowStep[] | undefined;
};

/** Short facts, such as limits, each under its value. */
export type FactsSection = SectionText & {
  kind: "facts";
  facts: { value: string; description: string; proof?: Proof[] | undefined }[];
};

/** Paths of the repository and what they hold. The check fails on one that is gone. */
export type PlacesSection = SectionText & {
  kind: "places";
  columns?: [string, string] | undefined;
  places: { path: string; description: string }[];
};

/** What the drawing adds to a workspace the code describes. */
export type WorkspaceLayout = {
  /** Its folder from the repository's root, which also identifies it. */
  path: string;
  /** Its folder's name, unless this says more. */
  title?: string | undefined;
  summary: string[];
  box: Box;
  /** The main outside packages it is built on, not all of them. */
  libraries?: string[] | undefined;
};

/** The drawing of the repository's workspaces and what each imports. */
export type WorkspacesSection = SectionText & {
  kind: "workspaces";
  source: WorkspaceSource;
  /** Says in words what the drawing shows. */
  label?: string | undefined;
  /** The workspace picked when the page opens: the first one unless named. */
  first?: string | undefined;
  /** A place for every workspace. Without it they are arranged in rows by what they import. */
  layout?: WorkspaceLayout[] | undefined;
  /** The size of a drawing with a `layout`. */
  size?: Size | undefined;
  zones?: Zone[] | undefined;
  captions?: Caption[] | undefined;
};

export type Section =
  | CatalogSection
  | DiagramSection
  | FactsSection
  | PlacesSection
  | WorkspacesSection;

export type Size = { width: number; height: number };

/**
 * A step of the tour, which builds the drawing up from nothing for a reader new to it. An arrow
 * comes with the later of its two boxes, unless a step names its signal.
 */
export type TourStep = {
  title: string;
  /** What comes in, and why the system needs it. */
  text: string;
  /** The ids of the boxes that come in. */
  adds?: string[] | undefined;
  /** Arrows that come in here, though their boxes were there before. */
  signals?: string[] | undefined;
  code?: CodeReference | undefined;
  /** A flow or case that shows it at work, such as `order` or `order/sold-out`. */
  flow?: string | undefined;
};

/** The running system: one drawing, and every flow that plays on it. */
export type SystemMap = {
  /** Says in words what the drawing shows. */
  label: string;
  /** The drawing's, when its boxes have places. */
  size?: Size | undefined;
  /** Where the arrows lead when the package draws them: `right` unless given. */
  direction?: GraphDirection | undefined;
  nodes: Record<string, SystemNode>;
  connections: Connection[];
  zones?: Zone[] | undefined;
  flows: FlowGroup[];
  /**
   * Teaches the system a few parts at a time. Each box comes in once. Without one, the page adds a
   * box at a time, in the order the flows use them, each with its `details`.
   */
  tour?: TourStep[] | undefined;
  untold?: Untold[] | undefined;
  /**
   * The outside services that the code uses and the drawing leaves out, each with why. The check
   * names one it finds, such as Stripe, when nothing here does.
   */
  outside?: { name: string; reason: string }[] | undefined;
  /** Words to suggest in the search field. */
  searchHint?: string | undefined;
  /** The pages beside the flows and the tour, each with a tab at the top, in this order. */
  sections?: Section[] | undefined;
};

export type MapConfig = {
  title: string;
  /**
   * The day the map's sentences were last read against the code, as `2026-12-31`. `yagram due` lists
   * what changed since, and fails when that is more than a month ago.
   */
  reviewed?: string | undefined;
  /** Under the title, on the first view alone. A wide window with room for only the drawing leaves it out. */
  intro?: string | undefined;
  /** For search engines and link previews. */
  description?: string | undefined;
  /** The page's icon, as a path from the config's folder to an SVG, PNG or ICO file. */
  icon?: string | undefined;
  /** The language your words are in. The page's own, such as `Next`, stay English. */
  language?: string | undefined;
  /** A stylesheet that sets the `--map-` tokens, as a path from the config's folder. */
  theme?: string | undefined;
  /**
   * A module that exports `components`, with a `Button`, `TextInput`, `TextArea` or `Surface` to
   * use in place of the package's own, as a path from the config's folder.
   */
  components?: string | undefined;
  /**
   * Vite plugins that `theme` and `components` need to be built, such as Tailwind's. A served page
   * takes them as it starts.
   */
  plugins?: PluginOption[] | undefined;
  /**
   * The folder every path of the map starts from, as a path from the config's folder. The root of
   * the git repository unless given, for a map of one project inside a larger repository.
   */
  root?: string | undefined;
  /**
   * Where the page is built, from the config's folder. `dist` unless named, which is emptied first
   * when it holds an earlier page and nothing else, except beside a map at the repository's root. One
   * with a page of something else, such as the app the map stands in, is refused unless named. What
   * else is in a folder stays, but for files with the names of the page's own, such as `index.html`.
   */
  outDir?: string | undefined;
  /**
   * The folder agent skills are in, or several, from the git repository's root. With it, the check
   * fails when the `yagram` skill in any of them is not this version's.
   */
  skills?: string | string[] | undefined;
  told?: Told[] | undefined;
  system?: SystemMap | undefined;
  codebase?: { sections: Section[] } | undefined;
};
