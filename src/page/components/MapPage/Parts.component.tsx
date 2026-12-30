import { partAddress, TOUR_ADDRESS } from "#config/addresses.ts";
import { useAnswers } from "#page/answers.hooks.ts";
import { AnswerPage } from "../AnswerView/AnswerPage.component.tsx";
import { Band } from "../Band/Band.component.tsx";
import { FormattedText } from "../FormattedText/FormattedText.component.tsx";
import type { PartsProps } from "./MapPage.types.ts";
import { Part } from "./Part.component.tsx";

/**
 * The parts of a view, of which the screen shows one and paper all. An answer stands over the part
 * it is added to, or alone when it is a page of its own.
 */
export function Parts({
  parts,
  system,
  shown,
  item,
  aside,
  results,
}: PartsProps) {
  const { answers } = useAnswers();
  // The tour has its answers beside its steps.
  const added = answers.filter(
    ({ address }) => address === shown && address !== TOUR_ADDRESS
  );

  return (
    <>
      {added.map((answer) => (
        <AnswerPage key={answer.id} answer={answer} system={system} />
      ))}
      {parts.map((part) => (
        <Band
          key={part.title}
          isHidden={partAddress(part) !== shown}
          title={part.title}
          aside={partAddress(part) === shown && aside}
        >
          {partAddress(part) === shown && results}
          {part.text !== undefined && (
            <p>
              <FormattedText>{part.text}</FormattedText>
            </p>
          )}
          <Part
            part={part}
            isShown={partAddress(part) === shown}
            item={partAddress(part) === shown ? item : undefined}
          />
        </Band>
      ))}
    </>
  );
}
