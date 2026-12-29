import { lineKeys } from "#page/model/keys.ts";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import type { NodeLinksProps } from "./SystemDrawing.types.ts";
import styles from "./NodeDetails.module.css";

/** What moves out of a box, or into it. Nothing for none. */
export function NodeLinks({ title, links }: NodeLinksProps) {
  if (links.length === 0) {
    return null;
  }

  return (
    <div>
      <h4 className={styles.linksTitle}>{title}</h4>
      <ul className={styles.links}>
        {lineKeys(links).map(({ key, item: link }) => (
          <li key={key}>
            <FormattedText>{link}</FormattedText>
          </li>
        ))}
      </ul>
    </div>
  );
}
