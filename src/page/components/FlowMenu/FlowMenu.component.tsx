import { clsx } from "clsx";
import { plainText } from "../FormattedText/FormattedText.data.ts";
import { optionIdOf } from "./FlowMenu.data.ts";
import { useFlowMenu } from "./FlowMenu.hooks.ts";
import type { FlowMenuProps, FlowOptionProps } from "./FlowMenu.types.ts";
import styles from "./FlowMenu.module.css";

const LIST_ID = "flow-list";

/** Every flow in one menu, under its kind. A `select` would let the browser cover the window to its edge. */
export function FlowMenu({ groups, value, onPick, className }: FlowMenuProps) {
  const {
    fieldRef,
    isOpen,
    active,
    handleToggle,
    handleKeyDown,
    handleBlur,
    handlePress,
    handlePointer,
  } = useFlowMenu({ groups, value, onPick });
  const picked = groups
    .flatMap(({ flows }) => flows)
    .find(({ id }) => id === value);

  return (
    <div className={clsx(styles.field, className)} ref={fieldRef}>
      <span className={styles.label} id="flows-label">
        Flow
      </span>
      <div className={styles.control}>
        <button
          id="flows"
          type="button"
          className={styles.trigger}
          value={value}
          role="combobox"
          aria-labelledby="flows-label"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={LIST_ID}
          aria-activedescendant={isOpen ? optionIdOf(active) : undefined}
          onClick={handleToggle}
          onKeyDown={handleKeyDown}
          onBlur={handleBlur}
        >
          <span className={styles.picked}>
            {plainText(picked?.title ?? "")}
          </span>
          <svg className={styles.arrow} viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 6l5 5 5-5" />
          </svg>
        </button>
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: the button has the focus, and takes the keys. */}
        <div
          id={LIST_ID}
          className={styles.list}
          role="listbox"
          // A list that scrolls would take the focus by itself, and closing takes it away again.
          tabIndex={-1}
          aria-labelledby="flows-label"
          hidden={!isOpen}
          onMouseDown={handlePress}
          onMouseMove={handlePointer}
          onClick={handlePress}
        >
          {groups.map(({ title, flows }) => (
            // biome-ignore lint/a11y/useSemanticElements: a listbox takes a group, not a fieldset.
            <div key={title} role="group" aria-label={title}>
              <div className={styles.group} aria-hidden="true">
                {title}
              </div>
              {flows.map((flow) => (
                <FlowOption
                  key={flow.id}
                  id={optionIdOf(flow.id)}
                  value={flow.id}
                  isPicked={flow.id === value}
                  isActive={flow.id === active}
                >
                  {plainText(flow.title)}
                </FlowOption>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function FlowOption({
  id,
  value,
  isPicked,
  isActive,
  children,
}: FlowOptionProps) {
  return (
    <div
      id={id}
      className={clsx(styles.option, isActive && styles.active)}
      role="option"
      // The keys go to the button, which says which one is meant.
      tabIndex={-1}
      aria-selected={isPicked}
      data-flow={value}
    >
      {children}
    </div>
  );
}
