import { importersOf, importsOf } from "#page/model/relations.ts";
import { CodeNames } from "../FormattedText/CodeNames.component.tsx";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import type { WorkspaceDetailsProps } from "./WorkspacesDrawing.types.ts";
import styles from "./WorkspacesDrawing.module.css";

/** What the picked workspace is for, and its nearest relations. */
export function WorkspaceDetails({
  workspaces,
  workspace,
}: WorkspaceDetailsProps) {
  const imported = importsOf({ workspaces, workspace });
  const importers = importersOf({ workspaces, workspace });

  return (
    <div id="workspace-details" className={styles.details} aria-live="polite">
      <h3 className={styles.title}>{workspace.path}</h3>
      <p>
        <FormattedText>{workspace.description}</FormattedText>
      </p>
      <p className={styles.facts}>
        <CodeNames before="Imports" names={imported.map(({ path }) => path)} />
        <CodeNames
          before="Imported by"
          names={importers.map(({ path }) => path)}
        />
        {workspace.libraries.length > 0 && (
          <span>{`Main libraries: ${workspace.libraries.join(", ")}.`}</span>
        )}
      </p>
    </div>
  );
}
