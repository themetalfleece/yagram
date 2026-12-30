import { useComponents } from "#page/components.hooks.ts";
import type { EntryButtonProps } from "./EntryPicker.types.ts";
import styles from "./EntryPicker.module.css";

/** One entry, coloured by what it is to the picked one. */
export function EntryButton({
  name,
  relation,
  isSought,
  onPick,
}: EntryButtonProps) {
  const { Button } = useComponents();
  return (
    <span
      className={styles.entry}
      data-id={name}
      data-relation={relation}
      data-sought={isSought ? "" : undefined}
    >
      <Button
        appearance="secondary"
        size="sm"
        value={name}
        aria-pressed={relation === "picked"}
        onClick={onPick}
        className={styles.button}
      >
        {name}
      </Button>
    </span>
  );
}
