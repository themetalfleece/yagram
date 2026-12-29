import type { Live } from "#config/page-map.types.ts";

export interface PromptBarProps {
  live: Live;
  /** The address the reader is on, with its step. */
  address: string;
}

export interface ResizeIconProps {
  /** The field has several lines, and goes back to one. */
  isLarge: boolean;
}

export interface ReadyNoticeProps {
  /** Of the answer. */
  address: string;
  question: string;
  onOpen: () => void;
  onDismiss: () => void;
}
