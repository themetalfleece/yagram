import { useEffect, useRef, useState } from "react";
import { focusView, isInClosed } from "#page/focus.ts";
import { type AskedMap, leftBehind } from "#page/model/asked-map.ts";
import {
  type Found,
  findById,
  hashOf,
  hashOfStep,
  idOf,
} from "#page/model/flow-finder.ts";
import {
  firstState,
  type Item,
  type MapState,
  openAddress,
  openFlow,
  tourStepAddress,
} from "#page/model/map-state.ts";
import { pathOf } from "#page/model/relations.ts";
import { showFocused } from "#page/scroll.ts";

/** The state on the map as it is now, since an answer adds a way to a flow, or takes one away. */
function stateOn({ map, state }: { map: AskedMap; state: MapState }): MapState {
  const { shown } = state;
  const flows = (map.system?.flows ?? []).flatMap((group) => group.flows);
  const found = shown && findById({ flows, id: idOf(shown) });
  return found === undefined
    ? state
    : {
        ...state,
        shown: found,
        stepIndex: Math.min(state.stepIndex, pathOf(found).length - 1),
      };
}

/** The page's address, once one of an answer that is no more is put right. */
function currentHash(map: AskedMap): string {
  const instead = leftBehind({ map, hash: location.hash });
  if (instead !== undefined) {
    history.replaceState(null, "", instead);
  }
  return location.hash;
}

/** Where a part of the page was left: how far down it was, and which of its links was pressed. */
type Place = { top: number; hash: string; index: number };

const AT_TOP: Place = { top: 0, hash: "", index: -1 };

/** The links in sight. A part can be drawn anew when a reader comes back, with other elements. */
function linksInSight(): HTMLAnchorElement[] {
  return [...document.querySelectorAll("a")].filter(
    (link) => !isInClosed(link)
  );
}

/** What the address names in the part that shows, or the button in it. */
function soughtElement(): HTMLElement | SVGElement | undefined {
  const sought = document.querySelector<HTMLElement | SVGElement>(
    "main:not([hidden]) [data-sought]"
  );
  return sought?.querySelector<HTMLElement>("button") ?? sought ?? undefined;
}

/**
 * Where to open the part that the address leads to: where it was left by a link, for who goes back to
 * it, and its top for any other way.
 */
function useWayBack() {
  /** Where each address was when a link on it was pressed. */
  const [left] = useState(() => new Map<string, Place>());
  const pressed = useRef<string>(undefined);
  const place = useRef(AT_TOP);

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      const { target } = event;
      // With one of these a browser opens it elsewhere, and this page stays as it is.
      if (event.ctrlKey || event.metaKey || event.shiftKey) {
        return;
      }
      const link = target instanceof Element ? target.closest("a") : null;
      if (link !== null && link.hash !== "" && link.hash === location.hash) {
        // The address stays, so nothing else tells of it, and the reader may have gone from there.
        pressed.current = link.hash;
        dispatchEvent(new HashChangeEvent("hashchange"));
      } else if (link !== null && link.hash !== "") {
        left.set(location.hash, {
          top: scrollY,
          hash: link.hash,
          index: linksInSight().indexOf(link),
        });
        pressed.current = link.hash;
      }
    }

    function handleHashChange() {
      const isByLink = pressed.current === location.hash;
      pressed.current = undefined;
      place.current = isByLink ? AT_TOP : (left.get(location.hash) ?? AT_TOP);
    }

    // Before the page follows the address.
    document.addEventListener("click", handleClick, true);
    addEventListener("hashchange", handleHashChange, true);
    return () => {
      document.removeEventListener("click", handleClick, true);
      removeEventListener("hashchange", handleHashChange, true);
    };
  }, [left]);

  return place;
}

/** What the page shows, which follows the address, and the ways a visitor changes it. */
export function useMapState(map: AskedMap) {
  const [given, setState] = useState(() =>
    firstState({ map, hash: currentHash(map) })
  );
  const state = stateOn({ map, state: given });
  const wayBackRef = useWayBack();

  useEffect(() => {
    function handleHashChange() {
      const hash = currentHash(map);
      setState((current) => openAddress({ map, state: current, hash }));
    }

    addEventListener("hashchange", handleHashChange);
    return () => removeEventListener("hashchange", handleHashChange);
  }, [map]);

  const { view, parts, item } = state;
  const place = `${view} ${parts.system} ${parts.codebase}`;
  const last = useRef<{ place: string; item: Item | undefined }>({
    place,
    item: undefined,
  });
  useEffect(() => {
    const isMoved = last.current.place !== place;
    if (!isMoved && last.current.item === item) {
      return;
    }
    last.current = { place, item };
    const back = wayBackRef.current;
    wayBackRef.current = AT_TOP;
    // Whoever comes back finds the page as they left it, and not at what the address names.
    const isBack = back !== AT_TOP;
    const sought = item === undefined || isBack ? undefined : soughtElement();
    if (sought !== undefined) {
      sought.scrollIntoView({ block: "center" });
      sought.focus({ preventScroll: true });
      return;
    }
    // Another part starts at its top, wherever the link to it was. But an answer that has just come
    // has the focus, and is in sight.
    if (
      (isMoved || isBack) &&
      document.activeElement?.closest("[data-answer]") == null
    ) {
      scrollTo({ top: back.top });
    }
    // What has gone out of sight still has the focus here, and loses it a moment later.
    const active = document.activeElement;
    if (active === document.body || isInClosed(active)) {
      const link = linksInSight()[back.index];
      if (link !== undefined && link.hash === back.hash) {
        link.focus({ preventScroll: true });
      } else {
        focusView();
      }
    }
  }, [place, item, wayBackRef]);

  /** Opens a flow or case, and gives the page its address without a step in the history. */
  function open(found: Found) {
    wayBackRef.current = AT_TOP;
    history.replaceState(null, "", hashOf(found));
    setState((current) => openFlow({ state: current, found }));
  }

  /** Goes to a step, and gives the page the step's address, to be copied. */
  function goToStep(stepIndex: number) {
    if (state.shown !== undefined) {
      const hash = hashOfStep({ found: state.shown, stepIndex });
      history.replaceState(null, "", hash);
    }
    setState((current) => ({ ...current, stepIndex }));
  }

  function goToTourStep(tourIndex: number) {
    history.replaceState(null, "", tourStepAddress(tourIndex));
    setState((current) => ({ ...current, tourIndex }));
  }

  function search(query: string) {
    setState((current) => ({ ...current, query }));
  }

  return { state, open, goToStep, goToTourStep, search };
}

/** Keeps the tab of what shows in sight, in a list that scrolls where it is long. */
export function useTabInSight(shown: string | undefined) {
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const list = listRef.current;
    const link = [...(list?.querySelectorAll("a") ?? [])].find(
      (each) => each.getAttribute("href") === shown
    );
    if (list === null || link === undefined) {
      return;
    }
    const [row, tab] = [list, link].map((each) => each.getBoundingClientRect());
    if (row !== undefined && tab !== undefined) {
      list.scrollLeft += tab.left - row.left - (row.width - tab.width) / 2;
      list.scrollTop += tab.top - row.top - (row.height - tab.height) / 2;
    }
  }, [shown]);

  return listRef;
}

/** Keeps what the keyboard goes to in sight, wherever on the page it is. */
export function useFocusInSight() {
  useEffect(() => {
    let left: Element | null = null;

    function handleLeave() {
      left = document.activeElement;
    }

    function handleFocus({ target }: FocusEvent) {
      // Coming back to the window gives the focus back too, and the reader may have scrolled since.
      const isBack = target === left;
      left = null;
      if (
        !isBack &&
        target instanceof Element &&
        target.matches(":focus-visible")
      ) {
        showFocused(target);
      }
    }

    window.addEventListener("blur", handleLeave);
    document.addEventListener("focusin", handleFocus);
    return () => {
      window.removeEventListener("blur", handleLeave);
      document.removeEventListener("focusin", handleFocus);
    };
  }, []);
}

/** Whether a flow is drawn as a sequence in place of on the system's drawing. */
export function useSequence() {
  const [isSequence, setIsSequence] = useState(false);

  function handleSequence() {
    setIsSequence(!isSequence);
  }

  return { isSequence, handleSequence };
}
