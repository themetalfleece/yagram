import type { MouseEventHandler } from "react";
import type { LinksPart } from "#config/page-map.types.ts";
import type { Item } from "#page/model/map-state.ts";

/** What an entry is to the picked one: itself, used by it, or a user of it. */
export type EntryRelation = "picked" | "uses" | "used-by" | "none";

export interface EntryPickerProps {
  part: LinksPart;
  /** The entry that the address names. */
  item: Item | undefined;
}

export interface EntryButtonProps {
  name: string;
  relation: EntryRelation;
  /** The address names it, so the page goes to it. */
  isSought: boolean;
  /** Gets the name as the button's `value`. */
  onPick: MouseEventHandler<HTMLButtonElement>;
}
