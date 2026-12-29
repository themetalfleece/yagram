import type { ChangedItem, MapChanges } from "#config/page-map.types.ts";

export interface ChangesViewProps {
  changes: MapChanges;
}

export interface ChangedDrawingProps {
  drawing: NonNullable<MapChanges["drawing"]>;
}

export interface ChangeCardProps {
  item: ChangedItem;
}
