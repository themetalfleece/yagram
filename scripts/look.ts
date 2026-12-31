/**
 * Opens every page of every map in this repository in a browser, and one that marks what a branch
 * changes, and says what looks wrong: text that leaves its box or its drawing or lies on other text,
 * a word cut in two, a tab or a box at work out of sight, a page wider than the window, a drawing that
 * moves when a box is pressed, an error in the console, and what axe finds. `yagram check` compares a map with
 * its code, and sees none of it.
 */
import { execFile, execFileSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { type Browser, chromium, type Page } from "playwright-core";
import { z } from "zod";
import { writeLargeMap } from "./large-map.ts";

const start = promisify(execFile);

const ROOT = resolve(import.meta.dirname, "..");
const MAPS = [
  "docs/system-map",
  "examples/shop/docs/system-map",
  "examples/rust-service/docs/system-map",
  "examples/python-service/docs/system-map",
];
const LOOKS = [
  { width: 1440, height: 900, colorScheme: "light" },
  { width: 1440, height: 900, colorScheme: "dark" },
  { width: 1280, height: 720, colorScheme: "light" },
  { width: 1366, height: 650, colorScheme: "light" },
  { width: 700, height: 900, colorScheme: "light" },
  { width: 390, height: 844, colorScheme: "light" },
  { width: 390, height: 844, colorScheme: "dark" },
  { width: 320, height: 640, colorScheme: "light" },
] as const;

/** The map whose earlier version is made up here, so that something of every kind has changed. */
const CHANGED = "examples/python-service";
const EARLIER = [
  // Gone since: a box, and the arrow to it.
  [
    "    nodes: {",
    '    nodes: { mail: { title: "Mail", summary: ["to readers"], details: ["Sends the charts."] },',
  ],
  [
    "    connections: [",
    '    connections: [{ signal: "send", from: "service", to: "mail", label: "charts" },',
  ],
  // New since: an arrow. Changed since: what a box says.
  [
    '      {\n        signal: "load",\n        from: "store",\n        to: "service",\n        label: "the day",\n      },\n',
    "",
  ],
  ["Keeps a year of readings.", "Keeps a month of readings."],
] as const;
/** A file of code that is new since. */
const NEW_FILE = "weather/reports.py";
/** What an agent tells of it, with a workflow of each kind. */
const STORY = {
  summary: "The charts can be sent as a report.",
  flows: [
    {
      id: "fetch",
      title: "The readings are fetched",
      text: "They are dropped later.",
      before: {
        steps: [
          { text: "The service asks for readings.", signals: ["readings"] },
          {
            text: "It keeps them.",
            signals: ["keep"],
            code: { file: "weather/tasks.py", from: '@task("fetch-readings")' },
          },
        ],
      },
      after: {
        steps: [
          { text: "The service asks for readings.", signals: ["readings"] },
          {
            text: "It keeps them for a year.",
            signals: ["keep"],
            code: { file: "weather/tasks.py", from: '@task("fetch-readings")' },
          },
        ],
      },
    },
    {
      id: "report",
      title: "A report is sent",
      after: {
        diagram: {
          kind: "graph",
          label: "A report is written, then sent",
          nodes: {
            write: {
              title: "Write it",
              code: { file: NEW_FILE, from: "def write_report" },
            },
            send: { title: "Send it" },
          },
          arrows: [{ from: "write", to: "send" }],
        },
      },
    },
    { id: "untrue", title: "Nothing bears this out" },
  ],
};
/** A name that must break on a phone, in place of the map's title. */
const LONG_NAME = "weather_station_reading_service";

type Look = (typeof LOOKS)[number];

const problemsSchema = z.array(z.string());

/** Runs in the page: what is wrong with the drawings and the width of what shows. */
function findFaults(): string[] {
  /** How far text may reach over an edge before a reader sees it. */
  const SLACK = 1;
  /** The part of a line's height over and under its letters. */
  const LEADING = 0.2;
  const faults: string[] = [];
  if (document.documentElement.scrollWidth > window.innerWidth) {
    faults.push("The page is wider than the window.");
  }
  function isOver(first: DOMRect, second: DOMRect): boolean {
    return (
      first.left + SLACK < second.right &&
      second.left + SLACK < first.right &&
      first.top + SLACK < second.bottom &&
      second.top + SLACK < first.bottom
    );
  }
  function lettersOf({ x, y, width, height }: DOMRect): DOMRect {
    const over = height * LEADING;
    return new DOMRect(x, y + over, width, height - 2 * over);
  }
  for (const drawing of document.querySelectorAll("main svg[role=group]")) {
    const frame = drawing.parentElement?.getBoundingClientRect();
    const boxes = [...drawing.querySelectorAll("[data-id]")];
    const isEmpty = !boxes.some((box) => {
      const place = box.getBoundingClientRect();
      return frame !== undefined && isOver(place, frame);
    });
    if (frame !== undefined && frame.width > 0 && isEmpty) {
      faults.push("The drawing shows none of its boxes.");
    }
  }
  for (const heading of document.querySelectorAll("main th")) {
    const range = document.createRange();
    range.selectNodeContents(heading);
    const lines = new Set([...range.getClientRects()].map(({ top }) => top));
    const words = (heading.textContent ?? "").trim();
    // It may go on in the next line after each of these.
    if (lines.size > words.split(/[\s\-/_.]+/).length) {
      faults.push(`"${words}" is cut in two.`);
    }
  }
  const tab = document.querySelector("nav [aria-current], ul a[aria-current]");
  const area = tab?.getBoundingClientRect();
  if (
    area !== undefined &&
    area.width > 0 &&
    (area.left < -SLACK || area.right > window.innerWidth + SLACK)
  ) {
    faults.push("The tab of what shows is out of sight.");
  }
  for (const drawing of document.querySelectorAll("main svg")) {
    const texts = [...drawing.querySelectorAll("text:not([aria-hidden])")]
      .map((element) => ({
        element,
        words: (element.textContent ?? "").trim(),
        area: lettersOf(element.getBoundingClientRect()),
      }))
      .filter(({ words, area }) => words !== "" && area.width > 0);
    const boxes = [...drawing.querySelectorAll("[data-id]")].flatMap((node) => {
      const shape = node.querySelector("rect, path, polygon, ellipse");
      return shape === null
        ? []
        : [{ node, area: shape.getBoundingClientRect() }];
    });
    const badges = [...drawing.querySelectorAll("[data-id] circle")].map(
      (badge) => badge.getBoundingClientRect()
    );
    const edge = drawing.getBoundingClientRect();
    if (badges.some(({ left, top }) => left < edge.left || top < edge.top)) {
      faults.push("The icon of a box leaves the drawing.");
    }
    for (const [index, text] of texts.entries()) {
      if (badges.some((badge) => isOver(text.area, badge))) {
        faults.push(`"${text.words}" lies on the icon of a box.`);
      }
      for (const other of texts.slice(index + 1)) {
        if (isOver(text.area, other.area)) {
          faults.push(`"${text.words}" lies on "${other.words}".`);
        }
      }
      for (const { node, area } of boxes) {
        const isIts = node.contains(text.element);
        const isInside =
          text.area.left >= area.left - SLACK &&
          text.area.right <= area.right + SLACK;
        if (isIts && !isInside) {
          faults.push(`"${text.words}" leaves its box.`);
        }
        if (!isIts && isOver(text.area, area)) {
          faults.push(`"${text.words}" lies on the box of another.`);
        }
      }
    }
  }
  return faults;
}

/** Every address the page links to, from each of its views. */
async function addressesOf({
  page,
  url,
}: {
  page: Page;
  url: string;
}): Promise<string[]> {
  const found = new Set(["#"]);
  for (const view of ["#", "#codebase", "#changes"]) {
    await page.goto(`${url}${view}`);
    await page.reload();
    for (const link of await page.locator('a[href^="#"]').all()) {
      const address = await link.getAttribute("href");
      if (address !== null) {
        found.add(address);
      }
    }
  }
  return [...found];
}

/** Copies a map into a repository of its own, whose last commit has the earlier version of it. */
async function changedMap(folder: string): Promise<string> {
  const map = join(folder, "docs/system-map");
  const config = join(map, "map.config.ts");
  await cp(join(ROOT, CHANGED), folder, {
    recursive: true,
    filter: (path) => !/node_modules|dist$/.test(path),
  });
  const now = (await readFile(config, "utf8")).replace(
    "How the weather service works",
    LONG_NAME
  );
  let earlier = now;
  for (const [part, before] of EARLIER) {
    if (!earlier.includes(part)) {
      throw new Error(`The map in ${CHANGED} no longer has: ${part}`);
    }
    earlier = earlier.replace(part, before);
  }
  await writeFile(config, earlier);
  const who = ["-c", "user.name=look", "-c", "user.email=look@example.com"];
  for (const command of [
    ["init", "--quiet"],
    ["add", "--all"],
    [...who, "commit", "--quiet", "--no-gpg-sign", "-m", "Earlier"],
  ]) {
    execFileSync("git", command, { cwd: folder });
  }
  await writeFile(config, now);
  await writeFile(join(folder, NEW_FILE), "def write_report():\n    pass\n");
  await writeFile(join(folder, "story.json"), JSON.stringify(STORY));
  return map;
}

/** Runs in the page: whether the middle of a box can be seen, with nothing over it. */
function isInSight(element: Element): boolean {
  const { left, right, top, bottom } = element.getBoundingClientRect();
  const found = document.elementFromPoint(
    (left + right) / 2,
    (top + bottom) / 2
  );
  return found !== null && element.contains(found);
}

/** Presses each box of the drawing that shows, and says what of it moves or goes out of sight. */
async function pressBoxes(page: Page): Promise<string[]> {
  const drawing = page
    .locator("main:not([hidden]) svg[role=group]")
    .filter({ visible: true })
    .first();
  if ((await drawing.count()) === 0) {
    return [];
  }
  const before = await drawing.boundingBox();
  const faults: string[] = [];
  for (const box of await drawing.locator("[data-id]").all()) {
    await box.evaluate((element) =>
      element.scrollIntoView({ block: "center" })
    );
    await box.dispatchEvent("click");
    const after = await drawing.boundingBox();
    const isSame =
      after !== null &&
      Math.round(after.height) === Math.round(before?.height ?? 0);
    if (!isSame || !(await box.evaluate(isInSight))) {
      const name = await box.getAttribute("data-id");
      faults.push(
        `Pressing the box ${name} ${isSame ? "takes it out of sight" : "changes the drawing's height"}.`
      );
    }
    await page.keyboard.press("Escape");
  }
  return faults;
}

/**
 * Opens each box with the keyboard alone, and says from which Tab does not reach its buttons, or
 * does not go on past them.
 */
async function openBoxes(page: Page): Promise<string[]> {
  const faults: string[] = [];
  const boxes = page.locator("main:not([hidden]) svg[role=group] [data-id]");
  for (const box of await boxes.filter({ visible: true }).all()) {
    await box.focus();
    await page.keyboard.press("Enter");
    const buttons = page.locator("[data-details] button");
    for (const button of await buttons.filter({ visible: true }).all()) {
      await page.keyboard.press("Tab");
      const isReached = await button.evaluate(
        (element) => element === document.activeElement
      );
      if (!isReached) {
        const name = await box.getAttribute("data-id");
        faults.push(`Tab from the box ${name} misses a button of its details.`);
      }
    }
    if ((await buttons.count()) > 0) {
      await page.keyboard.press("Tab");
      if ((await buttons.count()) > 0) {
        faults.push("Tab past a box's details leaves them open, and circles.");
      }
    }
    await page.keyboard.press("Escape");
  }
  return faults;
}

/** Narrows the drawing to each kind of box, and says which leave none of theirs in sight. */
async function pressKinds(page: Page): Promise<string[]> {
  const faults: string[] = [];
  const kinds = page.locator("[data-kind]").filter({ visible: true });
  for (const button of await kinds.all()) {
    await button.click();
    const boxes = await page
      .locator("main:not([hidden]) [data-id]:not([data-out])")
      .filter({ visible: true })
      .all();
    const seen = await Promise.all(boxes.map((box) => box.evaluate(isInSight)));
    if (!seen.includes(true)) {
      faults.push(`"${await button.textContent()}" leaves no box in sight.`);
    }
    await button.click();
    const isLost = await page.evaluate(() => {
      const busy = [...document.querySelectorAll("main [data-busy]")].filter(
        (box) => box.checkVisibility()
      );
      return (
        busy.length > 0 &&
        busy.every((box) => {
          const area = box.getBoundingClientRect();
          const middle = area.left + area.width / 2;
          return middle < 0 || middle > document.documentElement.clientWidth;
        })
      );
    });
    if (isLost) {
      faults.push(
        `Without "${await button.textContent()}" the boxes at work are out of sight.`
      );
    }
  }
  return faults;
}

/** Goes through the steps with Next at the window's top, and says which show no box at work. */
async function playSteps({
  page,
  drawing,
  steps,
  words,
  next,
}: {
  page: Page;
  drawing: string;
  steps: string;
  /** What says the step, of which one has to be in sight. */
  words: string;
  next: string;
}): Promise<string[]> {
  const count = await page.locator(steps).count();
  const faults: string[] = [];
  await page.locator(next).evaluate((button) => {
    // The browser keeps where the flow before was left.
    window.scrollTo(0, 0);
    button.scrollIntoView({ block: "start" });
  });
  for (let step = 1; step <= count; step += 1) {
    // On the smallest phone the words of a step fill the window, and the drawing is a swipe away.
    const isTiny = await page.evaluate(() => window.innerHeight < 645);
    const busy = isTiny
      ? []
      : await page.locator(`${drawing} [data-busy]`).all();
    const seen = await Promise.all(busy.map((box) => box.evaluate(isInSight)));
    if (busy.length > 0 && !seen.includes(true)) {
      faults.push(`Step ${step} shows no box that is at work.`);
    }
    const texts = await page.locator(words).filter({ visible: true }).all();
    const read = await Promise.all(
      texts.map((text) => text.evaluate(isInSight))
    );
    if (!read.includes(true)) {
      faults.push(`Step ${step} has its words out of sight.`);
    }
    await page.locator(next).click();
  }
  return faults;
}

/** Goes through the steps of the diagram that shows, where it has some. */
async function playDiagram(page: Page): Promise<string[]> {
  const next = page
    .locator('main:not([hidden]) [id$="-next"]')
    .filter({ visible: true })
    .first();
  if ((await next.count()) === 0) {
    return [];
  }
  const id = (await next.getAttribute("id"))?.replace(/-next$/, "");
  return playSteps({
    page,
    drawing: `[id="${id}-drawing"]`,
    steps: `[id="${id}-steps"] li`,
    words: `[id="${id}-steps"] [aria-pressed=true], [data-stage]:has([id="${id}-next"]) [aria-live]`,
    next: `[id="${id}-next"]`,
  });
}

/** The buttons whose words do not fit in them. */
async function findTightButtons(page: Page): Promise<string[]> {
  return page
    .locator("button, a")
    .evaluateAll((buttons) =>
      buttons
        .filter(
          (button) =>
            button.checkVisibility() &&
            button.textContent?.includes(" ") &&
            button.clientWidth > 1 &&
            (button.scrollWidth > button.clientWidth + 2 ||
              button.scrollHeight > button.clientHeight + 2)
        )
        .map((button) => `"${button.textContent}" does not fit in its button.`)
    );
}

/** Opens the tour's last page by its address, and says when that shows none of its boxes. */
async function openTourEnd({
  page,
  url,
}: {
  page: Page;
  url: string;
}): Promise<string[]> {
  const end = `#tour:${await page.locator("#tour-steps li").count()}`;
  await page.goto(`${url}${end}`);
  await page.reload();
  const boxes = await page
    .locator("main:not([hidden]) [data-id]")
    .filter({ visible: true })
    .all();
  const seen = await Promise.all(
    boxes.map((box) =>
      box.evaluate((element) => {
        const area = element.getBoundingClientRect();
        const frame = element.closest("svg")?.parentElement;
        const shown = frame?.getBoundingClientRect() ?? area;
        return (
          area.right > shown.left &&
          area.left < shown.right &&
          area.bottom > shown.top &&
          area.top < shown.bottom
        );
      })
    )
  );
  return seen.includes(true)
    ? []
    : [`${end} opens with no box in its drawing.`];
}

/** Plays the flow that shows as a sequence, and says which steps cannot be seen. */
async function playSequence(page: Page): Promise<string[]> {
  await page.locator("#show-sequence").click();
  const steps = await page.locator("#system-sequence [data-step]").count();
  const faults = await page.locator("#system-sequence").evaluate((drawing) => {
    const { left, right } = drawing.getBoundingClientRect();
    return [...drawing.querySelectorAll("text:not([aria-hidden])")]
      .filter((text) => {
        const area = text.getBoundingClientRect();
        return area.left < left - 1 || area.right > right + 1;
      })
      .map((text) => `"${text.textContent}" leaves the drawing.`);
  });
  for (let step = 1; step <= steps; step += 1) {
    const isSeen = await page.evaluate((isMoved) => {
      const message = document.querySelector(
        "#system-sequence [aria-pressed=true]"
      );
      if (message === null) {
        return true;
      }
      // Where the sequence scrolls in its frame, all that the step says is in it, or as much as fits.
      const frame = message.closest("section");
      const said = [
        ...document.querySelectorAll("#system-sequence [aria-pressed=true]"),
      ].map((each) => each.getBoundingClientRect());
      const scrolls = frame !== null && frame.scrollHeight > frame.clientHeight;
      const last = Math.max(...said.map((area) => area.bottom));
      const first = Math.min(...said.map((area) => area.top));
      const area = frame?.getBoundingClientRect();
      if (
        isMoved &&
        scrolls &&
        area !== undefined &&
        last > area.bottom + 1 &&
        last - first < area.height / 2
      ) {
        return false;
      }
      const { left, right, top, bottom } = message.getBoundingClientRect();
      const middle = (left + right) / 2;
      return (
        middle > 0 &&
        middle < window.innerWidth &&
        // An opened page stays where it is, so its first message may be under the window's end.
        (!isMoved || (top >= -1 && bottom <= window.innerHeight + 1))
      );
    }, step > 1);
    if (!isSeen) {
      faults.push(`Step ${step} of the sequence is out of sight.`);
    }
    await page.locator("#next").click();
  }
  return faults;
}

/** Runs in the page: what has the focus, when most of it is behind something or outside its frame. */
function findHiddenFocus(): { isPage: boolean; fault: string | undefined } {
  const focused = document.activeElement;
  if (focused === null || focused === document.body) {
    return { isPage: true, fault: undefined };
  }
  const { left, top, width, height } = focused.getBoundingClientRect();
  const seen = [0.1, 0.5, 0.9].flatMap((across) =>
    [0.1, 0.5, 0.9].filter((down) =>
      focused.contains(
        document.elementFromPoint(left + width * across, top + height * down)
      )
    )
  );
  // Of what is as large as a drawing, some is enough, and of a long arrow its middle, with its words.
  const wide = width > window.innerWidth / 2 ? 3 : 4;
  const least = height > window.innerHeight / 3 ? 1 : wide;
  const name = focused.getAttribute("aria-label") ?? focused.textContent;
  return {
    isPage: false,
    fault:
      seen.length >= least
        ? undefined
        : `"${name?.trim().slice(0, 40)}" has the focus out of sight.`,
  };
}

/** Goes through the page with Tab, and back again. */
async function pressTab(page: Page): Promise<string[]> {
  const faults = new Set<string>();
  await page.evaluate(() => window.scrollTo(0, 0));
  for (const key of ["Tab", "Shift+Tab"]) {
    for (let press = 0; press < 150; press += 1) {
      await page.keyboard.press(key);
      // What stays in sight follows the scroll just before the page is painted.
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            requestAnimationFrame(() => resolve());
          })
      );
      const { isPage, fault } = await page.evaluate(findHiddenFocus);
      if (isPage) {
        break;
      }
      if (fault !== undefined) {
        faults.add(`With ${key}, ${fault}`);
      }
    }
  }
  return [...faults];
}

async function lookAt({
  browser,
  url,
  look,
  axe,
}: {
  browser: Browser;
  url: string;
  look: Look;
  axe: string;
}): Promise<string[]> {
  const { width, height, colorScheme } = look;
  const page = await browser.newPage({
    viewport: { width, height },
    colorScheme,
    reducedMotion: "reduce",
  });
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(`${error}`));
  page.on("console", (message) => {
    if (message.type() === "error") {
      problems.push(message.text());
    }
  });
  for (const address of await addressesOf({ page, url })) {
    await page.goto(`${url}${address}`);
    await page.reload();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    await page.addScriptTag({ content: axe });
    const faults = problemsSchema.parse(await page.evaluate(findFaults));
    // It takes a first tab that is swiped out of its row for a link to skip with. There is none.
    const violations = problemsSchema.parse(
      await page.evaluate(
        "axe.run({ rules: { 'skip-link': { enabled: false } } }).then(({ violations }) => violations.map(({ help, nodes }) => help + ': ' + nodes[0].target))"
      )
    );
    const tight = await findTightButtons(page);
    // On a narrower window the details go under the drawing.
    const pressed = width >= 1000 ? await pressBoxes(page) : [];
    const played =
      address === "#tour"
        ? await playSteps({
            page,
            drawing: "#tour-drawing",
            steps: "#tour-steps li",
            words: "#tour-title",
            next: "#tour-next",
          })
        : await playDiagram(page);
    // The tour's last page shows all the boxes and has none at work.
    const ended = address === "#tour" ? await openTourEnd({ page, url }) : [];
    const opened = await openBoxes(page);
    const narrowed = await pressKinds(page);
    const tabbed = await pressTab(page);
    problems.push(
      ...[
        ...faults,
        ...violations,
        ...tight,
        ...pressed,
        ...opened,
        ...narrowed,
        ...played,
        ...ended,
        ...tabbed,
      ].map((problem) => `${address} at ${width}px, ${colorScheme}: ${problem}`)
    );
  }
  // The menu holds the flows, so no link leads to them.
  await page.goto(`${url}#`);
  const flows = await page
    .locator("#flow-list [data-flow]")
    .evaluateAll((options) =>
      options.map((option) => option.getAttribute("data-flow"))
    );
  for (const flow of flows) {
    await page.goto(`${url}#flow/${flow}`);
    await page.reload();
    const faults = [
      ...(await playSteps({
        page,
        drawing: "#system-drawing",
        steps: "#steps li",
        // In the bar over the drawing, or in the list beside it.
        words: "#steps [aria-pressed=true], [data-stage] [aria-live]",
        next: "#next",
      })),
      ...(await findTightButtons(page)),
      ...(await playSequence(page)),
      // One sequence with the keyboard is as good as all.
      ...(flow === flows[0] ? await pressTab(page) : []),
    ];
    problems.push(
      ...faults.map(
        (problem) => `#flow/${flow} at ${width}px, ${colorScheme}: ${problem}`
      )
    );
  }
  await page.close();
  return problems;
}

const axe = await readFile(
  createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
  "utf8"
);
const folder = await mkdtemp(join(tmpdir(), "yagram-look-"));
const browser = await chromium.launch({ channel: "chrome" });
let hasProblems = false;
try {
  const changed = await changedMap(join(folder, "changed"));
  const [large, column] = await Promise.all([
    writeLargeMap({ folder: join(folder, "large"), count: 14 }),
    writeLargeMap({
      folder: join(folder, "column"),
      count: 6,
      direction: "down",
      hasTightButtons: true,
    }),
  ]);
  const maps = [
    ...MAPS.map((map) => ({ name: map, path: join(ROOT, map), options: [] })),
    {
      name: "The map of a branch",
      path: changed,
      options: [
        ...["--compare", "HEAD"],
        ...["--story", join(folder, "changed/story.json")],
      ],
    },
    { name: "A large map", path: large, options: [] },
    { name: "A map in one column", path: column, options: [] },
  ];
  const results = await Promise.all(
    maps.map(async ({ name, path, options }, index) => {
      const out = join(folder, `${index}`);
      await start(process.execPath, [
        join(ROOT, "bin/yagram.js"),
        "build",
        path,
        ...options,
        "--single-file",
        "--out",
        out,
      ]);
      const url = pathToFileURL(join(out, "index.html")).href;
      const found = await Promise.all(
        LOOKS.map((look) => lookAt({ browser, url, look, axe }))
      );
      return { name, problems: [...new Set(found.flat())] };
    })
  );
  for (const { name, problems } of results) {
    hasProblems ||= problems.length > 0;
    console.log(
      problems.length === 0
        ? `${name} looks right.`
        : [`${name}:`, ...problems.map((problem) => `  ${problem}`)].join("\n")
    );
  }
} finally {
  await browser.close();
  await rm(folder, { recursive: true, force: true });
}
process.exitCode = hasProblems ? 1 : 0;
