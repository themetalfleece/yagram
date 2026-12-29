import { useEffect, useRef, useState } from "react";

/** Whether the lines show, which they do once asked for. `linesRef` goes on them. */
export function useCode() {
  const [isOpen, setIsOpen] = useState(false);
  const linesRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    // They may open under the edge of the list they are in, where nobody would see them.
    if (isOpen) {
      linesRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [isOpen]);

  function handleToggle() {
    setIsOpen(!isOpen);
  }

  return { isOpen, linesRef, handleToggle };
}
