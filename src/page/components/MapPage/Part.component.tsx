import { DiagramView } from "../DiagramView/DiagramView.component.tsx";
import { EntryPicker } from "../EntryPicker/EntryPicker.component.tsx";
import { FactTable } from "../FactTable/FactTable.component.tsx";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { WorkspacesDrawing } from "../WorkspacesDrawing/WorkspacesDrawing.component.tsx";
import type { PartProps } from "./MapPage.types.ts";
import styles from "./MapPage.module.css";

/** What one part of a view shows, by its kind. */
export function Part({ part, isShown, item }: PartProps) {
  if (part.kind === "workspaces") {
    return <WorkspacesDrawing part={part} isShown={isShown} item={item} />;
  }
  if (part.kind === "links") {
    return <EntryPicker part={part} item={item} />;
  }
  if (part.kind === "table") {
    return <FactTable columns={part.columns} rows={part.rows} item={item} />;
  }
  if (part.kind === "facts") {
    return (
      <div className={styles.facts}>
        {part.facts.map(({ value, description }) => (
          <div key={description}>
            <h3 className={styles.fact}>{value}</h3>
            <p>
              <FormattedText>{description}</FormattedText>
            </p>
          </div>
        ))}
      </div>
    );
  }
  if (part.kind === "diagram") {
    return (
      <DiagramView id={part.id} diagram={part.diagram} isShown={isShown} />
    );
  }
  const unknown: never = part;
  throw new Error(`Unknown part: ${JSON.stringify(unknown)}`);
}
