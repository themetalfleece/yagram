import { useComponents } from "#page/components.hooks.ts";
import { lineKeys } from "#page/model/keys.ts";
import { CodeExcerpt } from "../CodeExcerpt/CodeExcerpt.component.tsx";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { NodeLinks } from "./NodeLinks.component.tsx";
import { linksOf } from "./SystemDrawing.data.ts";
import type { NodeDetailsProps } from "./SystemDrawing.types.ts";
import styles from "./NodeDetails.module.css";

/** What the picked box does, and what moves between it and the others. */
export function NodeDetails({
  system,
  id,
  elementId,
  changes,
  onClose,
  className,
}: NodeDetailsProps) {
  const { Button, Surface } = useComponents();
  const node = system.nodes[id];
  if (node === undefined) {
    return null;
  }

  const links = linksOf({ system, id, changes });
  return (
    <Surface className={className}>
      <div id={elementId} className={styles.details}>
        <div className={styles.head}>
          <h3 className={styles.title}>
            <FormattedText>{node.title}</FormattedText>
          </h3>
          <Button appearance="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
        {node.details.length > 0 && (
          <ul className={styles.facts}>
            {lineKeys(node.details).map(({ key, item: detail }) => (
              <li key={key}>
                <FormattedText>{detail}</FormattedText>
              </li>
            ))}
          </ul>
        )}
        {node.technical.length > 0 && (
          <div>
            <h4 className={styles.linksTitle}>Technical details</h4>
            <ul className={styles.facts}>
              {lineKeys(node.technical).map(({ key, item: line }) => (
                <li key={key}>
                  <FormattedText>{line}</FormattedText>
                </li>
              ))}
            </ul>
          </div>
        )}
        <NodeLinks title="Goes out" links={links.out} />
        <NodeLinks title="Comes in" links={links.in} />
        {node.code !== undefined && <CodeExcerpt excerpt={node.code} />}
      </div>
    </Surface>
  );
}
