import { useComponents } from "#page/components.hooks.ts";
import { StepCode } from "../DiagramView/StepCode.component.tsx";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { FlowCases } from "./FlowCases.component.tsx";
import { FlowCitation } from "./FlowCitation.component.tsx";
import { useFlowPlayer } from "./FlowPlayer.hooks.ts";
import type { FlowPlayerProps } from "./FlowPlayer.types.ts";
import { FlowSteps } from "./FlowSteps.component.tsx";
import styles from "./FlowPlayer.module.css";

/** The steps of a flow, one at a time or by pressing one, and each way it can go differently. */
export function FlowPlayer({
  citations,
  shown,
  path,
  stepIndex,
  onStep,
  onOpen,
}: FlowPlayerProps) {
  const { Button, Surface } = useComponents();
  const { flow, flowCase } = shown;

  const { stepsRef, hasCases, handleStep, handleCase, handleSwitch } =
    useFlowPlayer({
      shown,
      stepIndex,
      onStep,
      onOpen,
    });

  return (
    <Surface className={styles.player}>
      <div className={styles.head}>
        <h3 className={styles.title} id="flow-title">
          <FormattedText>{flow.title}</FormattedText>
        </h3>
        <p className={styles.quiet}>
          Started by: <FormattedText>{flow.startedBy}</FormattedText>
        </p>
      </div>
      {flow.cases.length > 0 && (
        <div className={styles.switch}>
          <Button
            appearance="secondary"
            size="sm"
            value="steps"
            aria-pressed={!hasCases}
            onClick={handleSwitch}
          >
            Steps
          </Button>
          <Button
            id="show-cases"
            appearance="secondary"
            size="sm"
            value="cases"
            aria-pressed={hasCases}
            onClick={handleSwitch}
          >
            {`Cases (${flow.cases.length})`}
          </Button>
        </div>
      )}
      <div className={styles.column} data-closed={hasCases || undefined}>
        <FlowSteps
          ref={stepsRef}
          path={path}
          flowCase={flowCase}
          stepIndex={stepIndex}
          onStep={handleStep}
        />
        <StepCode codes={path.map(({ code }) => code)} stepIndex={stepIndex} />
      </div>
      <div className={styles.column} data-closed={!hasCases || undefined}>
        <FlowCases cases={flow.cases} picked={flowCase} onPick={handleCase} />
      </div>
      <div className={styles.column}>
        {/* The steps of an answer are the agent's, and no document has them. */}
        {flowCase?.isAnswer !== true &&
          citations.map((citation) => (
            <FlowCitation key={citation.id} citation={citation} shown={shown} />
          ))}
      </div>
    </Surface>
  );
}
