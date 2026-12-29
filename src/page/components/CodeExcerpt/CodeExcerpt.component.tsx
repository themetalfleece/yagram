import { useComponents } from "#page/components.hooks.ts";
import { withKeys } from "#page/model/keys.ts";
import { useCode } from "./CodeExcerpt.hooks.ts";
import type { CodeExcerptProps } from "./CodeExcerpt.types.ts";
import styles from "./CodeExcerpt.module.css";

/** Where some lines of code are, and the lines themselves once asked for. */
export function CodeExcerpt({
  excerpt: { file, firstLine, lines: code },
}: CodeExcerptProps) {
  const { Button } = useComponents();
  const { isOpen, linesRef, handleToggle } = useCode();
  const lines = code.map((pieces, index) => ({
    pieces,
    number: firstLine + index,
  }));
  const lastLine = firstLine + lines.length - 1;
  const range =
    lastLine === firstLine ? `${firstLine}` : `${firstLine}-${lastLine}`;

  return (
    <figure className={styles.excerpt}>
      <figcaption className={styles.file}>
        <code>{`${file}:${range}`}</code>
      </figcaption>
      <div className={styles.toggle}>
        <Button appearance="secondary" size="sm" onClick={handleToggle}>
          {isOpen ? "Hide code" : "Show code"}
        </Button>
      </div>
      {isOpen && (
        // biome-ignore lint/a11y/noNoninteractiveTabindex: a long line scrolls, also by keyboard.
        <pre className={styles.code} ref={linesRef} tabIndex={0}>
          {lines.map(({ pieces, number }) => (
            <code key={number} className={styles.line} data-number={number}>
              {withKeys(pieces, ({ text }) => text).map(
                ({ key, item: { text, kind } }) => (
                  <span key={key} className={styles[kind]}>
                    {text}
                  </span>
                )
              )}
              {"\n"}
            </code>
          ))}
        </pre>
      )}
    </figure>
  );
}
