import type { Row } from "#config/page-map.types.ts";
import type { Item } from "#page/model/map-state.ts";

export interface FactTableProps {
  /** The first is the names'. */
  columns: string[];
  rows: Row[];
  /** The row that the address names. */
  item: Item | undefined;
}
