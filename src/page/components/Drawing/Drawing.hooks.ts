import type { KeyboardEvent } from "react";

/** The pointer's and the keyboard's press of a drawn box, which is no real button. */
export function usePress({
  id,
  onPick,
}: {
  id: string;
  onPick: (id: string) => void;
}) {
  function handleClick() {
    onPick(id);
  }

  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onPick(id);
    }
  }

  return { handleClick, handleKeyDown };
}
