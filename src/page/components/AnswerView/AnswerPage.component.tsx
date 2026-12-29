import type { PageAnswerPanel } from "#config/page-map.types.ts";
import { useComponents } from "#page/components.hooks.ts";
import { withKeys } from "#page/model/keys.ts";
import { Band } from "../Band/Band.component.tsx";
import { plainText } from "../FormattedText/FormattedText.data.ts";
import { AnswerExtras } from "./AnswerExtras.component.tsx";
import { AnswerPanel } from "./AnswerPanel.component.tsx";
import { AnswerSummary } from "./AnswerSummary.component.tsx";
import { useArrival } from "./AnswerView.hooks.ts";
import type { AnswerPageProps } from "./AnswerView.types.ts";
import styles from "./AnswerView.module.css";

/** Whether a panel has no drawing, whose own tinted zones would not show on a tinted ground. */
function isPlain({ steps, diagram }: PageAnswerPanel): boolean {
  return steps.length === 0 && diagram === undefined;
}

/** The question and what it comes to, then a band for each point. */
export function AnswerPage({ answer, system }: AnswerPageProps) {
  const { Surface } = useComponents();
  const ref = useArrival({ answer });
  const { id, question, panels } = answer;

  return (
    <div ref={ref} tabIndex={-1} className={styles.page} data-answer={id}>
      <Band title={plainText(question)}>
        <Surface className={styles.card}>
          <AnswerSummary answer={answer}>
            <AnswerExtras answer={answer} />
          </AnswerSummary>
        </Surface>
      </Band>
      {withKeys(panels, ({ title }) => title).map(
        ({ key, item: panel }, index) => (
          <Band
            key={key}
            title={plainText(panel.title)}
            isTinted={index % 2 === 0 && isPlain(panel)}
          >
            <AnswerPanel
              id={`answer-${id}-panel-${index + 1}`}
              panel={panel}
              system={system}
            />
          </Band>
        )
      )}
    </div>
  );
}
