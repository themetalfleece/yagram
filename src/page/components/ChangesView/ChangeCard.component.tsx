import { useComponents } from "#page/components.hooks.ts";
import { CHANGE_WORDS } from "../Drawing/Drawing.constants.ts";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import type { ChangeCardProps } from "./ChangesView.types.ts";
import styles from "./ChangesView.module.css";

/** One thing that came, changed or went, with each fact before and after. */
export function ChangeCard({ item }: ChangeCardProps) {
  const { Surface } = useComponents();
  const { title, change, lines, address } = item;

  return (
    <Surface className={styles.card}>
      <h3 className={styles.title}>
        <span className={styles.word} data-change={change}>
          {CHANGE_WORDS[change]}
        </span>{" "}
        {address === undefined ? (
          <FormattedText>{title}</FormattedText>
        ) : (
          <a href={address}>
            <FormattedText>{title}</FormattedText>
          </a>
        )}
      </h3>
      <dl className={styles.lines}>
        {lines.map(({ label, before, after }) => (
          <div key={label}>
            <dt className={styles.quiet}>{label}</dt>
            {before !== undefined && (
              <dd>
                <del>
                  <FormattedText>{before}</FormattedText>
                </del>
              </dd>
            )}
            {after !== undefined && (
              <dd>
                <ins>
                  <FormattedText>{after}</FormattedText>
                </ins>
              </dd>
            )}
          </div>
        ))}
      </dl>
    </Surface>
  );
}
