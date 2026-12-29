import type { MouseEventHandler } from "react";
import type { LinksPart } from "#config/page-map.types.ts";

/** What an entry is to the picked one: itself, used by it, or a user of it. */
export type EntryRelation = "picked" | "uses" | "used-by" | "none";

export interface EntryPickerProps {
  part: LinksPart;
}

export interface EntryButtonProps {
  name: string;
  relation: EntryRelation;
  /** Gets the name as the button's `value`. */
  onPick: MouseEventHandler<HTMLButtonElement>;
}
