import { Fragment } from "react";
import { useComponents } from "#page/components.hooks.ts";
import { withKeys } from "#page/model/keys.ts";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import type { FlowStepsProps } from "./FlowPlayer.types.ts";
import styles from "./FlowPlayer.module.css";

/** Every step of the path, with a line where a case leaves the usual one. */
export function FlowSteps({
  ref,
  path,
  flowCase,
  stepIndex,
  onStep,
}: FlowStepsProps) {
  const { Button } = useComponents();
  return (
    <ol className={styles.list} id="steps" ref={ref}>
      {withKeys(path, ({ text }) => text).map(({ key, item }, index) => (
        <Fragment key={key}>
          {/* An answer says its question over the steps already. */}
          {flowCase?.after === index && flowCase.isAnswer !== true && (
            <li className={styles.turn}>
              <FormattedText>{`${flowCase.when}:`}</FormattedText>
            </li>
          )}
          <li>
            <Button
              appearance="secondary"
              value={String(index)}
              aria-pressed={index === stepIndex}
              onClick={onStep}
              className={styles.step}
            >
              <span className={styles.words}>
                <span className={styles.number}>{`${index + 1}. `}</span>
                <span>
                  <FormattedText>{item.text}</FormattedText>
                </span>
              </span>
            </Button>
          </li>
        </Fragment>
      ))}
    </ol>
  );
}
