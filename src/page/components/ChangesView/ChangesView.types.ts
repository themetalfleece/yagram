import type {
  ChangedItem,
  MapChanges,
  MarkedDrawing,
  PageDrawing,
  PageStory,
  PageStoryFlow,
  PageStoryPath,
  PageSystem,
  StructureChanges,
} from "#config/page-map.types.ts";
import type { Item } from "#page/model/map-state.ts";

export interface ChangesViewProps {
  changes: MapChanges;
  /** The system as it is now, for the workflows that play on it. */
  system: PageSystem | undefined;
  /** The workflow that the address names. */
  item: Item | undefined;
}

export interface ChangedDrawingProps {
  drawing: MarkedDrawing;
}

export interface StructureViewProps {
  structure: StructureChanges;
}

export interface StoryViewProps {
  story: PageStory;
  system: PageSystem | undefined;
  item: Item | undefined;
}

export interface WorkflowProps {
  flow: PageStoryFlow;
  /** The system's drawing now, and as it was. */
  system: PageDrawing | undefined;
  earlier: PageDrawing | undefined;
  /** The address names it, so the page goes to it. */
  isSought: boolean;
}

export interface WorkflowPathProps {
  id: string;
  path: PageStoryPath;
  drawing: PageDrawing | undefined;
  /** The other way through it, to mark the steps that it lacks. */
  other: PageStoryPath | undefined;
  /** What a step is called that the other way lacks. */
  word: string;
}

export interface ChangeCardProps {
  item: ChangedItem;
}
