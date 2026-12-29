import type { ReactNode } from "react";
import type { PageAnswerPanel, PageSystem } from "#config/page-map.types.ts";
import type { PlacedAnswer } from "#page/model/asked-map.ts";

export interface AnswerProps {
  answer: PlacedAnswer;
}

export interface AnswerSummaryProps extends AnswerProps {
  /** Stands after the conclusion. */
  children: ReactNode;
}

export interface AnswerPageProps extends AnswerProps {
  /** What the steps are drawn on. */
  system: PageSystem | undefined;
}

export interface AnswerNotesProps {
  /** Of the flow or the tour they are added to. */
  address: string;
}

export interface AnswerPanelProps {
  /** Starts the ids in it. */
  id: string;
  panel: PageAnswerPanel;
  system: PageSystem | undefined;
}

export interface AnswerPointsProps {
  id: string;
  title: string;
  /** Nothing is drawn for none. */
  points: string[];
}

export interface AnswerTableProps {
  /** What the panel it is in says. */
  title: string;
  table: NonNullable<PageAnswerPanel["table"]>;
}
