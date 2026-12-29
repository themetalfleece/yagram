import { useTabInSight } from "./MapPage.hooks.ts";
import type { PartTabsProps } from "./MapPage.types.ts";
import styles from "./MapPage.module.css";

/** The way between the parts of a view, of which one shows at a time. */
export function PartTabs({ tabs, shown }: PartTabsProps) {
  const listRef = useTabInSight(shown);
  if (tabs.length < 2) {
    return null;
  }

  return (
    <nav
      data-yagram-part
      className={styles.tabs}
      aria-label="Parts of this view"
    >
      <ul ref={listRef}>
        {tabs.map(({ address, title }) => (
          <li key={address}>
            <a
              href={address}
              aria-current={address === shown ? "true" : undefined}
            >
              {title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
