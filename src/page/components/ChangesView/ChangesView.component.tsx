import { Band } from "../Band/Band.component.tsx";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { ChangeCard } from "./ChangeCard.component.tsx";
import { ChangedDrawing } from "./ChangedDrawing.component.tsx";
import type { ChangesViewProps } from "./ChangesView.types.ts";
import { StoryView } from "./StoryView.component.tsx";
import { StructureView } from "./StructureView.component.tsx";
import styles from "./ChangesView.module.css";

/** What the map says now and did not say at an earlier commit, and the other way round. */
export function ChangesView({ changes, system, item }: ChangesViewProps) {
  const { base, isFirst, sections, claims, reread, drawing, structure, story } =
    changes;
  // A story can say that no workflow is different. Its summary stands at the top then.
  const hasWorkflows =
    story !== undefined && story.flows.length + story.problems.length > 0;
  const isRereading = claims.length + reread.length > 0;

  return (
    <>
      <Band title="What changed">
        <p id="compared">
          Compared with {base.name} (<code>{base.revision.slice(0, 7)}</code>).
          {isFirst &&
            " It has no map in this folder, so all of this one is new."}
          {!isFirst && sections.length === 0 && " The map says the same."}
        </p>
        {story?.summary !== undefined && (
          <p id="story-summary">
            <FormattedText>{story.summary}</FormattedText>
          </p>
        )}
        {drawing !== undefined && <ChangedDrawing drawing={drawing} />}
      </Band>
      {hasWorkflows && (
        <Band title="Workflows">
          <StoryView story={story} system={system} item={item} />
        </Band>
      )}
      {structure !== undefined && (
        <Band title="Code structure">
          <StructureView structure={structure} />
        </Band>
      )}
      {isRereading && (
        <Band title="Read these again" isTinted>
          <p>
            Their code changed and their words did not. They may still be right.
          </p>
          <ul id="reread" className={styles.reread}>
            {claims.map(({ place, address, text, because }) => (
              <li key={[place, text, ...because].join("\n")}>
                {address === undefined ? (
                  <FormattedText>{place}</FormattedText>
                ) : (
                  <a href={address}>
                    <FormattedText>{place}</FormattedText>
                  </a>
                )}
                <FormattedText>
                  {`: ${text} (${because.map((name) => `\`${name}\``).join(", ")})`}
                </FormattedText>
              </li>
            ))}
            {reread.map(({ id, title, because }) => (
              <li key={id}>
                <a href={`#flow/${id}`}>
                  <FormattedText>{title}</FormattedText>
                </a>
                <FormattedText>
                  {`: ${because.map((name) => `\`${name}\``).join(", ")}`}
                </FormattedText>
              </li>
            ))}
          </ul>
        </Band>
      )}
      {sections.map(({ title, items }, index) => (
        <Band
          key={title}
          title={title}
          isTinted={(index % 2 === 0) === !isRereading}
        >
          <ul className={styles.items} data-changes={title}>
            {items.map((item) => (
              <li key={item.id}>
                <ChangeCard item={item} />
              </li>
            ))}
          </ul>
        </Band>
      ))}
    </>
  );
}
