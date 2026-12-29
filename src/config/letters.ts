/** Letters about as wide as they are high: Chinese, Japanese and Korean ones, and pictures. */
const WIDE =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Extended_Pictographic}\u3000-\u303f\u30fc\uff01-\uff60]/gu;
/** What one of them takes, in ordinary letters. */
const WIDE_LETTER = 1.95;

/** A word in capitals, such as `AWAITING_PAYMENT`. A short one makes no difference. */
const CAPITALS = /\p{Lu}{4,}/gu;
/** What each of its letters takes beside an ordinary one. */
const MORE_FOR_CAPITAL = 0.25;

/** How many ordinary letters are about as wide as a text, for a drawing that leaves room for it. */
export function lettersIn(text: string): number {
  const wide = text.match(WIDE) ?? [];
  const capitals = (text.match(CAPITALS) ?? []).join("");
  return (
    text.length -
    wide.join("").length +
    wide.length * WIDE_LETTER +
    capitals.length * MORE_FOR_CAPITAL
  );
}
