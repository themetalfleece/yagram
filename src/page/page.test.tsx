// @vitest-environment jsdom
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { compareMaps } from "../changes/compare-maps.ts";
import { describeStory } from "../changes/story.ts";
import { structureChanges } from "../changes/structure.ts";
import { describeAnswer } from "../code/answers.ts";
import { describeMap } from "../code/describe-map.ts";
import type { AnswerDraft, PageMap } from "../config/page-map.types.ts";
import {
  EXAMPLE_ANSWER,
  EXAMPLE_CONFIG,
  EXAMPLE_SYSTEM,
  exampleRepository,
  ROUTE_FILE,
  STATUS_FILE,
} from "../testing/example.ts";
import { MapPage } from "./components/MapPage/MapPage.component.tsx";
import {
  drawingAt,
  signalsOfStep,
  stepsOf,
} from "./components/TourView/TourView.data.ts";
import type { MapSurfaceProps } from "./components.types.ts";
import { nodesOfSteps } from "./model/relations.ts";

const { map: MAP } = describeMap({
  config: EXAMPLE_CONFIG,
  repository: exampleRepository(),
});

let root: Root;

/** A card of a design system's own. */
function Card({ children }: MapSurfaceProps) {
  return <section data-theirs>{children}</section>;
}

function find(selector: string): Element {
  const element = document.querySelector(selector);
  if (element === null) {
    throw new Error(`Nothing matches ${selector}`);
  }
  return element;
}

function press(selector: string) {
  act(() => {
    find(selector).dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
}

/** Follows a link, and waits until the page has gone where it leads. */
async function follow(selector: string) {
  await act(async () => {
    find(selector).dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true })
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
}

function focus(selector: string) {
  const element = find(selector);
  if (element instanceof HTMLElement) {
    act(() => element.focus());
  }
}

/** What identifies the boxes or buttons a selector matches: a button's is its value. */
function idsOf(selector: string): string[] {
  return [...document.querySelectorAll(selector)].map((element) =>
    element instanceof HTMLButtonElement
      ? element.value
      : (element.getAttribute("data-id") ?? "")
  );
}

function goTo(hash: string) {
  act(() => {
    history.replaceState(null, "", hash);
    dispatchEvent(new HashChangeEvent("hashchange"));
  });
}

function searchFor(query: string) {
  const search = find("#flow-search");
  // React notices a value only when it is set past its own setter.
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value"
  )?.set;
  act(() => {
    setValue?.call(search, query);
    search.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function pick(selector: string, flow: string) {
  press(selector);
  press(`[data-flow="${flow}"]`);
}

function pickedIn(selector: string): string {
  const menu = find(selector);
  return menu instanceof HTMLButtonElement ? menu.value : "";
}

/** Presses a key on a control, and says which row of the menu it leads to. */
function pressKey(selector: string, key: string): string | null {
  act(() => {
    find(selector).dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })
    );
  });
  return find(selector).getAttribute("aria-activedescendant");
}

function show(map: PageMap) {
  // As the page itself does, which runs each effect twice while it is served.
  act(() =>
    root.render(
      <StrictMode>
        <MapPage map={map} />
      </StrictMode>
    )
  );
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(console, "error");
  // jsdom lays nothing out, so it has no scrolling to do.
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.scrollBy = vi.fn();
  Element.prototype.scrollTo = vi.fn();
  document.elementFromPoint = () => null;
  vi.stubGlobal("scrollBy", vi.fn());
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      disconnect = vi.fn();
    }
  );
  sessionStorage.clear();
  history.replaceState(null, "", "#");
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(find("#root"));
  show(MAP);
});

afterEach(() => {
  // The theme takes back an app's own rules for these by it, and leaves a reader's components alone.
  const unmarked = document.querySelectorAll(
    ":is(header, main, section, nav, article, aside, footer):not([data-yagram-part], [data-theirs])"
  );
  expect([...unmarked].map(({ outerHTML }) => outerHTML)).toEqual([]);
  act(() => root.unmount());
  // React warns there, as of two entries that share a key.
  expect(console.error).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("the running system", () => {
  it("opens on the first flow's first step", () => {
    expect(find("#step-count").textContent).toBe("Step 1 of 3");
    expect(idsOf("#system-drawing [data-busy]")).toEqual(["visitor", "shop"]);
    expect(find("#back").getAttribute("aria-disabled")).toBe("true");
    expect(pickedIn("#flows")).toBe("order");
  });

  it("steps forward and back, and starts again after the last step", () => {
    press("#next");
    expect(find("#step-count").textContent).toMatch(/^Step 2 /);
    press("#back");
    expect(find("#step-count").textContent).toMatch(/^Step 1 /);

    press("#steps li:last-child button");
    expect(find("#next").textContent).toBe("Restart");
    press("#next");
    expect(find("#step-count").textContent).toMatch(/^Step 1 /);
  });

  it("takes a case from where it leaves the usual path, and back when pressed again", () => {
    press('#cases [value="sold-out"]');
    expect(location.hash).toBe("#flow/order/sold-out");
    expect(find("#steps li:not(:has(button))").textContent).toBe(
      "It is sold out:"
    );
    expect(find("#step-count").textContent).toBe("Step 2 of 2");

    press('#cases [value="sold-out"]');
    expect(location.hash).toBe("#flow/order");
    expect(document.querySelector("#steps li:not(:has(button))")).toBeNull();
    expect(document.querySelector("#cases [aria-pressed=true]")).toBeNull();
  });

  it("shows the cases in place of the steps, and the steps again for a picked one", () => {
    expect(find("#cases").closest("[data-closed]")).not.toBeNull();
    press("#show-cases");
    expect(find("#cases").closest("[data-closed]")).toBeNull();
    expect(find("#steps").closest("[data-closed]")).not.toBeNull();
    press('#cases [value="sold-out"]');
    expect(find("#steps").closest("[data-closed]")).toBeNull();
    expect(document.activeElement).toBe(find("#steps [aria-pressed=true]"));
  });

  it("narrows the drawing to the kinds that are pressed, and back", () => {
    const key = '#system-view [data-kind="database"]';
    const gone = () =>
      document.querySelectorAll("#system-drawing [data-id][data-out]").length;
    expect(gone()).toBe(0);
    press(key);
    expect(find(key).getAttribute("aria-pressed")).toBe("true");
    expect(gone()).toBe(2);
    expect(
      document.querySelector('#system-drawing [data-id="store"][data-out]')
    ).toBeNull();
    press(key);
    expect(gone()).toBe(0);
  });

  it("has every flow in one menu, under its kind", () => {
    expect(
      find('[data-flow="night"]').parentElement?.getAttribute("aria-label")
    ).toBe("Upkeep");
    pick("#flows", "night");
    expect(find("#flow-title").textContent).toBe("Night falls");
    pick("#flows", "look");
    expect(location.hash).toBe("#flow/look");
  });

  it("moves through the menu with the keys of the browser's own", () => {
    const menu = "#flows";
    const isOpen = () => find(menu).getAttribute("aria-expanded");
    expect(isOpen()).toBe("false");
    expect(pressKey(menu, "ArrowDown")).toBe("flow-option-order");
    expect(isOpen()).toBe("true");
    expect(pressKey(menu, "ArrowDown")).toBe("flow-option-look");
    expect(pressKey(menu, "End")).toBe("flow-option-night");
    expect(pressKey(menu, "ArrowDown")).toBe("flow-option-night");
    expect(pressKey(menu, "Home")).toBe("flow-option-order");
    // The same letter goes on to the next that starts with it.
    expect(pressKey(menu, "s")).toBe("flow-option-look");

    pressKey(menu, "Escape");
    expect(isOpen()).toBe("false");
    expect(pickedIn(menu)).toBe("order");

    expect(pressKey(menu, "n")).toBe("flow-option-night");
    pressKey(menu, "Enter");
    expect(isOpen()).toBe("false");
    expect(location.hash).toBe("#flow/night");
    expect(pickedIn(menu)).toBe("night");
  });

  it.each([
    { header: "", room: "400px" },
    { header: "96px", room: "304px" },
  ])(
    "opens the menu upwards below an app's header, $header",
    ({ header, room }) => {
      vi.stubGlobal("innerHeight", 500);
      const { style } = document.documentElement;
      style.setProperty("scroll-padding-top", header);
      const button = find("#flows");
      button.getBoundingClientRect = () => new DOMRect(0, 400, 300, 40);
      press("#flows");
      const field = find("[data-opens]");
      expect(field.getAttribute("data-opens")).toBe("above");
      expect(field.getAttribute("style")).toBe(`--flow-menu-room: ${room};`);
      style.removeProperty("scroll-padding-top");
    }
  );

  it("finds flows and cases in every group, and says when there are none", () => {
    searchFor("orders sold");
    expect(idsOf("#found-flows button")).toEqual(["order/sold-out"]);
    press("#found-flows button");
    expect(idsOf("#cases [aria-pressed=true]")).toEqual(["sold-out"]);

    // The list of cases may be open. What was found shows all the same.
    goTo("#flow/order");
    press("#show-cases");
    searchFor("orders sold");
    press("#found-flows button");
    expect(find("#steps").closest("[data-closed]")).toBeNull();

    searchFor("night");
    expect(idsOf("#found-flows button")).toEqual(["night"]);
    searchFor("nothing holds these words");
    expect(find("#flow-count").textContent).toBe("0 found");
    searchFor("");
    expect(find("#flow-count").textContent).toBe("");
  });

  function linksIn(selector: string): [string, string | null][] {
    return [...document.querySelectorAll(`${selector} a`)].map((link) => [
      link.textContent,
      link.getAttribute("href"),
    ]);
  }

  it("finds what is no flow, and leads to it", async () => {
    searchFor("database");
    expect(linksIn("#found-flows")[0]).toEqual([
      "Store Running system",
      "#tour:2",
    ]);

    searchFor("price");
    expect(linksIn("#found-flows")).toContainEqual([
      "Price Parts",
      "#part/parts:Price",
    ]);
    await follow('#found-flows [href="#part/parts:Price"]');
    const picked = find("#catalog-parts [aria-pressed=true]");
    expect(picked.getAttribute("value")).toBe("Price");
    expect(document.activeElement).toBe(picked);
    // The words are still there, on the view it led to.
    expect(find("#codebase-search").getAttribute("value")).toBe("price");
  });

  it("finds flows from the codebase too, and a row of a table with any name", async () => {
    goTo("#codebase");
    const field = find("#codebase-search");
    expect(field.closest("[data-closed]")).toBeNull();
    goTo("#");
    searchFor("orders/[id]");
    await follow("#found-flows a");
    expect(location.hash).toBe("#part/addresses:%2Forders%2F%5Bid%5D");
    expect(document.activeElement?.textContent).toContain("/orders/[id]");
    expect(document.activeElement?.tagName).toBe("TR");

    goTo("#");
    searchFor("sold out");
    goTo("#codebase");
    expect(linksIn("#found-in-codebase")).toContainEqual([
      "It is sold out Someone orders",
      "#flow/order/sold-out",
    ]);
  });

  it("lists each box once, also those that one step of the tour adds", () => {
    for (const query of ["a shop", "sho", "browser"]) {
      searchFor(query);
      const names = linksIn("#found-flows").map(([name]) => name);
      expect(names).toEqual([...new Set(names)]);
    }
  });

  it("goes to what a link names each time, and back to where the reader was", async () => {
    const scrolled = vi.fn();
    vi.stubGlobal("scrollTo", scrolled);
    const into = vi.spyOn(Element.prototype, "scrollIntoView");
    goTo("#");
    searchFor("price");
    goTo("#codebase");
    const link = '#found-in-codebase [href="#part/parts:Price"]';
    await follow(link);
    expect(into).toHaveBeenCalledTimes(1);
    // The address is there already, and the reader has scrolled away since.
    await follow(link);
    expect(into).toHaveBeenCalledTimes(2);

    vi.stubGlobal("scrollY", 700);
    searchFor("basket");
    await follow('#found-in-codebase [href="#part/parts:Basket"]');
    expect(into).toHaveBeenCalledTimes(3);
    scrolled.mockClear();
    goTo("#part/parts:Price");
    expect(scrolled).toHaveBeenCalledWith({ top: 700 });
    expect(into).toHaveBeenCalledTimes(3);
  });

  it("goes to a workspace that a link names", () => {
    goTo("#codebase");
    goTo("#part/workspaces:packages%2Fwork");
    expect(document.activeElement?.getAttribute("data-id")).toBe(
      "packages/work"
    );
  });

  it("gives the page the address of what is picked, and keeps to a link's", () => {
    goTo("#part/parts:Price");
    press('#catalog-parts [value="Basket"]');
    expect(location.hash).toBe("#part/parts:Basket");
    goTo("#part/parts:Price");
    expect(idsOf("#catalog-parts [aria-pressed=true]")).toEqual(["Price"]);
    // One that is no more leaves the part as it is.
    goTo("#part/parts:Gone");
    expect(idsOf("#catalog-parts [aria-pressed=true]")).toEqual(["Price"]);
  });

  it("cites the documents a flow and its case tell", () => {
    goTo("#flow/order/sold-out");
    const cited = find('[data-citation="specs"]');
    expect(cited.textContent).toBe("In the specs: orders 1, 2.");
    expect(cited.querySelector("a")?.getAttribute("href")).toBe(
      "https://example.com/orders"
    );
    goTo("#flow/look");
    expect(document.querySelector('[data-citation="specs"]')).toBeNull();
  });

  it("stays on its flow when the address names none it has", () => {
    goTo("#flow/no-such-flow");
    expect(find("#flow-title").textContent).toBe("Someone orders");
  });

  it("says what each box is, on the box and in a key of the kinds there are", () => {
    goTo("#flow/order");
    expect(
      find("#system-drawing [data-id=store]").getAttribute("aria-label")
    ).toBe("Store orders Database");
    const key = find("[aria-label='Show only one kind of box']");
    expect([...key.children].map(({ textContent }) => textContent)).toEqual([
      "Browser",
      "Database",
    ]);
  });

  it("describes a box picked with the pointer or the keyboard", () => {
    expect(document.querySelector("#node-details")).toBeNull();
    press('#system-drawing [data-id="store"] rect');
    expect(find("#node-details h3").textContent).toBe("Store");

    act(() => {
      find('#system-drawing [data-id="visitor"]').dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
      );
    });
    expect(find("#node-details h3").textContent).toBe("Visitor");
    expect(find("#node-details").textContent).toContain("orders → Shop");
    expect(idsOf("#system-drawing [aria-pressed=true]")).toEqual(["visitor"]);
  });

  it("tells an engineer more of a box, under what it tells everyone", () => {
    goTo("#flow/order");
    press('#system-drawing [data-id="store"] rect');
    const [everyone, engineer] = find("#node-details").querySelectorAll("ul");
    expect(everyone?.textContent).toBe("Keeps orders.");
    expect(engineer?.parentElement?.textContent).toBe(
      "Technical detailsPostgres, in packages/work.1 job uses it."
    );
    press('#system-drawing [data-id="shop"] rect');
    expect(find("#node-details").textContent).not.toContain("Technical");
  });

  it("closes a box's details on a press elsewhere, and not on one inside them", () => {
    goTo("#flow/order");
    press('#system-drawing [data-id="store"] rect');
    press("#node-details h3");
    expect(find("#node-details h3").textContent).toBe("Store");
    press('#system-drawing [data-id="shop"] rect');
    expect(find("#node-details h3").textContent).toBe("Shop");
    press("h1");
    expect(document.querySelector("#node-details")).toBeNull();
    press('#system-drawing [data-id="shop"] rect');
    press("#system-drawing");
    expect(document.querySelector("#node-details")).toBeNull();
  });

  it("keeps a box's details while text in them is selected, and lets Tab and Escape close them from anywhere", () => {
    const send = (selector: string, event: Event) =>
      act(() => {
        find(selector).dispatchEvent(event);
      });
    const isOpen = () => document.querySelector("#node-details") !== null;
    const open = () => press('#system-drawing [data-id="shop"] rect');
    goTo("#flow/order");
    open();
    // Selected from inside to outside, which clicks what is around both.
    send("#node-details h3", new Event("pointerdown", { bubbles: true }));
    press("main");
    expect(isOpen()).toBe(true);
    send("h1", new Event("pointerdown", { bubbles: true }));
    press("h1");
    expect(isOpen()).toBe(false);

    open();
    focus("#node-details button");
    send("body", new KeyboardEvent("keyup", { key: "Tab", bubbles: true }));
    expect(isOpen()).toBe(true);
    focus("#show-sequence");
    send("body", new KeyboardEvent("keyup", { key: "Tab", bubbles: true }));
    expect(isOpen()).toBe(false);

    open();
    send(
      "body",
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
    );
    expect(isOpen()).toBe(false);
  });

  it("leads Tab from a box into its details, and back out to the box", () => {
    const store = '#system-drawing [data-id="store"]';
    const tab = ({ shiftKey }: { shiftKey: boolean }) => {
      const event = new KeyboardEvent("keydown", {
        key: "Tab",
        shiftKey,
        bubbles: true,
        cancelable: true,
      });
      act(() => {
        document.activeElement?.dispatchEvent(event);
      });
      return event.defaultPrevented;
    };
    press(`${store} rect`);
    const box = find(store);
    act(() => {
      if (box instanceof SVGElement) {
        box.focus();
      }
    });
    expect(tab({ shiftKey: false })).toBe(true);
    const [first, ...others] = document.querySelectorAll(
      "#node-details button"
    );
    expect(document.activeElement).toBe(first);
    expect(tab({ shiftKey: true })).toBe(true);
    expect(document.activeElement).toBe(box);
    // From the last one the browser goes on to what comes after the box.
    const last = others.at(-1) ?? first;
    if (last instanceof HTMLElement) {
      act(() => last.focus());
    }
    expect(tab({ shiftKey: false })).toBe(false);
    expect(document.activeElement).toBe(find(store));
    // They would be next again after the last box.
    expect(document.querySelector("#node-details")).toBeNull();
  });

  it("leaves the page where it is when only the window gets the focus back", () => {
    const scroll = vi.fn();
    vi.stubGlobal("scrollBy", scroll);
    const cover = document.createElement("div");
    cover.dataset.covers = "";
    const link = document.createElement("a");
    link.href = "#tour";
    for (const element of [cover, link]) {
      element.getBoundingClientRect = () => new DOMRect(0, 0, 100, 50);
    }
    document.body.append(cover, link);
    // Whether a focus is the keyboard's doing hangs on what the tests before this one pressed.
    vi.spyOn(link, "matches").mockReturnValue(true);
    act(() => link.focus());
    const times = scroll.mock.calls.length;
    expect(times).toBeGreaterThan(0);
    const comeTo = () =>
      act(() => {
        link.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
      });
    act(() => {
      window.dispatchEvent(new FocusEvent("blur"));
    });
    comeTo();
    expect(scroll).toHaveBeenCalledTimes(times);
    // The next time it is the keyboard's doing.
    comeTo();
    expect(scroll.mock.calls.length).toBeGreaterThan(times);
    cover.remove();
    link.remove();
  });

  it("closes a box's details with its button or Escape, back on the box", () => {
    const store = '#system-drawing [data-id="store"]';
    press(`${store} rect`);
    press("#node-details button");
    expect(document.querySelector("#node-details")).toBeNull();
    expect(document.activeElement).toBe(find(store));

    press(`${store} rect`);
    act(() => {
      find(store).dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
      );
    });
    expect(document.querySelector("#node-details")).toBeNull();
  });

  it("comes back to where a link was pressed, and opens any other part at its top", () => {
    function follow(link: Element) {
      const hash = link.getAttribute("href") ?? "";
      link.addEventListener("click", (event) => event.preventDefault());
      act(() =>
        link.dispatchEvent(
          new MouseEvent("click", { bubbles: true, cancelable: true })
        )
      );
      goTo(hash);
    }

    goTo("#flow/order");
    const link = find('[aria-label="Parts of this view"] li:nth-child(3) a');
    vi.stubGlobal("scrollY", 900);
    if (link instanceof HTMLElement) {
      link.focus();
    }
    follow(link);
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0 });
    goTo("#flow/order");
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 900 });
    // The link that the keyboard was on went out of sight, and has the focus again.
    expect(document.activeElement).toBe(link);
    goTo("#codebase");
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0 });
  });

  it("shows one part at a time, by the title's address, and comes back to it", () => {
    const tabs = '[aria-label="Parts of this view"]';
    const shown = "#system-view > section:not([data-closed])";
    expect(find(`${tabs} [aria-current]`).textContent).toBe("Flows");
    const link = find(`${tabs} li:nth-child(3) a`);
    const address = link.getAttribute("href") ?? "";
    expect(address).toMatch(/^#(?:part|diagram)\/./);
    goTo(address);
    expect(document.querySelectorAll(shown)).toHaveLength(1);
    expect(find(`${shown} h2`).textContent).toBe(link.textContent);
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0 });

    goTo("#codebase");
    expect(find("nav a").getAttribute("href")).toBe(address);
    goTo("#flow/order");
    expect(find(`${tabs} [aria-current]`).textContent).toBe("Flows");
    expect(document.querySelector(`${shown} #system-drawing`)).not.toBeNull();
  });
});

describe("the codebase", () => {
  it("traces what depends on a workspace, with an arrow for every import", () => {
    press('#workspaces-drawing [data-id="packages/work"]');
    expect(idsOf("#workspaces-drawing [data-busy]")).toContain("apps/shop");
    expect(find("#workspace-details").textContent).toContain("The jobs");
    expect(
      document.querySelectorAll("#workspaces-drawing [data-arrow]")
    ).toHaveLength(1);
  });

  it("keeps the arrow heads out of both views, since a hidden one draws none", () => {
    for (const id of ["arrow", "arrow-on"]) {
      expect(document.querySelectorAll(`#${id}`)).toHaveLength(1);
      expect(document.querySelector(`main #${id}`)).toBeNull();
    }
  });

  it("gives entries without a group no empty heading", () => {
    const headings = [...document.querySelectorAll("h1, h2, h3, h4")];
    expect(headings.filter(({ textContent }) => textContent === "")).toEqual(
      []
    );
  });

  it("lights up what an entry uses and what uses it", () => {
    press('#catalog-parts [value="Price"]');
    expect(idsOf("#catalog-parts [data-relation=used-by]")).toEqual(["Basket"]);
    press('#catalog-parts [value="Basket"]');
    expect(idsOf("#catalog-parts [data-relation=uses]")).toEqual(["Price"]);
  });
});

describe("the view", () => {
  it("says what it is built with, on every view", () => {
    for (const hash of ["#", "#tour", "#codebase"]) {
      goTo(hash);
      expect(find("footer a").getAttribute("href")).toBe(
        "https://github.com/themetalfleece/yagram"
      );
      expect(find("footer a").getAttribute("target")).toBe("_blank");
    }
  });

  it("follows the address, and comes back to the same flow, case and step", () => {
    goTo("#flow/order/sold-out");
    press('#steps [value="0"]');
    goTo("#codebase");
    expect(find("#system-view").hasAttribute("hidden")).toBe(true);
    expect(find("#codebase-view").hasAttribute("hidden")).toBe(false);
    expect(find("nav [aria-current]").getAttribute("href")).toBe("#codebase");

    const back = find("nav a").getAttribute("href") ?? "";
    expect(back).toBe("#flow/order/sold-out:1");
    goTo(back);
    expect(find("#system-view").hasAttribute("hidden")).toBe(false);
    expect(find("#step-count").textContent).toBe("Step 1 of 2");
  });

  it("gives the focus to the view that shows when what had it is hidden", () => {
    goTo("#flow/order");
    focus("#next");
    goTo("#codebase");
    expect(document.activeElement).toBe(find("#codebase-view"));
  });

  it("comes back to the first part of a map with only a codebase", () => {
    show({ ...MAP, system: undefined });
    const tabs = [...document.querySelectorAll("ul a[href^='#part/']")];
    const second = tabs[1]?.getAttribute("href") ?? "";
    goTo(second);
    const shown = "ul [aria-current=true]";
    expect(find(shown).getAttribute("href")).toBe(second);
    goTo("#");
    expect(find(shown)).toBe(tabs[0]);
  });

  it("needs no way between views when the map has one", () => {
    show({ ...MAP, codebase: [] });
    goTo("#codebase");
    expect(find("#system-view").hasAttribute("hidden")).toBe(false);

    show({ ...MAP, system: undefined });
    expect(document.querySelector("nav[aria-label=Views]")).toBeNull();
    expect(document.querySelector("#system-drawing")).toBeNull();
    expect(find("#codebase-view").hasAttribute("hidden")).toBe(false);
  });

  it("is made of the components a map gives in place of its own", () => {
    act(() =>
      root.render(<MapPage map={MAP} components={{ Surface: Card }} />)
    );
    expect(document.querySelector("[data-theirs] #flow-title")).not.toBeNull();
    expect(document.querySelector("#next")).not.toBeNull();
  });
});

describe("the guided tour of arrows that share a signal", () => {
  it("lights the ones a step brings, and not the one that was there", () => {
    const [ask, answer, ...rest] = EXAMPLE_SYSTEM.connections;
    if (ask === undefined || answer === undefined) {
      throw new Error("The example has too few arrows.");
    }
    const { map } = describeMap({
      config: {
        ...EXAMPLE_CONFIG,
        system: {
          ...EXAMPLE_SYSTEM,
          tour: undefined,
          connections: [ask, answer, ...rest].map((arrow) => ({
            ...arrow,
            signal: "same",
          })),
        },
      },
      repository: exampleRepository(),
    });
    if (map.system === undefined) {
      throw new Error("The example has no system.");
    }
    const { system } = map;
    const steps = stepsOf(system);
    const stepIndex = steps.findIndex(({ adds }) => adds.includes("store"));
    const signals = steps
      .slice(stepIndex, stepIndex + 1)
      .flatMap(signalsOfStep);
    const { connections } = drawingAt({ system, stepIndex });
    expect(connections).toHaveLength(3);
    expect(
      nodesOfSteps({ connections, steps: [{ text: "", signals }] })
    ).toEqual(new Set(["shop", "store"]));
  });
});

describe("the guided tour", () => {
  function boxes() {
    return idsOf("#tour-drawing [data-id]");
  }

  it("adds a few parts at a time, and marks the new ones", () => {
    goTo("#tour");
    expect(boxes()).toEqual(["visitor", "shop"]);
    expect(document.querySelectorAll("#tour-drawing [data-arrow]").length).toBe(
      1
    );
    press("#tour-next");
    expect(boxes()).toEqual(["visitor", "shop", "store"]);
    expect(idsOf("#tour-drawing [data-busy]")).toEqual(["store"]);
    expect(find("#tour-title").textContent).toBe("It remembers");
    expect(location.hash).toBe("#tour:2");
    press("#tour-back");
    expect(boxes()).toEqual(["visitor", "shop"]);
  });

  it("goes straight to the whole system, and on to the flows", () => {
    goTo("#tour");
    press("#tour-all");
    expect(boxes()).toEqual(["visitor", "shop", "store"]);
    expect(idsOf("#tour-drawing [data-busy]")).toEqual([]);
    expect(document.querySelectorAll("#tour-drawing [data-arrow]").length).toBe(
      3
    );
    expect(find("#tour-all").getAttribute("aria-disabled")).toBe("true");
    expect(find("#tour-flow a").getAttribute("href")).toBe("#flow/order");
  });

  it("opens at a step, leads to its flow, and is where it was on the way back", () => {
    goTo("#tour:3");
    expect(find("#tour-title").textContent).toBe("It answers");
    expect(find("#tour-flow a").getAttribute("href")).toBe(
      "#flow/order/sold-out"
    );
    goTo("#flow/order/sold-out");
    expect(document.querySelector("#tour-drawing")).toBeNull();
    expect(
      find('nav[aria-label="Parts of this view"] a').getAttribute("href")
    ).toBe("#tour:3");
  });

  it("closes what tells of a box when the next step comes", () => {
    goTo("#tour");
    press('#tour-drawing [data-id="shop"]');
    expect(document.querySelector("#tour-node-details")).not.toBeNull();
    press("#tour-next");
    expect(document.querySelector("#tour-node-details")).toBeNull();
  });
});

describe("the address of a step", () => {
  it("follows the step, and opens it", () => {
    press("#next");
    expect(location.hash).toBe("#flow/order:2");
    press("#back");
    expect(location.hash).toBe("#flow/order");

    goTo("#flow/order/sold-out:1");
    expect(find("#step-count").textContent).toBe("Step 1 of 2");
    goTo("#flow/order:3");
    expect(find("#step-count").textContent).toBe("Step 3 of 3");
  });

  it("opens the flow for a step it does not have", () => {
    for (const step of ["9", "0", "two", ""]) {
      goTo("#flow/look");
      goTo(`#flow/order:${step}`);
      expect(find("#step-count").textContent).toBe("Step 1 of 3");
    }
  });
});

describe("a diagram", () => {
  it("lights up the pressed step, and its address leads to it", () => {
    goTo("#codebase");
    goTo("#diagram/states");
    expect(find("#system-view").hasAttribute("hidden")).toBe(false);
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0 });
    expect(idsOf("#states-drawing [data-busy]")).toEqual(["open", "paid"]);
    press('#states-steps [value="1"]');
    expect(idsOf("#states-drawing [data-busy]")).toEqual(["sent"]);
    press('#states-drawing [data-id="open"]');
    expect(find("#states-node-details figcaption").textContent).toBe(
      `${STATUS_FILE}:1`
    );
  });

  it("shows a flow as a sequence, on the same step", () => {
    press("#show-sequence");
    expect(document.querySelector("#system-drawing")).toBeNull();
    const actors = [...document.querySelectorAll("[data-actor]")];
    expect(actors.map((actor) => actor.getAttribute("data-actor"))).toEqual([
      "visitor",
      "shop",
      "store",
    ]);
    press('#system-sequence [data-step="1"]');
    expect(find("#step-count").textContent).toBe("Step 2 of 3");
    expect(location.hash).toBe("#flow/order:2");
    press("#next");
    expect(
      find("#system-sequence [aria-pressed=true]").getAttribute("data-step")
    ).toBe("2");
    expect(
      find('#system-sequence [data-step="1"]').getAttribute("aria-label")
    ).toMatch(/, (?:from .+ to .+|by .+)$/);
  });
});

describe("asking", () => {
  const LIVE = { token: "secret", agent: "someone" };
  const [STEPS] = EXAMPLE_ANSWER.panels;

  /** Shows the map as a served page has it. */
  function serve(live: PageMap["live"] = LIVE) {
    act(() => root.unmount());
    root = createRoot(find("#root"));
    show({ ...MAP, live });
  }

  /** Loads the page again, which ends it at once: nothing of it is taken down first. */
  function load({
    live = LIVE,
    title = document.title,
  }: {
    live?: PageMap["live"];
    title?: string;
  } = {}) {
    dispatchEvent(new Event("pagehide"));
    const kept = { ...sessionStorage };
    act(() => root.unmount());
    for (const [key, value] of Object.entries(kept)) {
      sessionStorage.setItem(key, value);
    }
    document.title = title;
    root = createRoot(find("#root"));
    show({ ...MAP, live });
  }

  /** What the server says of a question: each of these lines. */
  function answerLines(...lines: unknown[]) {
    const fetched = vi.fn(
      async (_path: string, _init: RequestInit) =>
        new Response(lines.map((line) => `${JSON.stringify(line)}\n`).join(""))
    );
    vi.stubGlobal("fetch", fetched);
    return fetched;
  }

  function described(change: Partial<AnswerDraft>) {
    const repository = exampleRepository();
    const { map, items } = describeMap({ config: EXAMPLE_CONFIG, repository });
    const draft = { ...EXAMPLE_ANSWER, ...change };
    const system = EXAMPLE_CONFIG.system;
    return describeAnswer({ draft, system, map, repository, items });
  }

  function type(text: string) {
    const field = find("#question");
    const setValue = Object.getOwnPropertyDescriptor(
      field.tagName === "TEXTAREA"
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype,
      "value"
    )?.set;
    act(() => {
      setValue?.call(find("#question"), text);
      find("#question").dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  /** Asks, and waits for what comes of it. */
  async function askFor(text: string) {
    type(text);
    await act(async () => {
      find("form").dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true })
      );
    });
    await vi.waitFor(() => expect(document.querySelector("#stop")).toBeNull());
    // jsdom sends this later than the page needs it.
    act(() => dispatchEvent(new HashChangeEvent("hashchange")));
  }

  /** Has a question answered with this. */
  async function getAnswer(change: Partial<AnswerDraft>) {
    const fetched = answerLines({ answer: described(change), isStale: false });
    await askFor("Why is it refused?");
    const body: unknown = JSON.parse(String(fetched.mock.calls[0]?.[1].body));
    return body;
  }

  it("is only there on a served page, and says how to have it without an agent", () => {
    expect(document.querySelector("#question")).toBeNull();
    serve();
    expect(document.querySelector("#question")).not.toBeNull();
    expect(find("nav").textContent).toBe("Running systemCodebase");
    serve({ ...LIVE, agent: undefined });
    expect(document.querySelector("#question")).toBeNull();
    expect(find("#no-agent").textContent).toContain("--agent");
  });

  it("plays an answer about a flow on the flow's own drawing", async () => {
    serve();
    goTo("#flow/order:2");
    const text = "Nobody is told.";
    const panels = STEPS === undefined ? [] : [{ ...STEPS, text }];
    expect(await getAnswer({ at: "#flow/order", panels })).toEqual({
      question: "Why is it refused?",
      at: "#flow/order:2",
    });
    expect(location.hash).toBe("#flow/order/answer-1");
    expect(find("#answer-1-conclusion").textContent).toBe("It is sold out.");
    expect(find("[data-answer] h4").textContent).toBe("What happens");
    expect(find("[data-answer]").textContent).toContain(text);
    expect(find("#answer-1-flows a").getAttribute("href")).toBe(
      "#flow/order/sold-out"
    );
    expect(document.activeElement).toBe(find("[data-answer]"));
    expect(find("#step-count").textContent).toBe("Step 1 of 2");
    press("#next");
    expect(idsOf("#system-drawing [data-busy]")).toEqual(["store"]);

    press("#close-answer-1");
    expect(location.hash).toBe("#flow/order");
    act(() => dispatchEvent(new HashChangeEvent("hashchange")));
    expect(document.querySelector("[data-answer]")).toBeNull();
    expect(find("#step-count").textContent).toContain("of 3");
  });

  it("says which step a second question is about, also on an answer's own way", async () => {
    serve();
    goTo("#flow/order:2");
    await getAnswer({ at: "#flow/order", panels: [] });
    goTo("#flow/order:3");
    const panels = STEPS === undefined ? [] : [STEPS];
    expect(await getAnswer({ at: "#flow/order", panels })).toMatchObject({
      at: "#flow/order:3",
    });
    expect(location.hash).toBe("#flow/order/answer-2");
    press("#next");
    expect(await getAnswer({ at: "#flow/order", panels })).toMatchObject({
      at: "#flow/order/answer-2:2",
    });
  });

  it("scrolls the text beside a drawing back to an answer that has come", async () => {
    serve();
    goTo("#flow/order:3");
    const frame = find("[data-list]");
    vi.spyOn(frame, "scrollHeight", "get").mockReturnValue(900);
    vi.spyOn(frame, "clientHeight", "get").mockReturnValue(500);
    frame.getBoundingClientRect = () => new DOMRect(0, 350, 400, 500);
    const scrollBy = vi.fn();
    frame.scrollBy = scrollBy;
    const { getBoundingClientRect } = Element.prototype;
    // The browser keeps the steps in place, so the answer goes in above what shows of them.
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        return this.matches("[data-answer]")
          ? new DOMRect(0, 90, 400, 160)
          : getBoundingClientRect.call(this);
      }
    );
    await getAnswer({ at: "#flow/order", panels: [] });
    expect(scrollBy).toHaveBeenCalledWith({ top: 90 - 350 });
  });

  it("stays at an answer that has come, also where another one plays on the flow", async () => {
    serve();
    goTo("#flow/order");
    const panels = STEPS === undefined ? [] : [STEPS];
    await getAnswer({ at: "#flow/order", panels });
    goTo("#flow/order:3");
    const frame = find("[data-list]");
    vi.spyOn(frame, "scrollHeight", "get").mockReturnValue(900);
    vi.spyOn(frame, "clientHeight", "get").mockReturnValue(500);
    frame.getBoundingClientRect = () => new DOMRect(0, 350, 400, 500);
    const scrollBy = vi.fn();
    frame.scrollBy = scrollBy;
    const { getBoundingClientRect } = Element.prototype;
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        if (this.matches("[data-answer]")) {
          return new DOMRect(0, 90, 400, 160);
        }
        return this.matches('[aria-pressed="true"]')
          ? new DOMRect(0, 900, 400, 60)
          : getBoundingClientRect.call(this);
      }
    );
    await getAnswer({ at: "#flow/order", panels: [] });
    expect(scrollBy.mock.lastCall).toEqual([{ top: 90 - 350 }]);
  });

  it("shows the steps again in place of the cases when it goes on", () => {
    serve();
    goTo("#flow/order");
    press("#show-cases");
    expect(find("#steps").closest("[data-closed]")).not.toBeNull();
    press("#next");
    expect(find("#steps").closest("[data-closed]")).toBeNull();
  });

  it("opens a flow at the answer on it, asked from elsewhere, also where effects run twice", async () => {
    serve();
    goTo("#flow/look");
    const { prototype } = Element;
    vi.spyOn(prototype, "scrollHeight", "get").mockReturnValue(900);
    vi.spyOn(prototype, "clientHeight", "get").mockReturnValue(500);
    const scrollBy = vi.fn();
    prototype.scrollBy = scrollBy;
    const { getBoundingClientRect } = prototype;
    vi.spyOn(prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element
    ) {
      if (this.matches("[data-list]")) {
        return new DOMRect(0, 350, 400, 500);
      }
      if (this.matches("[data-list] > *")) {
        const isAnswer = this.querySelector("[data-answer]") !== null;
        return isAnswer || this.matches("[data-answer]")
          ? new DOMRect(0, 350, 400, 400)
          : new DOMRect(0, 760, 400, 600);
      }
      return getBoundingClientRect.call(this);
    });
    const panels = STEPS === undefined ? [] : [STEPS];
    await getAnswer({ at: "#flow/order", panels });
    expect(location.hash).toBe("#flow/order/answer-1");
    const down = scrollBy.mock.calls.filter(([{ top = 0 }]) => top > 0);
    expect(down).toEqual([]);
  });

  it("stays at an answer that opens a flow at a later step", async () => {
    serve();
    goTo("#flow/look");
    const { prototype } = Element;
    vi.spyOn(prototype, "scrollHeight", "get").mockReturnValue(900);
    vi.spyOn(prototype, "clientHeight", "get").mockReturnValue(500);
    const scrollBy = vi.fn();
    prototype.scrollBy = scrollBy;
    const { getBoundingClientRect } = prototype;
    vi.spyOn(prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element
    ) {
      if (this.matches("[data-list]")) {
        return new DOMRect(0, 350, 400, 500);
      }
      if (this.matches("[data-answer]")) {
        return new DOMRect(0, 90, 400, 160);
      }
      return this.matches('[aria-pressed="true"]')
        ? new DOMRect(0, 900, 400, 60)
        : getBoundingClientRect.call(this);
    });
    await getAnswer({ at: "#flow/order/sold-out", panels: [] });
    expect(location.hash).toContain("#flow/order/sold-out");
    expect(find("#step-count").textContent).not.toContain("Step 1 ");
    expect(document.activeElement).toBe(find("[data-answer]"));
    expect(scrollBy.mock.lastCall).toEqual([{ top: 90 - 350 }]);
  });

  it("shows the first step too where a long title fills the list", () => {
    serve();
    goTo("#flow/look");
    const { prototype } = Element;
    vi.spyOn(prototype, "scrollHeight", "get").mockReturnValue(900);
    vi.spyOn(prototype, "clientHeight", "get").mockReturnValue(200);
    const scrollBy = vi.fn();
    prototype.scrollBy = scrollBy;
    const { getBoundingClientRect } = prototype;
    vi.spyOn(prototype, "getBoundingClientRect").mockImplementation(function (
      this: Element
    ) {
      if (this.matches("[data-list]")) {
        return new DOMRect(0, 350, 400, 200);
      }
      if (this.matches("[data-list] > *")) {
        return new DOMRect(0, 350, 400, 900);
      }
      return this.matches('[aria-pressed="true"]')
        ? new DOMRect(0, 540, 400, 100)
        : getBoundingClientRect.call(this);
    });
    goTo("#flow/order");
    expect(scrollBy.mock.lastCall).toEqual([{ top: 540 + 100 - 350 - 200 }]);
  });

  it("goes back to the first step, and not to the answer over it", async () => {
    serve();
    await getAnswer({ at: "#flow/order", panels: [] });
    goTo("#flow/order:2");
    const frame = find("[data-list]");
    vi.spyOn(frame, "scrollHeight", "get").mockReturnValue(900);
    vi.spyOn(frame, "clientHeight", "get").mockReturnValue(500);
    frame.getBoundingClientRect = () => new DOMRect(0, 350, 400, 500);
    const player = [...frame.children].find((part) =>
      part.contains(find("#steps"))
    );
    if (player !== undefined) {
      player.getBoundingClientRect = () => new DOMRect(0, 200, 400, 300);
    }
    find("#steps li button").getBoundingClientRect = () =>
      new DOMRect(0, 400, 400, 60);
    const scrollBy = vi.fn();
    frame.scrollBy = scrollBy;
    press("#back");
    expect(scrollBy.mock.lastCall).toEqual([{ top: 200 - 350 }]);
  });

  it("gives no number of a closed answer again after the page is loaded", async () => {
    serve();
    await getAnswer({ at: undefined });
    press("#close-answer-1");
    serve();
    await getAnswer({ at: undefined });
    expect(location.hash).toBe("#answer/2");
  });

  it("adds an answer to the page it is about, and takes the reader there", async () => {
    serve();
    await getAnswer({ at: "#diagram/states" });
    expect(location.hash).toBe("#diagram/states");
    expect(find("[data-answer] h2").textContent).toBe(
      "Why is an order refused?"
    );
    expect(idsOf("#answer-1-panel-1-drawing [data-busy]")).toEqual([
      "visitor",
      "shop",
    ]);
    expect(document.querySelector("#states-drawing")).not.toBeNull();
    goTo("#flow/order");
    expect(document.querySelector("[data-answer]")).toBeNull();
  });

  it("adds a conclusion alone to the tour", async () => {
    serve();
    goTo("#tour");
    await getAnswer({ at: "#tour", panels: [] });
    expect(find("#answer-1-conclusion").textContent).toBe("It is sold out.");
    expect(document.querySelectorAll("[data-answer]")).toHaveLength(1);
    expect(document.querySelector("#tour-drawing")).not.toBeNull();
  });

  it("stays on the step of the tour that was asked about", async () => {
    serve();
    goTo("#tour:2");
    await getAnswer({ at: "#tour", panels: [] });
    expect(location.hash).toBe("#tour:2");
    expect(document.activeElement).toBe(find("[data-answer]"));
  });

  it("keeps what is typed, and the focus, when the page is loaded again", () => {
    serve();
    focus("#question");
    type("And then");
    load();
    expect(find("#question").getAttribute("value")).toBe("And then");
    expect(document.activeElement).toBe(find("#question"));
  });

  it("keeps the focus on an answer when the page is loaded again", async () => {
    serve();
    goTo("#tour");
    await getAnswer({ at: "#tour", panels: [] });
    load();
    expect(document.activeElement).toBe(find("[data-answer]"));
  });

  it("keeps what is typed when the server starts again, and not for another map", () => {
    document.title = "One";
    serve();
    type("And then");
    load({ live: { ...LIVE, token: "another" } });
    expect(find("#question").getAttribute("value")).toBe("And then");
    load({ live: { ...LIVE, token: "a third" }, title: "Two" });
    expect(find("#question").getAttribute("value")).toBe("");
  });

  it("goes on while the browser translates the page", async () => {
    /** What Chrome puts in place of each text that is not code. */
    function translate() {
      const walker = document.createTreeWalker(
        find("body"),
        NodeFilter.SHOW_TEXT
      );
      const texts: Text[] = [];
      while (walker.nextNode() !== null) {
        if (walker.currentNode instanceof Text) {
          texts.push(walker.currentNode);
        }
      }
      for (const text of texts) {
        if (text.parentElement?.closest("svg, code, font") === null) {
          const font = document.createElement("font");
          font.textContent = text.data;
          text.replaceWith(font);
        }
      }
    }
    serve();
    /** All that is said, which has to be the same as without that. */
    async function readAll({ isTranslated }: { isTranslated: boolean }) {
      const said: string[] = [];
      function note() {
        said.push(find("body").textContent);
        if (isTranslated) {
          translate();
        }
      }
      // Or it opens at the entry that was picked last.
      goTo("#");
      load({ live: { ...LIVE, token: String(isTranslated) } });
      for (const address of ["#flow/order", "#tour", "#codebase"]) {
        goTo(address);
        note();
        const count = document.querySelectorAll("main:not([hidden]) button");
        for (let index = 0; index < count.length; index += 1) {
          const buttons = document.querySelectorAll<HTMLElement>(
            "main:not([hidden]) button"
          );
          act(() => buttons[index]?.click());
          note();
        }
      }
      return said;
    }
    const plain = await readAll({ isTranslated: false });
    expect(plain.length).toBeGreaterThan(20);
    expect(await readAll({ isTranslated: true })).toEqual(plain);
  });

  it("keeps what is typed when another map takes its place at once", () => {
    function showAt(route: string) {
      act(() =>
        root.render(<MapPage key={route} map={{ ...MAP, live: LIVE }} />)
      );
    }
    showAt("one");
    focus("#question");
    type("And then");
    showAt("two");
    expect(find("#question").getAttribute("value")).toBe("And then");
    // It was left for something else on the page, which has the focus now.
    expect(document.activeElement).not.toBe(find("#question"));
    type("");
    showAt("one");
    expect(find("#question").getAttribute("value")).toBe("");
  });

  it("has no link to an answer that has been closed", async () => {
    serve();
    goTo("#flow/order");
    let finish: (response: Response) => void = () => undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            finish = resolve;
          })
      )
    );
    type("Why?");
    press("#ask");
    focus("#flows");
    const answer = described({ at: "#flow/order", panels: [] });
    const line = JSON.stringify({ answer, isStale: false });
    await act(async () => finish(new Response(`${line}\n`)));
    await vi.waitFor(() => find("[role=status] a"));
    press("#close-answer-1");
    expect(document.querySelector("[role=status] a")).toBeNull();
  });

  it("goes back to a step there is when a changed answer has fewer", async () => {
    serve();
    const [panel] = EXAMPLE_ANSWER.panels ?? [];
    await getAnswer({ panels: panel === undefined ? [] : [panel] });
    const steps = panel?.steps ?? [];
    expect(steps.length).toBeGreaterThan(1);
    for (const _ of steps.slice(1)) {
      press("[data-answer] [id$=next]");
    }
    const shorter = { title: "", ...panel, steps: steps.slice(0, 1) };
    await getAnswer({ panels: [shorter], isChange: true });
    expect(find("[data-answer] [id$=step-count]").textContent).toBe(
      "Step 1 of 1"
    );
  });

  it("gives any other answer a page, which lasts as long as the tab", async () => {
    serve();
    goTo("#flow/order:3");
    await getAnswer({});
    expect(location.hash).toBe("#answer/1");
    expect(find("li a[href='#answer/1']").getAttribute("aria-current")).toBe(
      "true"
    );
    expect(find("#system-view [data-answer]").textContent).toContain(
      "reads the letter"
    );
    serve();
    expect(find("#answer-1-conclusion").textContent).toBe("It is sold out.");
    press("#close-answer-1");
    expect(location.hash).toBe("#flow/order:3");
    act(() => dispatchEvent(new HashChangeEvent("hashchange")));
    expect(document.querySelector("li a[href='#answer/1']")).toBeNull();
    expect(find("#step-count").textContent).toBe("Step 3 of 3");
  });

  it("has a change take the place of the answer, and anything else stand beside it", async () => {
    serve();
    await getAnswer({});
    const change = { conclusion: "More.", isChange: true };
    expect(await getAnswer(change)).toMatchObject({
      at: "#answer/1",
      current: { conclusion: EXAMPLE_ANSWER.conclusion },
    });
    expect(location.hash).toBe("#answer/1");
    expect(find("#answer-1-conclusion").textContent).toBe("More.");
    await getAnswer({ conclusion: "Else." });
    expect(location.hash).toBe("#answer/2");
    expect(document.querySelectorAll("li a[href^='#answer/']")).toHaveLength(2);
  });

  it("follows up on an answer, under it, with what was asked before", async () => {
    serve();
    await getAnswer({});
    goTo("#codebase");
    goTo("#answer/1");
    press("#follow-answer-1");
    expect(document.activeElement).toBe(find("#question"));
    expect(find("#followed").textContent).toContain(EXAMPLE_ANSWER.question);
    expect(await getAnswer({ question: "And then?" })).toMatchObject({
      at: "#answer/1",
      current: { conclusion: EXAMPLE_ANSWER.conclusion },
      thread: [],
    });
    expect(location.hash).toBe("#answer/1");
    expect(document.querySelector("#followed")).toBeNull();
    const shown = () =>
      [...document.querySelectorAll<HTMLElement>("[data-answer]")].map(
        ({ dataset }) => dataset.answer
      );
    expect(shown()).toEqual(["1", "2"]);
    expect(document.querySelectorAll("li a[href^='#answer/']")).toHaveLength(1);
    expect(document.activeElement).toBe(find("[data-answer='2']"));

    press("#follow-answer-2");
    expect(await getAnswer({ question: "And after?" })).toMatchObject({
      thread: [
        {
          question: EXAMPLE_ANSWER.question,
          conclusion: EXAMPLE_ANSWER.conclusion,
        },
      ],
    });
    // One without what it followed moves up, and the last ones left have a page still.
    press("#close-answer-2");
    expect(shown()).toEqual(["1", "3"]);
    expect(find("#answer-3-follows").textContent).toContain(
      EXAMPLE_ANSWER.question
    );
    press("#close-answer-1");
    act(() => dispatchEvent(new HashChangeEvent("hashchange")));
    goTo("#answer/3");
    expect(shown()).toEqual(["3"]);
  });

  it("keeps an answer whose first one was closed while the agent worked", async () => {
    serve();
    await getAnswer({});
    press("#follow-answer-1");
    let arrive: (response: Response) => void = () => undefined;
    const arriving = new Promise<Response>((resolve) => {
      arrive = resolve;
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(() => arriving)
    );
    type("And then?");
    press("#ask");
    press("#close-answer-1");
    const line = { answer: described({ question: "And then?" }) };
    await act(async () => {
      arrive(new Response(`${JSON.stringify(line)}\n`));
      await arriving;
    });
    // Its number is its own, so it neither follows itself nor stands for the closed one.
    await vi.waitFor(() => find("[data-answer='2']"));
    expect(document.querySelector("[data-answer='1']")).toBeNull();
    expect(document.querySelector("#answer-2-follows")).toBeNull();
  });

  it("keeps the answer that was chosen to follow up on while another was asked for", async () => {
    serve();
    await getAnswer({});
    let arrive: (response: Response) => void = () => undefined;
    const arriving = new Promise<Response>((resolve) => {
      arrive = resolve;
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(() => arriving)
    );
    type("What else?");
    press("#ask");
    press("#follow-answer-1");
    const line = { answer: described({ question: "What else?" }) };
    await act(async () => {
      arrive(new Response(`${JSON.stringify(line)}\n`));
      await arriving;
    });
    await vi.waitFor(() => expect(document.querySelector("#stop")).toBeNull());
    expect(find("#question").getAttribute("value")).toBe("");
    expect(find("#followed").textContent).toContain(EXAMPLE_ANSWER.question);
  });

  it("links an answer on another page to the one it follows up on", async () => {
    serve();
    await getAnswer({});
    press("#follow-answer-1");
    await getAnswer({ at: "#flow/order", panels: [] });
    expect(location.hash).toBe("#flow/order");
    expect(find("#answer-2-follows a").getAttribute("href")).toBe("#answer/1");
  });

  it("gives a long question a larger field, and keeps what is typed", async () => {
    serve();
    type("Why?");
    press("#resize-question");
    expect(find("#question").tagName).toBe("TEXTAREA");
    expect(find("#question").textContent).toBe("Why?");
    expect(document.activeElement).toBe(find("#question"));
    const fetched = answerLines({ answer: described({}), isStale: false });
    const enter = { key: "Enter", bubbles: true, cancelable: true };
    act(() => {
      find("#question").dispatchEvent(new KeyboardEvent("keydown", enter));
    });
    expect(fetched).not.toHaveBeenCalled();
    await act(async () => {
      find("#question").dispatchEvent(
        new KeyboardEvent("keydown", { ...enter, ctrlKey: true })
      );
    });
    expect(fetched).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => find("[data-answer]"));
    expect(find("#question").tagName).toBe("INPUT");
  });

  it("starts a new line where the caret is, and keeps words apart on a single line", () => {
    serve();
    type("One two");
    const field = find("#question");
    if (field instanceof HTMLInputElement) {
      field.setSelectionRange(3, 4);
    }
    const enter = { key: "Enter", shiftKey: true, bubbles: true };
    focus("#question");
    act(() => {
      field.dispatchEvent(new KeyboardEvent("keydown", enter));
    });
    expect(find("#question").textContent).toBe("One\ntwo");
    press("#resize-question");
    expect(find("#question").getAttribute("value")).toBe("One two");
  });

  it("says what the agent does beside a spinner, when it is pointed at", async () => {
    serve();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>(() => undefined))
    );
    type("Why?");
    press("#ask");
    const text = "Asking someone, with your own account.";
    expect(find("[role=status]").textContent).toBe(text);
    expect(find("#progress").parentElement?.textContent).not.toContain(text);
    focus("#progress");
    expect(find("#progress").parentElement?.textContent).toContain(text);
  });

  it("shows what the agent does under the question, and reads out only how far it is", async () => {
    serve();
    let send: ((event: unknown) => void) | undefined;
    const body = new ReadableStream({
      start(controller) {
        const encoder = new TextEncoder();
        send = (event) =>
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      },
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response(body)))
    );
    type("Why?");
    press("#ask");
    async function hear(event: unknown) {
      await act(async () => {
        send?.(event);
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    }
    await hear({ progress: "someone reads the code" });
    expect(find("#activity").textContent).toBe("someone reads the code");
    await hear({ activity: "someone is reading src/a.ts" });
    expect(find("#activity").textContent).toBe("someone is reading src/a.ts");
    expect(find("[role=status]").textContent).toContain("reads the code");
    expect(find("[role=status]").textContent).not.toContain("src/a.ts");
    await hear({ progress: "someone corrects the answer" });
    expect(find("#activity").textContent).toBe("someone corrects the answer");
  });

  it("introduces the map over its flows and its tour, and over no answer", async () => {
    serve();
    const { intro = "" } = MAP;
    goTo("#flow/order");
    expect(find("header").textContent).toContain(intro);
    await getAnswer({});
    expect(location.hash).toBe("#answer/1");
    expect(find("header").textContent).not.toContain(intro);
    goTo("#codebase");
    expect(find("header").textContent).not.toContain(intro);
  });

  it.each([
    ["#answer/1", "#"],
    ["#flow/order/answer-1:2", "#flow/order"],
  ])(
    "leaves %s once its answer is gone, so the next one opens",
    async (address, instead) => {
      history.replaceState(null, "", address);
      serve();
      expect(location.hash || "#").toBe(instead);
      await getAnswer({});
      expect(location.hash).toBe("#answer/1");
      expect(find("[data-answer]").textContent).toContain(
        described({}).question
      );
    }
  );

  it("does not take a reader away who has gone on reading", async () => {
    serve();
    goTo("#flow/order");
    let finish: (response: Response) => void = () => undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            finish = resolve;
          })
      )
    );
    type("Why?");
    press("#ask");
    goTo("#codebase");
    const line = JSON.stringify({ answer: described({}), isStale: false });
    await act(async () => finish(new Response(`${line}\n`)));
    await vi.waitFor(() =>
      expect(find("[role=status] a").getAttribute("href")).toBe("#answer/1")
    );
    expect(location.hash).toBe("#codebase");
  });

  it("ends a question when an app shows another of its pages, and keeps it typed", () => {
    serve();
    const fetched = vi.fn(
      (_path: string, _init: RequestInit) =>
        new Promise<Response>(() => undefined)
    );
    vi.stubGlobal("fetch", fetched);
    type("Why?");
    press("#ask");
    serve();
    expect(fetched.mock.calls[0]?.[1].signal?.aborted).toBe(true);
    expect(find("#question").getAttribute("value")).toBe("Why?");
    expect(document.querySelector("#stop")).toBeNull();
  });

  it("keeps the bar as it was while an app shows another of its pages", async () => {
    serve();
    type("One");
    serve();
    expect(find("#question").getAttribute("value")).toBe("One");
    await getAnswer({ at: "#tour", panels: [] });
    serve();
    // It was answered, so asking it again would only cost.
    expect(find("#question").getAttribute("value")).toBe("");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(`${JSON.stringify({ error: "No." })}\n`))
    );
    type("Two");
    await act(async () => press("#ask"));
    await vi.waitFor(() => expect(document.body.textContent).toContain("No."));
    serve();
    expect(find("#question").getAttribute("value")).toBe("Two");
    expect(document.body.textContent).toContain("No.");
  });

  it("keeps what is typed meanwhile, and is not stopped by a double click", async () => {
    serve();
    let finish: (response: Response) => void = () => undefined;
    const fetched = vi.fn(
      (_path: string, _init: RequestInit) =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        })
    );
    vi.stubGlobal("fetch", fetched);
    type("Why?");
    press("#ask");
    act(() => {
      find("#stop").dispatchEvent(
        new MouseEvent("click", { bubbles: true, detail: 2 })
      );
    });
    expect(fetched.mock.calls[0]?.[1].signal?.aborted).toBe(false);
    type("And then?");
    const line = JSON.stringify({ answer: described({}), isStale: false });
    await act(async () => finish(new Response(`${line}\n`)));
    await vi.waitFor(() => expect(document.querySelector("#stop")).toBeNull());
    expect(find("#question").getAttribute("value")).toBe("And then?");
  });

  it("is loaded again when the map changed meanwhile, and still says why the question failed", async () => {
    serve();
    const reload = vi.fn();
    vi.stubGlobal("location", { pathname: "/", hash: "#", reload });
    const reply = JSON.stringify({ error: "No.", isStale: true });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(`${reply}\n`))
    );
    type("Why?");
    await act(async () => press("#ask"));
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    load();
    expect(find("#question").getAttribute("value")).toBe("Why?");
    expect(document.body.textContent).toContain("No.");
  });

  it("does not ask again when Stop is pressed twice", async () => {
    serve();
    const fetched = vi.fn(
      (_path: string, { signal }: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          signal?.addEventListener("abort", () => reject(signal.reason));
        })
    );
    vi.stubGlobal("fetch", fetched);
    type("Why?");
    press("#ask");
    await act(async () => press("#stop"));
    act(() => {
      find("#ask").dispatchEvent(
        new MouseEvent("click", { bubbles: true, detail: 2 })
      );
    });
    expect(fetched).toHaveBeenCalledTimes(1);
  });

  it("leaves the focus to a reader who types on, and links to the answer", async () => {
    serve();
    goTo("#flow/order");
    let finish: (response: Response) => void = () => undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            finish = resolve;
          })
      )
    );
    type("Why?");
    press("#ask");
    focus("#question");
    type("And then?");
    const answer = described({ at: "#flow/order", panels: [] });
    const line = JSON.stringify({ answer, isStale: false });
    await act(async () => finish(new Response(`${line}\n`)));
    await vi.waitFor(() => find("[role=status] a"));
    expect(document.activeElement).toBe(find("#question"));
    await follow("[role=status] a");
    expect(document.activeElement).toBe(find("[data-answer]"));
    expect(document.querySelector("[role=status] a")).toBeNull();
  });

  it("drops the link to an answer the reader has come to another way", async () => {
    serve();
    goTo("#flow/order");
    let finish: (response: Response) => void = () => undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            finish = resolve;
          })
      )
    );
    type("Why?");
    press("#ask");
    goTo("#codebase");
    const answer = described({ at: "#flow/order", panels: [] });
    const line = JSON.stringify({ answer, isStale: false });
    await act(async () => finish(new Response(`${line}\n`)));
    await vi.waitFor(() => find("[role=status] a"));
    focus("#flows");
    goTo("#flow/order");
    expect(document.querySelector("[role=status] a")).toBeNull();
    expect(document.activeElement?.closest("[data-answer]")).toBeFalsy();
  });

  it("gives an answer the focus once the reader comes to it", async () => {
    serve();
    goTo("#flow/order");
    let finish: (response: Response) => void = () => undefined;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            finish = resolve;
          })
      )
    );
    type("Why?");
    press("#ask");
    goTo("#codebase");
    const answer = described({ at: "#flow/order", panels: [] });
    const line = JSON.stringify({ answer, isStale: false });
    await act(async () => finish(new Response(`${line}\n`)));
    await vi.waitFor(() => find("[role=status] a"));
    expect(document.activeElement?.closest("[data-answer]")).toBeFalsy();
    await follow("[role=status] a");
    expect(document.activeElement).toBe(find("[data-answer]"));
    press("#close-answer-1");
    expect(document.activeElement).toBe(find("#system-view"));
  });

  it("says what in an answer differs from the code", async () => {
    serve();
    await getAnswer({
      panels: [{ title: "One", steps: [{ text: "A.", boxes: ["lost"] }] }],
    });
    expect(find("#answer-1-problems").textContent).toContain("lost");
  });

  it("sends the question with the token, and says what went wrong", async () => {
    serve();
    const fetched = answerLines(
      { progress: "Reading" },
      { error: "It gave up." }
    );
    await askFor("What if?");
    expect(find("[role=alert]").textContent).toBe("It gave up.");
    press("#dismiss-problem");
    expect(document.querySelector("[role=alert]")).toBeNull();
    expect(fetched.mock.calls[0]?.[1].headers).toMatchObject({
      "x-yagram-token": "secret",
    });
  });

  it("says in its own words that the connection was lost", async () => {
    serve();
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.reject(new TypeError("Error in input stream")))
    );
    await askFor("What if?");
    expect(find("[role=alert]").textContent).toContain(
      "The connection to the server was lost."
    );
  });
});

describe("the changes", () => {
  it("marks the drawing and lists each fact before and after", () => {
    const base = { name: "main", revision: "0123456789" };
    const [first, ...others] = EXAMPLE_SYSTEM.connections;
    if (first === undefined) {
      throw new Error("The example has arrows");
    }
    const label = { text: "wishes", x: 200, y: 70 };
    const after = describeMap({
      config: {
        ...EXAMPLE_CONFIG,
        system: {
          ...EXAMPLE_SYSTEM,
          connections: [{ ...first, label }, ...others],
        },
      },
      repository: exampleRepository({
        [ROUTE_FILE]: "export default function Page() { return 1; }",
      }),
    });
    const before = describeMap({
      config: EXAMPLE_CONFIG,
      repository: exampleRepository(),
    });
    show({ ...after.map, changes: compareMaps({ base, before, after }) });
    goTo("#changes");
    expect(find("#compared").textContent).toContain("main (0123456)");
    expect(
      document.querySelectorAll("#changes-drawing [data-change=changed]")
    ).toHaveLength(1);
    expect(find('[data-changes="Arrows"] del').textContent).toBe("orders");
    expect(find('[data-changes="Arrows"] ins').textContent).toBe("wishes");
    expect(find("#reread a").getAttribute("href")).toBe("#flow/order");
  });

  it("plays a workflow as it was and as it is, at an address of its own", async () => {
    const base = { name: "main", revision: "0123456789" };
    const repository = exampleRepository({
      [ROUTE_FILE]: "export default function Page() { return 1; }",
    });
    const before = {
      ...describeMap({
        config: EXAMPLE_CONFIG,
        repository: exampleRepository(),
      }),
      repository: exampleRepository(),
    };
    const after = {
      ...describeMap({ config: EXAMPLE_CONFIG, repository }),
      repository,
    };
    const signals = [EXAMPLE_SYSTEM.connections[0]?.signal ?? ""];
    const kept = {
      text: "Somebody opens it.",
      signals,
      code: { file: ROUTE_FILE, from: "function Page()" },
    };
    const story = await describeStory({
      told: {
        story: {
          summary: "Pages say one.",
          flows: [
            {
              id: "page",
              title: "The page",
              before: { steps: [kept, { text: "It is empty.", signals }] },
              after: { steps: [kept, { text: "It says one.", signals }] },
            },
          ],
        },
      },
      before,
      after,
    });
    const structure = structureChanges({
      before: before.repository,
      after: repository,
      files: [{ path: STATUS_FILE, was: undefined, change: "added" }],
      isLeftOut: () => false,
    });
    show({
      ...after.map,
      changes: { ...compareMaps({ base, before, after }), story, structure },
    });
    goTo("#changes/page");
    expect(find("#story-summary").textContent).toBe("Pages say one.");
    expect(find("[data-workflow=page] h3").hasAttribute("data-sought")).toBe(
      true
    );
    expect(find("#workflow-page-now-steps").textContent).toContain(
      "2. New: It says one."
    );
    expect(find("#workflow-page-now-steps").textContent).toContain(
      "1. Somebody opens it."
    );
    press("[data-workflow=page] [aria-label='Which version'] button");
    expect(find("#workflow-page-before-steps").textContent).toContain(
      "2. Removed: It is empty."
    );
    expect(
      document.querySelectorAll("#structure-drawing [data-change=added]")
    ).toHaveLength(1);
  });
});
