import { useComponents } from "#page/components.hooks.ts";
import { lineKeys } from "#page/model/keys.ts";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { useStepBar } from "./StepBar.hooks.ts";
import type { StepBarProps } from "./StepBar.types.ts";
import styles from "./StepBar.module.css";

/** The step a drawing is on and the way to the next, which stay in sight while it is. */
export function StepBar({
  id = "",
  title,
  texts,
  isBrief = false,
  stepIndex,
  onStep,
}: StepBarProps) {
  const { Button } = useComponents();
  const isLast = stepIndex === texts.length - 1;

  const { handleBack, handleNext } = useStepBar({ texts, stepIndex, onStep });

  return (
    <div className={styles.bar}>
      <p className={styles.head}>
        {title !== undefined && (
          <span className={styles.title}>
            <FormattedText>{title}</FormattedText>
          </span>
        )}
        <span id={`${id}step-count`} className={styles.count}>
          {`Step ${stepIndex + 1} of ${texts.length}`}
        </span>
      </p>
      {!isBrief && (
        <div className={styles.texts}>
          <p aria-live="polite">
            <FormattedText>{texts[stepIndex] ?? ""}</FormattedText>
          </p>
          {/* Unseen, and as high as the longest, so the drawing stands still from step to step. */}
          {lineKeys(texts).map(({ key, item: text }) => (
            <p key={key} className={styles.room} aria-hidden="true">
              <FormattedText>{text}</FormattedText>
            </p>
          ))}
        </div>
      )}
      <div className={styles.buttons}>
        <Button
          id={`${id}back`}
          appearance="secondary"
          aria-disabled={stepIndex === 0}
          onClick={handleBack}
        >
          Back
        </Button>
        <Button id={`${id}next`} onClick={handleNext}>
          {isLast ? "Restart" : "Next"}
        </Button>
      </div>
    </div>
  );
}
