import { useComponents } from "#page/components.hooks.ts";
import { lineKeys } from "#page/model/keys.ts";
import { CodeExcerpt } from "../CodeExcerpt/CodeExcerpt.component.tsx";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import type { TourStepProps } from "./TourView.types.ts";
import styles from "./TourView.module.css";

/** What a step of the tour adds, and why. */
export function TourStep({ step, links, next }: TourStepProps) {
  const { Button } = useComponents();
  const { title, texts, code } = step;

  return (
    <>
      <div className={styles.text} aria-live="polite">
        <h3 className={styles.title} id="tour-title">
          {title}
        </h3>
        {lineKeys(texts).map(({ key, item: text }) => (
          <p key={key}>
            <FormattedText>{text}</FormattedText>
          </p>
        ))}
        {links.length > 0 && (
          <ul className={styles.links}>
            {lineKeys(links).map(({ key, item: link }) => (
              <li key={key}>
                <FormattedText>{link}</FormattedText>
              </li>
            ))}
          </ul>
        )}
      </div>
      {code !== undefined && <CodeExcerpt key={title} excerpt={code} />}
      {next !== undefined && (
        <div id="tour-flow">
          <Button
            appearance="secondary"
            size="sm"
            href={next.address}
            className={styles.onward}
          >
            {next.words}
          </Button>
        </div>
      )}
    </>
  );
}
