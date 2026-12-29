import { Band } from "../Band/Band.component.tsx";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { ChangeCard } from "./ChangeCard.component.tsx";
import { ChangedDrawing } from "./ChangedDrawing.component.tsx";
import type { ChangesViewProps } from "./ChangesView.types.ts";
import styles from "./ChangesView.module.css";

/** What the map says now and did not say at an earlier commit, and the other way round. */
export function ChangesView({ changes }: ChangesViewProps) {
  const { base, isFirst, sections, claims, reread, drawing } = changes;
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
        {drawing !== undefined && <ChangedDrawing drawing={drawing} />}
      </Band>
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
