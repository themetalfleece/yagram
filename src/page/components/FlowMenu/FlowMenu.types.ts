import type { PageFlowGroup } from "#config/page-map.types.ts";

export interface FlowMenuProps {
  groups: PageFlowGroup[];
  /** The id of the flow that shows. */
  value: string;
  onPick: (id: string) => void;
  className?: string | undefined;
}

export interface FlowOptionProps {
  id: string;
  value: string;
  children: string;
  /** Whether its flow shows. */
  isPicked: boolean;
  /** Whether the keys or the pointer are on it. */
  isActive: boolean;
}
