import { type MouseEvent, useState } from "react";

/** The picked entry's name, `first` until a button whose value is another's is pressed. */
export function usePickedEntry(first: string) {
  const [picked, setPicked] = useState(first);

  function handlePick(event: MouseEvent<HTMLButtonElement>) {
    setPicked(event.currentTarget.value);
  }

  return { picked, handlePick };
}
