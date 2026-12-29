import type { Row } from "#config/page-map.types.ts";

export interface FactTableProps {
  /** The first is the names'. */
  columns: string[];
  rows: Row[];
}
