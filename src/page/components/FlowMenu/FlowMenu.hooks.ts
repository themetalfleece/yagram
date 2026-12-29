import {
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { coveredTop } from "#page/scroll.ts";
import { plainText } from "../FormattedText/FormattedText.data.ts";
import { movedTo, optionIdOf, typedTo } from "./FlowMenu.data.ts";
import type { FlowMenuProps } from "./FlowMenu.types.ts";

/** How long after a letter the next one still belongs to the same word, in milliseconds. */
const TYPING_MS = 700;

/** The least room under the field, in pixels, for the list to open there and not above it. */
const LEAST_ROOM = 240;

function flowAt(target: EventTarget): string | undefined {
  const row =
    target instanceof Element && target.closest<HTMLElement>("[data-flow]");
  return row ? row.dataset.flow : undefined;
}

/** What the menu does with the pointer and the keys, which are those of the browser's own. */
export function useFlowMenu({
  groups,
  value,
  onPick,
}: Pick<FlowMenuProps, "groups" | "value" | "onPick">) {
  const [isOpen, setIsOpen] = useState(false);
  const [active, setActive] = useState(value);
  const fieldRef = useRef<HTMLDivElement>(null);
  const typedRef = useRef({ text: "", at: 0 });
  const rows = groups.flatMap(({ flows }) =>
    flows.map(({ id, title }) => ({ id, words: plainText(title) }))
  );

  // The room it has is the window's, up to a gap that the stylesheet leaves.
  useLayoutEffect(() => {
    const field = fieldRef.current;
    if (!isOpen || field === null) {
      return;
    }

    function measure() {
      const button = field?.querySelector("button")?.getBoundingClientRect();
      if (field === null || button === undefined) {
        return;
      }
      const below = innerHeight - button.bottom;
      const above = button.top - coveredTop();
      const isAbove = below < LEAST_ROOM && above > below;
      field.dataset.opens = isAbove ? "above" : "below";
      field.style.setProperty(
        "--flow-menu-room",
        `${isAbove ? above : below}px`
      );
    }

    measure();
    addEventListener("resize", measure);
    addEventListener("scroll", measure);
    return () => {
      removeEventListener("resize", measure);
      removeEventListener("scroll", measure);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      document
        .getElementById(optionIdOf(active))
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [isOpen, active]);

  function open() {
    setActive(value);
    setIsOpen(true);
  }

  function pick(id: string) {
    setIsOpen(false);
    if (id !== value) {
      onPick(id);
    }
  }

  function handleToggle() {
    if (isOpen) {
      setIsOpen(false);
    } else {
      open();
    }
  }

  /** Goes to the row that starts with what is typed, and says whether the key was a letter. */
  function type(event: KeyboardEvent): boolean {
    const { key, timeStamp } = event;
    const { text, at } = typedRef.current;
    const isGoingOn = timeStamp - at < TYPING_MS;
    const isLetter =
      key.length === 1 &&
      !(event.ctrlKey || event.metaKey || event.altKey) &&
      // Alone, a space picks. Within a word, it is a part of it.
      (key !== " " || (isGoingOn && text !== ""));
    if (!isLetter) {
      return false;
    }
    const typed = isGoingOn ? text + key : key;
    typedRef.current = { text: typed, at: timeStamp };
    const found = typedTo({ typed, rows, active: isOpen ? active : value });
    setIsOpen(true);
    setActive(found ?? (isOpen ? active : value));
    return true;
  }

  function handleKeyDown(event: KeyboardEvent) {
    const { key } = event;
    if (type(event)) {
      event.preventDefault();
      return;
    }
    // What is typed after another key is a new word.
    typedRef.current = { text: "", at: 0 };
    if (!isOpen) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(key)) {
        event.preventDefault();
        open();
      }
      return;
    }
    if (key === "Escape") {
      event.preventDefault();
      setIsOpen(false);
      return;
    }
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      pick(active);
      return;
    }
    const moved = movedTo({ key, ids: rows.map(({ id }) => id), active });
    if (moved !== undefined) {
      event.preventDefault();
      setActive(moved);
    }
  }

  function handleBlur() {
    setIsOpen(false);
  }

  /** The button keeps the focus while a row is pressed, or the list would be gone before it is. */
  function handlePress(event: MouseEvent) {
    event.preventDefault();
    const id = flowAt(event.target);
    if (event.type === "click" && id !== undefined) {
      pick(id);
    }
  }

  function handlePointer(event: MouseEvent) {
    const id = flowAt(event.target);
    if (id !== undefined && id !== active) {
      setActive(id);
    }
  }

  return {
    fieldRef,
    isOpen,
    active,
    handleToggle,
    handleKeyDown,
    handleBlur,
    handlePress,
    handlePointer,
  };
}
