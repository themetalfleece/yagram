/** What a rounded size may be off by, in pixels. */
const SLACK = 2;

/**
 * The edges of a frame that more of its drawing is behind, for the stylesheet. None where the
 * browser gives scrollbars a place of their own, since they say it already.
 */
function edgesWithMore(frame: HTMLElement): string[] {
  const { scrollLeft, scrollTop, clientWidth, clientHeight } = frame;
  if (frame.offsetWidth > clientWidth || frame.offsetHeight > clientHeight) {
    return [];
  }
  const isBeyond = {
    left: scrollLeft > SLACK,
    right: scrollLeft + clientWidth < frame.scrollWidth - SLACK,
    top: scrollTop > SLACK,
    bottom: scrollTop + clientHeight < frame.scrollHeight - SLACK,
  };
  return Object.entries(isBeyond).flatMap(([edge, is]) => (is ? [edge] : []));
}

/** A drawing's `ref`: marks the edges of its frame while either scrolls or changes its size. */
export function watchEdges(drawing: SVGSVGElement | null) {
  const frame = drawing?.parentElement;
  if (!drawing || !frame) {
    return;
  }
  function mark(this: void) {
    if (!frame) {
      return;
    }
    const edges = edgesWithMore(frame);
    if (edges.length === 0) {
      frame.removeAttribute("data-more");
    } else {
      frame.setAttribute("data-more", edges.join(" "));
    }
  }
  const sizes = new ResizeObserver(mark);
  sizes.observe(frame);
  sizes.observe(drawing);
  frame.addEventListener("scroll", mark, { passive: true });
  return () => {
    sizes.disconnect();
    frame.removeEventListener("scroll", mark);
  };
}
