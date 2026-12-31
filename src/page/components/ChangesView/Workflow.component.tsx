import { workflowAddress } from "#config/addresses.ts";
import { useComponents } from "#page/components.hooks.ts";
import { CHANGE_WORDS } from "../Drawing/Drawing.constants.ts";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { useSide } from "./ChangesView.hooks.ts";
import type { WorkflowProps } from "./ChangesView.types.ts";
import { WorkflowPath } from "./WorkflowPath.component.tsx";
import styles from "./ChangesView.module.css";

/** A workflow that goes otherwise with the branch, step by step, as it was and as it is. */
export function Workflow({ flow, system, earlier, isSought }: WorkflowProps) {
  const { Button } = useComponents();
  const { id, title, text, change, before, after } = flow;
  const { isBefore, handleBefore, handleNow } = useSide({ after });
  const path = isBefore ? before : after;

  return (
    <article data-yagram-part className={styles.workflow} data-workflow={id}>
      <h3
        className={styles.workflowTitle}
        tabIndex={-1}
        data-sought={isSought || undefined}
      >
        <span className={styles.word} data-change={change}>
          {CHANGE_WORDS[change]}
        </span>{" "}
        <a href={workflowAddress(id)}>
          <FormattedText>{title}</FormattedText>
        </a>
      </h3>
      {text !== undefined && (
        <p>
          <FormattedText>{text}</FormattedText>
        </p>
      )}
      {before !== undefined && after !== undefined && (
        // biome-ignore lint/a11y/useSemanticElements: two buttons are no form, whose parts a fieldset groups.
        <div className={styles.sides} role="group" aria-label="Which version">
          <Button
            appearance="secondary"
            aria-pressed={isBefore}
            onClick={handleBefore}
          >
            Before
          </Button>
          <Button
            appearance="secondary"
            aria-pressed={!isBefore}
            onClick={handleNow}
          >
            Now
          </Button>
        </div>
      )}
      {path !== undefined && (
        <WorkflowPath
          key={isBefore ? "before" : "now"}
          id={`workflow-${id}-${isBefore ? "before" : "now"}`}
          path={path}
          drawing={isBefore ? earlier : system}
          other={isBefore ? after : before}
          word={isBefore ? CHANGE_WORDS.removed : CHANGE_WORDS.added}
        />
      )}
    </article>
  );
}
