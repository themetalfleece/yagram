// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bringBarUp, showFocused } from "./scroll.ts";

/** An element of a page as it is laid out, which the test's own page can't do. */
function part({
  x,
  y,
  width,
  height,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
}): HTMLElement {
  const element = document.createElement("div");
  element.getBoundingClientRect = () => new DOMRect(x, y, width, height);
  return element;
}

function box({ x, y }: { x: number; y: number }): HTMLElement {
  return part({ x, y, width: 120, height: 60 });
}

describe("bringBarUp", () => {
  const scroll = vi.fn();
  let frame: HTMLElement;

  beforeEach(() => {
    vi.stubGlobal("innerHeight", 844);
    const stage = part({ x: 0, y: -400, width: 390, height: 1600 });
    stage.dataset.stage = "";
    stage.scrollIntoView = scroll;
    const bar = part({ x: 0, y: 0, width: 390, height: 120 });
    bar.dataset.covers = "";
    bar.style.position = "sticky";
    frame = part({ x: 20, y: -300, width: 350, height: 700 });
    stage.append(bar, frame);
    document.body.append(stage);
  });

  afterEach(() => {
    document.body.replaceChildren();
    scroll.mockClear();
    vi.unstubAllGlobals();
  });

  it("moves the page when each box that the frame shows is behind the bar", () => {
    const behind = box({ x: 100, y: 0 });
    bringBarUp({ frame, targets: [behind] });
    expect(scroll).toHaveBeenCalledTimes(1);
    // One far to the right in a wide drawing is in no one's sight.
    bringBarUp({ frame, targets: [behind, box({ x: 900, y: 300 })] });
    expect(scroll).toHaveBeenCalledTimes(2);
    // So is one with no more than its edge under the bar.
    bringBarUp({ frame, targets: [box({ x: 100, y: 65 })] });
    expect(scroll).toHaveBeenCalledTimes(3);
  });

  it("leaves the page when one of them is in sight", () => {
    const targets = [box({ x: 100, y: 0 }), box({ x: 200, y: 300 })];
    bringBarUp({ frame, targets });
    bringBarUp({ frame, targets: [] });
    expect(scroll).not.toHaveBeenCalled();
  });

  it("leaves the page when the bar is held under a header and the box is below the window", () => {
    const bar = part({ x: 0, y: 64, width: 390, height: 120 });
    bar.dataset.covers = "";
    bar.style.position = "sticky";
    bar.style.top = "64px";
    frame.parentElement?.querySelector("[data-covers]")?.replaceWith(bar);
    const targets = [box({ x: 100, y: 900 })];
    bringBarUp({ frame, targets });
    expect(scroll).not.toHaveBeenCalled();
    bar.style.top = "0px";
    bringBarUp({ frame, targets });
    expect(scroll).toHaveBeenCalledTimes(1);
  });
});

describe("showFocused", () => {
  const scroll = vi.fn();
  const bar = part({ x: 0, y: 0, width: 390, height: 120 });
  bar.dataset.covers = "";

  beforeEach(() => vi.stubGlobal("scrollBy", scroll));

  afterEach(() => {
    document.body.replaceChildren();
    scroll.mockClear();
    vi.unstubAllGlobals();
  });

  it("moves the page for what is behind a bar, unless the bar is in it", () => {
    const answer = part({ x: 0, y: -400, width: 390, height: 1600 });
    document.body.append(bar, answer);
    showFocused(answer);
    expect(scroll).toHaveBeenCalledTimes(1);
    answer.append(bar);
    showFocused(answer);
    expect(scroll).toHaveBeenCalledTimes(1);
  });

  it("leaves the page where it is for a bar that is out of sight", () => {
    const hidden = part({ x: 0, y: 0, width: 0, height: 0 });
    hidden.dataset.covers = "";
    const view = part({ x: 0, y: -400, width: 390, height: 1600 });
    document.body.append(hidden, view);
    showFocused(view);
    expect(scroll).not.toHaveBeenCalled();
  });
});
