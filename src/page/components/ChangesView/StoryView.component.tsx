import { lineKeys } from "#page/model/keys.ts";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import type { StoryViewProps } from "./ChangesView.types.ts";
import { Workflow } from "./Workflow.component.tsx";
import styles from "./ChangesView.module.css";

/** What an agent tells of the branch, each workflow with the code that bears it out. */
export function StoryView({
  story: { summary, flows, problems, earlier },
  system,
  item,
}: StoryViewProps) {
  return (
    <>
      {flows.map((flow) => (
        <Workflow
          key={flow.id}
          flow={flow}
          system={system}
          earlier={earlier}
          isSought={item?.name === flow.id}
        />
      ))}
      {problems.length > 0 && (
        <div id="story-problems">
          {/* Without a summary there was no story to read, so none was left out. */}
          {summary !== undefined && (
            <p>Left out, since the code does not bear it out:</p>
          )}
          <ul className={styles.reread}>
            {lineKeys(problems).map(({ key, item: problem }) => (
              <li key={key}>
                <FormattedText>{problem}</FormattedText>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
