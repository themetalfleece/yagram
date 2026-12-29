import { withKeys } from "#page/model/keys.ts";
import { CodeExcerpt } from "../CodeExcerpt/CodeExcerpt.component.tsx";
import type { StepCodeProps } from "./DiagramView.types.ts";
import styles from "./DiagramView.module.css";

/** Where the code of the step shown is. Paper cannot be pressed, so it names every step's. */
export function StepCode({ codes, stepIndex }: StepCodeProps) {
  const shown = codes[stepIndex];
  const all = codes.flatMap((code) => code ?? []);

  return (
    <>
      {shown !== undefined && (
        <div className={styles.onScreen} data-step-code="">
          <CodeExcerpt excerpt={shown} />
        </div>
      )}
      <div className={styles.onPaper}>
        {withKeys(all, ({ file, firstLine }) => `${file}:${firstLine}`).map(
          ({ key, item }) => (
            <CodeExcerpt key={key} excerpt={item} />
          )
        )}
      </div>
    </>
  );
}
