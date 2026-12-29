// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { watchEdges } from "./Drawing.edges.ts";

const disconnect = vi.fn();

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      disconnect = disconnect;
    }
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

/** A frame of 300 by 200 around a drawing of 900 by 200, with a scrollbar of this height. */
function openFrame({ scrollbar }: { scrollbar: number }) {
  document.body.innerHTML = "<section><svg></svg></section>";
  const frame = document.querySelector("section");
  const drawing = document.querySelector("svg");
  if (frame === null || drawing === null) {
    throw new Error("The frame is in the page");
  }
  const sizes = {
    clientWidth: 300,
    offsetWidth: 300,
    scrollWidth: 900,
    clientHeight: 200,
    offsetHeight: 200 + scrollbar,
    scrollHeight: 200,
  };
  for (const [name, value] of Object.entries(sizes)) {
    Object.defineProperty(frame, name, { value });
  }
  const stop = watchEdges(drawing);
  function edgesAt(scrollLeft: number) {
    if (frame === null) {
      return null;
    }
    frame.scrollLeft = scrollLeft;
    frame.dispatchEvent(new Event("scroll"));
    return frame.getAttribute("data-more");
  }
  return { edgesAt, stop };
}

it("marks each edge that more of the drawing is behind", () => {
  const { edgesAt, stop } = openFrame({ scrollbar: 0 });
  expect(edgesAt(0)).toBe("right");
  expect(edgesAt(300)).toBe("left right");
  expect(edgesAt(600)).toBe("left");
  stop?.();
  expect(disconnect).toHaveBeenCalled();
  expect(edgesAt(0)).toBe("left");
});

it("leaves it to a scrollbar that is in sight", () => {
  expect(openFrame({ scrollbar: 15 }).edgesAt(0)).toBeNull();
});
