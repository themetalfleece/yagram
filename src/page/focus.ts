/**
 * Gives the view that shows the focus, for when the link or button that had it has gone with what
 * it was in. A keyboard then goes on from there, and not from the top of the window.
 */
export function focusView(): void {
  document
    .querySelector<HTMLElement>("main:not([hidden])")
    ?.focus({ preventScroll: true });
}

/** The field for questions, by which it is known also after the page is loaded again. */
export const QUESTION_ID = "question";

/** Goes to where a question is typed. */
export function focusQuestion() {
  document.getElementById(QUESTION_ID)?.focus();
}

/** What is not on the screen, and what of that is still on paper: `data-closed`. */
const CLOSED = "[hidden], [data-closed]";

/** Whether something stands in a part of the page that is closed now. */
export function isInClosed(element: Element | null | undefined): boolean {
  return (element?.closest(CLOSED) ?? null) !== null;
}
