import { useComponents } from "#page/components.hooks.ts";
import { groupsOf, usersOf } from "#page/model/relations.ts";
import { CodeNames } from "../FormattedText/CodeNames.component.tsx";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { EntryButton } from "./EntryButton.component.tsx";
import { relationTo } from "./EntryPicker.data.ts";
import { usePickedEntry } from "./EntryPicker.hooks.ts";
import type { EntryPickerProps } from "./EntryPicker.types.ts";
import styles from "./EntryPicker.module.css";

/** Grouped buttons, one per entry, that light up what the pressed one uses and what uses it. */
export function EntryPicker({ part, item }: EntryPickerProps) {
  const { id, entries, first, hint, words } = part;
  const { Surface } = useComponents();
  const { picked, handlePick } = usePickedEntry({ part, first, item });
  const entry = entries.find(({ name }) => name === picked);
  const users = usersOf({ entries, name: picked });

  return (
    <>
      <p className={styles.hint}>
        <FormattedText>{hint}</FormattedText>
        <span className={styles.usesKey} />
        {words.uses.toLowerCase()}
        <span className={styles.usedByKey} />
        {words.usedBy.toLowerCase()}
      </p>
      <div className={styles.layout}>
        <div className={styles.groups} id={`catalog-${id}`}>
          {[...groupsOf(entries)].map(([group, members]) => (
            <div key={group} className={styles.group}>
              {group !== "" && <h3 className={styles.groupTitle}>{group}</h3>}
              <div className={styles.entries}>
                {members.map(({ name }) => (
                  <EntryButton
                    key={name}
                    name={name}
                    isSought={name === item?.name}
                    relation={relationTo({ picked: entry, name, users })}
                    onPick={handlePick}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
        <Surface className={styles.card}>
          <section
            data-yagram-part
            className={styles.details}
            aria-label="The picked one"
            aria-live="polite"
            // biome-ignore lint/a11y/noNoninteractiveTabindex: it scrolls on a small screen, and the keys do that once it has the focus.
            tabIndex={0}
          >
            <h3 className={styles.name}>{picked}</h3>
            <p>
              <FormattedText>{entry?.description ?? ""}</FormattedText>
            </p>
            <p className={styles.hint}>
              <CodeNames before={words.uses} names={entry?.uses ?? []} />
              <CodeNames before={words.usedBy} names={users} />
            </p>
          </section>
        </Surface>
      </div>
    </>
  );
}
