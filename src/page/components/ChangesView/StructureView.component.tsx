import { lineKeys } from "#page/model/keys.ts";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { InspectedDrawing } from "../SystemDrawing/InspectedDrawing.component.tsx";
import type { StructureViewProps } from "./ChangesView.types.ts";
import styles from "./ChangesView.module.css";

/** The files or folders that came, moved or went, and the imports between them that did. */
export function StructureView({
  structure: { drawing, notes },
}: StructureViewProps) {
  return (
    <>
      <p className={styles.quiet}>
        An arrow goes from what imports to what is imported. Press a box to see
        its files. One without a word is as it was. Tests are left out, and so
        are files whose text alone changed.
      </p>
      <InspectedDrawing
        detailsId="structure-node-details"
        title="What imports what"
        id="structure-drawing"
        system={drawing.system}
        path={[]}
        step={undefined}
        isShown
        changes={drawing}
      />
      {lineKeys(notes).map(({ key, item: note }) => (
        <p key={key} className={styles.quiet}>
          <FormattedText>{note}</FormattedText>
        </p>
      ))}
    </>
  );
}
