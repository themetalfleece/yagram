/**
 * Loads the page again when the map changed while another page waits for an answer: then the server
 * holds back what it tells every page. The page's document loads this by itself, before the map,
 * since a page whose map could not be read has nothing else that runs.
 */

/**
 * On the document, where every copy of this module sees it. In an installed package Vite gives the
 * one that is imported another address than the one the document loads, and so runs both.
 */
const HELD = "data-held";

/** Keeps this page as it is, since it waits for an answer, and hears of the change with that. */
export function holdPage(isWaiting: boolean): void {
  document.documentElement.toggleAttribute(HELD, isWaiting);
}

if (import.meta.hot !== undefined) {
  const { hot } = import.meta;
  // What changes while the page loads is told before it can listen. The server knows whether any did.
  // Back can take the whole page from the browser's own copy, which is as old as it was then.
  const [visit] = performance.getEntriesByType("navigation");
  const isBack =
    visit !== undefined && "type" in visit && visit.type === "back_forward";
  const at = isBack ? 0 : performance.timeOrigin;
  hot.send("yagram:opened", { at });
  // Until a style or a component has run, Vite drops what it hears of it.
  if (document.readyState !== "complete") {
    addEventListener("load", () => hot.send("yagram:opened", { at }), {
      once: true,
    });
  }
  // Back can show a page as it was left, which no longer hears of any change.
  addEventListener("pageshow", ({ persisted }) => {
    if (persisted) {
      location.reload();
    }
  });
}

import.meta.hot?.on("yagram:changed", () => {
  if (!document.documentElement.hasAttribute(HELD)) {
    location.reload();
  }
});
