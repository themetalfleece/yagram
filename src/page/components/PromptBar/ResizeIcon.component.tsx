import type { ResizeIconProps } from "./PromptBar.types.ts";

/** Two arrows that part, or that meet again. */
export function ResizeIcon({ isLarge }: ResizeIconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        d={
          isLarge
            ? "M14 2 9.5 6.5M9.5 3v3.5H13M2 14l4.5-4.5M6.5 13V9.5H3"
            : "M9 7l4.5-4.5M10 2.5h3.5V6M7 9l-4.5 4.5M6 13.5H2.5V10"
        }
      />
    </svg>
  );
}
