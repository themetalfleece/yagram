import type { ReactNode } from "react";
import type { PageMap, PagePart, PageSystem } from "#config/page-map.types.ts";
import type { MapComponents } from "#page/components.types.ts";
import type { AskedMap } from "#page/model/asked-map.ts";
import type { Found } from "#page/model/flow-finder.ts";
import type { Place } from "#page/model/map-search.ts";
import type { Item, MapState } from "#page/model/map-state.ts";

export interface MapPageProps {
  map: PageMap;
  /** Used in place of the package's own. */
  components?: Partial<MapComponents> | undefined;
}

export interface MapHeaderProps {
  map: PageMap;
  /** Its opening words are about the drawings, so they stand over no other view. */
  hasIntro: boolean;
  /** Where the reader is, for a question about it. */
  address: string;
  /** The way between the parts of the view. */
  tabs: ReactNode;
  /** The way between the views, on a page with both. */
  children?: ReactNode;
}

export interface MapViewsProps {
  map: AskedMap;
}

export interface SystemViewProps {
  system: PageSystem;
  /** Where a search can lead besides the flows. */
  places: Place[];
  shown: Found;
  state: MapState;
  onOpen: (found: Found) => void;
  onStep: (stepIndex: number) => void;
  onTourStep: (tourIndex: number) => void;
  onQueryChange: (query: string) => void;
}

export interface PartsProps {
  parts: PagePart[];
  /** What the steps of an answer are drawn on. */
  system: PageSystem | undefined;
  /** The address of the one that shows. */
  shown: string | undefined;
  /** What the address names in it. */
  item: Item | undefined;
  /** Stands beside the title of the one that shows. */
  aside?: ReactNode;
  /** Stands under it. */
  results?: ReactNode;
}

export interface PartTab {
  address: string;
  title: string;
}

export interface PartTabsProps {
  tabs: PartTab[];
  /** The address of the pressed one. */
  shown: string | undefined;
}

export interface PartProps {
  part: PagePart;
  /** The rest of them are in the page too, and hidden. */
  isShown: boolean;
  /** What of it to lead the reader to. */
  item: Item | undefined;
}
