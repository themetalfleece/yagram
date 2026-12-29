import type { ReactNode } from "react";

export interface LegendProps {
  /** What a filled box is. */
  busy: string;
  /** What an outlined box is. */
  used: string;
  /** Whether the drawing has any now. */
  isShown: boolean;
  /** A button at its end. */
  children?: ReactNode;
}
