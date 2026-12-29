import { clsx } from "clsx";
import { KIND_WORDS } from "../Drawing/Drawing.constants.ts";
import { KindIcon } from "../Drawing/KindIcon.component.tsx";
import { kindsOf } from "./KindKey.data.ts";
import { useKindToggle } from "./KindKey.hooks.ts";
import type { KindKeyProps, KindToggleProps } from "./KindKey.types.ts";
import styles from "./KindKey.module.css";

/** What the icons on a drawing's boxes mean. Pressing one leaves the boxes of its kind in sight. */
export function KindKey({ nodes, shown, onToggle }: KindKeyProps) {
  const kinds = kindsOf(nodes);
  if (kinds.length === 0) {
    return null;
  }

  return (
    <ul className={styles.key} aria-label="Show only one kind of box">
      {kinds.map((kind) => (
        <li key={kind}>
          <KindToggle
            kind={kind}
            isShown={shown.includes(kind)}
            onToggle={onToggle}
          />
        </li>
      ))}
    </ul>
  );
}

function KindToggle({ kind, isShown, onToggle }: KindToggleProps) {
  const { handleClick } = useKindToggle({ kind, onToggle });

  return (
    <button
      type="button"
      className={clsx(styles.kind, isShown && styles.shown)}
      data-kind={kind}
      aria-pressed={isShown}
      onClick={handleClick}
    >
      <svg className={styles.icon} viewBox="0 0 16 16" aria-hidden="true">
        <KindIcon kind={kind} />
      </svg>
      {KIND_WORDS[kind]}
    </button>
  );
}
