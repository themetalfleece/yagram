import type { MouseEvent } from "react";
import { usePickedItem } from "#page/picked-item.hooks.ts";

/** The picked entry's name, and what pressing a button whose value is another's does. */
export function usePickedEntry(given: Parameters<typeof usePickedItem>[0]) {
  const { picked, pick } = usePickedItem(given);

  function handlePick(event: MouseEvent<HTMLButtonElement>) {
    pick(event.currentTarget.value);
  }

  return { picked, handlePick };
}
