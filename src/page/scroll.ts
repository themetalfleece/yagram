/** Scrolls a part of the page sideways, where it is too wide, to have the middle of a target in it. */
export function centerWithin({
  frame,
  target,
}: {
  frame: Element;
  target: Element | null;
}) {
  if (target === null || frame.scrollWidth <= frame.clientWidth) {
    return;
  }
  const outer = frame.getBoundingClientRect();
  const inner = target.getBoundingClientRect();
  frame.scrollBy({
    left: inner.left + inner.width / 2 - outer.left - outer.width / 2,
  });
}

/** Scrolls a part of the page as little as shows these things in it. The page itself stays. */
export function showWithin({
  frame,
  targets,
  covered = 0,
  fade = 0,
}: {
  frame: Element | null | undefined;
  targets: Element[];
  /** How much of the frame's top something stands over, in pixels. */
  covered?: number | undefined;
  /** How much of its bottom fades where it goes on, in pixels. */
  fade?: number | undefined;
}) {
  if (
    !frame ||
    targets.length === 0 ||
    frame.scrollHeight <= frame.clientHeight
  ) {
    return;
  }
  const outer = frame.getBoundingClientRect();
  const inner = targets.map((target) => target.getBoundingClientRect());
  const first = Math.min(...inner.map((area) => area.top));
  const last = Math.max(...inner.map((area) => area.bottom));
  const top = outer.top + covered;
  const bottom = outer.bottom - fade;
  if (first < top || last - first > bottom - top) {
    frame.scrollBy({ top: first - top });
  } else if (last > bottom) {
    frame.scrollBy({ top: last - bottom });
  }
}

/**
 * Scrolls the page to have a part of a frame in the window's middle, unless it is all in sight. On a
 * small screen the frame can be longer than what the window shows of it, under a bar that stays.
 */
export function bringPageTo({
  frame,
  target,
}: {
  frame: Element;
  target: Element;
}) {
  const { left, right, top, bottom } = target.getBoundingClientRect();
  const middle = (top + bottom) / 2;
  const isInWindow = top >= 0 && bottom <= innerHeight;
  const over = document.elementFromPoint((left + right) / 2, middle);
  if (!isInWindow || !frame.contains(over)) {
    scrollBy({ top: middle - innerHeight / 2 });
  }
}

/** How much of the window's top a header of the app stands over, in pixels, as its page says. */
export function coveredTop(): number {
  const { scrollPaddingTop } = getComputedStyle(document.documentElement);
  return Number.parseFloat(scrollPaddingTop) || 0;
}

/** The bar of steps over a drawing and its text, where the window's top holds it in sight. */
export function heldBarOf(part: Element): Element | undefined {
  const bar = part
    .closest("[data-stage]")
    ?.querySelector(":scope > [data-covers]");
  return bar && getComputedStyle(bar).position === "sticky" ? bar : undefined;
}

/**
 * Scrolls the page to have the bar of steps at the window's top, where it stays, when these parts of
 * the drawing under it are all below the window or gone behind the bar. An edge of one says nothing,
 * so its middle counts, and one beside what the frame shows of a wide drawing is in no one's sight.
 * The step's words are between the two, so no further.
 */
export function bringBarUp({
  frame,
  targets,
}: {
  frame: Element;
  targets: Element[];
}) {
  const bar = heldBarOf(frame);
  if (bar === undefined || targets.length === 0) {
    return;
  }
  const { top, bottom } = bar.getBoundingClientRect();
  const { left, right } = frame.getBoundingClientRect();
  const areas = targets.map((target) => target.getBoundingClientRect());
  const inFrame = areas.filter((area) => {
    const middle = (area.left + area.right) / 2;
    return middle > left && middle < right;
  });
  const middles = (inFrame.length > 0 ? inFrame : areas).map(
    (area) => (area.top + area.bottom) / 2
  );
  // Under a header of the app it stays lower than at the window's top.
  const held = Number.parseFloat(getComputedStyle(bar).top) || 0;
  const isBelow = middles.every((middle) => middle >= innerHeight);
  const isBehind = middles.every((middle) => middle <= bottom);
  if ((isBelow && top > held) || isBehind) {
    // The bar itself has already been moved where it stays in sight.
    bar.parentElement?.scrollIntoView({ block: "start" });
  }
}

/** What stays free before something that is scrolled to, in pixels. */
const SCROLL_MARGIN = 16;

/**
 * Where to scroll one direction to: the middle of what is to be seen, or its start when it has no
 * room, since the middle of two boxes far apart shows neither.
 */
function scrollFor({
  start,
  end,
  room,
}: {
  /** From the start of what scrolls, in pixels. */
  start: number;
  end: number;
  room: number;
}): number {
  return end - start > room
    ? start - SCROLL_MARGIN
    : (start + end) / 2 - room / 2;
}

/** The first of these parts of a drawing, with each other one that has room beside it. */
function togetherIn({
  frame,
  targets,
}: {
  frame: HTMLElement;
  targets: Element[];
}): DOMRect[] {
  const together: DOMRect[] = [];
  for (const target of targets) {
    const all = [...together, target.getBoundingClientRect()];
    const width =
      Math.max(...all.map(({ right }) => right)) -
      Math.min(...all.map(({ left }) => left));
    const height =
      Math.max(...all.map(({ bottom }) => bottom)) -
      Math.min(...all.map(({ top }) => top));
    const hasRoom = width <= frame.clientWidth && height <= frame.clientHeight;
    if (hasRoom || together.length === 0) {
      together.push(target.getBoundingClientRect());
    }
  }
  return together;
}

/** Whether a part of a drawing is wholly in sight in the frame it scrolls in. */
export function isWithin({
  frame,
  target,
}: {
  frame: Element;
  target: Element;
}): boolean {
  const outer = frame.getBoundingClientRect();
  const inner = target.getBoundingClientRect();
  return (
    inner.left >= outer.left &&
    inner.right <= outer.right &&
    inner.top >= outer.top &&
    inner.bottom <= outer.bottom
  );
}

/**
 * Scrolls a frame that has not been moved to the first of these parts of a drawing, where it begins,
 * unless that is in sight. One that was moved stays, when any of them is.
 */
export function showSome({
  frame,
  selector,
}: {
  frame: HTMLElement;
  selector: string;
}): void {
  const area = frame.getBoundingClientRect();
  const parts = [...frame.querySelectorAll(selector)].map((part) => ({
    part,
    place: part.getBoundingClientRect(),
  }));
  const seen = parts.filter(
    // An edge of one says nothing, so its middle counts.
    ({ place }) => {
      const x = (place.left + place.right) / 2;
      const y = (place.top + place.bottom) / 2;
      return x > area.left && x < area.right && y > area.top && y < area.bottom;
    }
  );
  const [first] = parts;
  const isMoved = frame.scrollLeft !== 0 || frame.scrollTop !== 0;
  const isAtHome =
    first === undefined || seen.includes(first) || (isMoved && seen.length > 0);
  if (!isAtHome) {
    bringWithin({ frame, targets: [first.part] });
  }
}

/**
 * Scrolls a frame both ways to these parts of a drawing it is too small for, or to the first and
 * those near it where it is too small for them all.
 */
export function bringWithin({
  frame,
  targets,
}: {
  frame: HTMLElement;
  targets: Element[];
}): void {
  const { scrollWidth, scrollHeight, clientWidth, clientHeight } = frame;
  const fits = scrollWidth <= clientWidth && scrollHeight <= clientHeight;
  if (fits || targets.length === 0) {
    return;
  }
  const boxes = togetherIn({ frame, targets });
  const area = frame.getBoundingClientRect();
  const left = frame.scrollLeft - area.left;
  const top = frame.scrollTop - area.top;
  frame.scrollTo({
    left: scrollFor({
      start: left + Math.min(...boxes.map((box) => box.left)),
      end: left + Math.max(...boxes.map((box) => box.right)),
      room: clientWidth,
    }),
    top: scrollFor({
      start: top + Math.min(...boxes.map((box) => box.top)),
      end: top + Math.max(...boxes.map((box) => box.bottom)),
      room: clientHeight,
    }),
  });
}

/** The part of the page that something scrolls in, or nothing for the page itself. */
function scrollerOf(target: Element): HTMLElement | undefined {
  let parent = target.parentElement;
  while (parent !== null && parent !== document.body) {
    const { overflowX, overflowY } = getComputedStyle(parent);
    const isScrolled =
      (/auto|scroll/.test(overflowX) &&
        parent.scrollWidth > parent.clientWidth) ||
      (/auto|scroll/.test(overflowY) &&
        parent.scrollHeight > parent.clientHeight);
    if (isScrolled) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return undefined;
}

/**
 * Brings what the keyboard reaches wholly into sight. The browser is content with an edge of it, and
 * with a place behind something that stays in sight, which `data-covers` marks.
 */
export function showFocused(target: Element): void {
  const frame = scrollerOf(target);
  if (frame !== undefined) {
    if (!isWithin({ frame, target })) {
      bringWithin({ frame, targets: [target] });
      if (target.getBoundingClientRect().width > frame.clientWidth) {
        // A long arrow has its words in its middle.
        centerWithin({ frame, target });
      }
    }
    const heads = frame.querySelector("svg [data-covers]");
    if (heads !== null && !heads.contains(target)) {
      showWithin({
        frame,
        targets: [target],
        covered: heads.getBoundingClientRect().height,
      });
    }
  }
  for (const cover of document.querySelectorAll("div[data-covers]")) {
    const { top, bottom } = cover.getBoundingClientRect();
    const place = target.getBoundingClientRect();
    // One of a view that is out of sight has no height.
    const isBehind = top < bottom && place.top < bottom && place.bottom > top;
    const isApart = !(cover.contains(target) || target.contains(cover));
    if (isBehind && isApart) {
      scrollBy({ top: place.top - bottom - SCROLL_MARGIN });
    }
  }
}
