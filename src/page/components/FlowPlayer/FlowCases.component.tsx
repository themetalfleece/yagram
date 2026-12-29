import { useComponents } from "#page/components.hooks.ts";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { inOrder, placeOf } from "./FlowPlayer.data.ts";
import type { FlowCasesProps } from "./FlowPlayer.types.ts";
import styles from "./FlowPlayer.module.css";

/** The ways a flow can go differently, in the order its steps come to them. */
export function FlowCases({ cases, picked, onPick }: FlowCasesProps) {
  const { Button } = useComponents();
  if (cases.length === 0) {
    return null;
  }

  return (
    <>
      <h4 className={styles.casesTitle}>What can go differently</h4>
      <ul className={styles.list} id="cases">
        {inOrder(cases).map((flowCase) => (
          <li key={flowCase.id}>
            <Button
              appearance="secondary"
              value={flowCase.id}
              aria-pressed={flowCase === picked}
              onClick={onPick}
              className={styles.case}
            >
              <span className={styles.sides}>
                <span>
                  <FormattedText>{flowCase.when}</FormattedText>
                </span>
                <small className={styles.place}>{placeOf(flowCase)}</small>
              </span>
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}
