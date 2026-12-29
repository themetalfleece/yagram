import type { MapConfig } from "./map.types.ts";

export type {
  MapButtonProps,
  MapComponents,
  MapSurfaceProps,
  MapTextAreaProps,
  MapTextInputProps,
} from "../page/components.types.ts";
export type {
  FoundWorkspace,
  Repository,
  Source,
  SourceItem,
  WorkspaceSource,
} from "../sources/source.types.ts";
export type {
  Box,
  Caption,
  CatalogField,
  CatalogGroup,
  CatalogSection,
  CodeList,
  CodeReference,
  Connection,
  ConnectionLabel,
  Description,
  Descriptions,
  Diagram,
  DiagramArrow,
  DiagramNode,
  DiagramSection,
  FactsSection,
  Flow,
  FlowCase,
  FlowGroup,
  FlowStep,
  GraphDiagram,
  GraphDirection,
  MapConfig,
  NodeKind,
  NodeShape,
  PlacesSection,
  Proof,
  Section,
  SequenceDiagram,
  SequenceMessage,
  Size,
  SystemMap,
  SystemNode,
  Tells,
  Told,
  TourStep,
  Untold,
  WorkspaceLayout,
  WorkspacesSection,
  Zone,
} from "./map.types.ts";
export type { PageMap } from "./page-map.types.ts";

/** Types a map's configuration. A config file exports what this returns as its default. */
export function defineMap(config: MapConfig): MapConfig {
  return config;
}
