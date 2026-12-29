import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import { PromptBar } from "../PromptBar/PromptBar.component.tsx";
import type { MapHeaderProps } from "./MapPage.types.ts";
import styles from "./MapPage.module.css";

/** What the map is of, the way between its views, and between the parts of this one. */
export function MapHeader({
  map,
  hasIntro,
  address,
  tabs,
  children,
}: MapHeaderProps) {
  return (
    <header data-yagram-part className={styles.header}>
      <div className={styles.top}>
        <h1 className={styles.title}>{map.title}</h1>
        {map.live !== undefined && (
          <PromptBar live={map.live} address={address} />
        )}
        {children}
      </div>
      {hasIntro && map.intro !== undefined && (
        <p className={styles.intro}>
          <FormattedText>{map.intro}</FormattedText>
        </p>
      )}
      {tabs}
    </header>
  );
}
