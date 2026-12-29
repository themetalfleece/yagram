import { textParts } from "#page/model/text-parts.ts";
import type { FormattedTextProps } from "./FormattedText.types.ts";

/** The map's text, with each stretch between backticks as code. */
export function FormattedText({ children }: FormattedTextProps) {
  // A browser that translates the page puts elements in place of bare text, which React then looks for.
  return textParts(children).map(({ start, text, isCode }) =>
    isCode ? <code key={start}>{text}</code> : <span key={start}>{text}</span>
  );
}
