import { useEffect, useState } from "react";

/** Whether a tooltip shows: while the pointer or the focus is on its control, until Escape. */
export function useTooltip() {
  const [isShown, setIsShown] = useState(false);

  function handleShow() {
    setIsShown(true);
  }

  function handleHide() {
    setIsShown(false);
  }

  useEffect(() => {
    if (!isShown) {
      return;
    }
    function handleKeyDown({ key }: KeyboardEvent) {
      if (key === "Escape") {
        setIsShown(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isShown]);

  return { isShown, handleShow, handleHide };
}
