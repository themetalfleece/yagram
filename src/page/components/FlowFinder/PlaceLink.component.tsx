import { useComponents } from "#page/components.hooks.ts";
import { plainText } from "../FormattedText/FormattedText.data.ts";
import type { PlaceLinkProps } from "./FlowFinder.types.ts";
import styles from "./FlowFinder.module.css";

/** A link to something the search found, with what it is in. */
export function PlaceLink({ place }: PlaceLinkProps) {
  const { Button } = useComponents();
  const { title, within, address } = place;
  return (
    <Button
      href={address}
      appearance="secondary"
      size="sm"
      className={styles.result}
    >
      <span>
        {plainText(title)}{" "}
        <span className={styles.within}>{plainText(within)}</span>
      </span>
    </Button>
  );
}
