/** A made-up shop, and a map of it that uses every kind of section. */

import { loadGrammars } from "../code/lists/grammars.ts";
import type {
  GraphDiagram,
  MapConfig,
  SystemMap,
  TourStep,
} from "../config/map.types.ts";
import type { AnswerDraft } from "../config/page-map.types.ts";
import { namedCalls } from "../sources/calls.ts";
import { numberedItems } from "../sources/documents.ts";
import { codeFolders } from "../sources/folders.ts";
import type { Repository, Source } from "../sources/source.types.ts";
import { npmWorkspaces } from "../sources/workspaces.ts";

const JOB_FILE = "packages/work/src/jobs.ts";
export const ROUTE_FILE = "apps/shop/src/app/orders/[id]/page.tsx";
export const STATUS_FILE = "packages/work/src/status.ts";

// What describes a map does not wait, so what it reads lists with is there before.
await loadGrammars([STATUS_FILE]);

const PART_FILE = "apps/shop/src/parts/Basket/Basket.tsx";

/** A source of the map's own. */
const ROUTES: Source = {
  find: ({ files, read }) =>
    files.flatMap((file) => {
      const match = /^apps\/shop\/src\/app(\/.*)?\/page\.tsx$/.exec(file);
      return match === null
        ? []
        : [{ name: match[1] ?? "/", text: read(file) }];
    }),
};

export const EXAMPLE_FILES: Record<string, string> = {
  "apps/shop/package.json": JSON.stringify({
    name: "@example/shop",
    description: "The site.",
    dependencies: { "@example/work": "workspace:*", "a-library": "^1.0.0" },
  }),
  "packages/work/package.json": JSON.stringify({
    name: "@example/work",
    description: "The jobs, in `src`.",
  }),
  "docs/specs/orders.md":
    "# Orders\n\n## Behaviour\n\n1. It is kept.\n2. It is refused.\n",
  [JOB_FILE]: 'export const LETTERS = defineJob({ name: "letters" });',
  [STATUS_FILE]: 'export const STATUSES = ["open", "paid", "sent"];',
  [ROUTE_FILE]: "export default function Page() {}",
  [PART_FILE]: 'export function Basket() {}\nimport "@/parts/Price/Price";',
  "apps/shop/src/parts/Price/Price.tsx": "export function Price() {}",
};

/** The shop's repository, with some files changed, or taken away with `undefined`. */
export function exampleRepository(
  change: Record<string, string | undefined> = {}
): Repository {
  const texts = new Map(
    Object.entries({ ...EXAMPLE_FILES, ...change }).flatMap(([file, text]) =>
      text === undefined ? [] : [[file, text]]
    )
  );
  return {
    root: "/example",
    files: [...texts.keys()],
    read(file) {
      const text = texts.get(file);
      if (text === undefined) {
        throw new Error(`${file} does not exist`);
      }
      return text;
    },
  };
}

export const EXAMPLE_STATES: GraphDiagram = {
  kind: "graph",
  label: "An order is paid, then sent",
  matches: { file: STATUS_FILE, list: "STATUSES" },
  nodes: {
    begin: { title: "Begin", shape: "start" },
    open: {
      title: "Open",
      shape: "round",
      group: "Before",
      code: { file: STATUS_FILE, from: "STATUSES" },
    },
    paid: { title: "Paid", shape: "round", rows: ["amount: number"] },
    sent: { title: "Sent", names: { jobs: ["letters"] } },
  },
  arrows: [
    { from: "begin", to: "open" },
    { from: "open", to: "paid", text: "money" },
    { from: "paid", to: "sent", text: "a letter" },
  ],
};

export const EXAMPLE_TOUR: TourStep[] = [
  { title: "A shop", text: "Someone asks it.", adds: ["visitor", "shop"] },
  {
    title: "It remembers",
    text: "In a `store`.",
    adds: ["store"],
    code: { file: STATUS_FILE, from: "STATUSES" },
  },
  {
    title: "It answers",
    text: "Or says no.",
    signals: ["answer"],
    flow: "order/sold-out",
  },
];

export const EXAMPLE_SYSTEM: SystemMap = {
  label: "A visitor asks the shop, which keeps orders in a store",
  size: { width: 700, height: 200 },
  nodes: {
    visitor: {
      title: "Visitor",
      kind: "browser",
      summary: ["a browser"],
      details: ["Shows the shop."],
      box: { x: 0, y: 50, width: 150, height: 80 },
    },
    shop: {
      title: "Shop",
      summary: ["{count:routes} address"],
      details: ["Answers, with `Page`."],
      box: { x: 250, y: 50, width: 150, height: 80 },
    },
    store: {
      title: "Store",
      kind: "database",
      summary: ["orders"],
      details: ["Keeps orders."],
      technical: ["Postgres, in `packages/work`.", "{count:jobs} job uses it."],
      box: { x: 500, y: 50, width: 150, height: 80 },
    },
  },
  connections: [
    {
      signal: "ask",
      from: "visitor",
      to: "shop",
      path: "M150 80 H246",
      label: { text: "orders", x: 200, y: 70 },
    },
    { signal: "answer", from: "shop", to: "visitor", path: "M250 100 H154" },
    { signal: "keep", from: "shop", to: "store", path: "M400 90 H496" },
  ],
  zones: [{ title: "Ours", box: { x: 230, y: 10, width: 450, height: 180 } }],
  searchHint: "sold out…",
  tour: EXAMPLE_TOUR,
  flows: [
    {
      title: "Buying",
      flows: [
        {
          id: "order",
          title: "Someone orders",
          startedBy: "A visitor",
          tells: { specs: ["orders 1"], routes: ["/orders/[id]"] },
          steps: [
            { text: "The visitor asks.", signals: ["ask"] },
            { text: "The shop keeps the order.", signals: ["keep"] },
            { text: "The shop answers.", signals: ["answer"] },
          ],
          cases: [
            {
              id: "sold-out",
              when: "It is sold out",
              after: 1,
              tells: { specs: ["orders 2"] },
              steps: [{ text: "The shop says so.", signals: ["answer"] }],
            },
          ],
        },
        {
          id: "look",
          title: "Someone looks around",
          startedBy: "A visitor",
          steps: [{ text: "The page opens.", signals: ["ask", "answer"] }],
          cases: [],
        },
      ],
    },
    {
      title: "Upkeep",
      flows: [
        {
          id: "night",
          title: "Night falls",
          startedBy: "A schedule",
          tells: { jobs: ["letters"] },
          steps: [{ text: "The letters go out.", boxes: ["shop"] }],
          cases: [],
        },
      ],
    },
  ],
  sections: [
    {
      kind: "catalog",
      id: "jobs",
      noun: "job",
      title: "Jobs",
      source: namedCalls({ callee: "defineJob" }),
      isTold: true,
      groups: [
        {
          title: "Night",
          descriptions: {
            letters: { text: "Sends the letters.", when: "Daily, 03:00" },
          },
        },
      ],
      fields: [{ name: "when", says: "when it runs" }],
      show: { as: "table", columns: ["Job", "Group", "When", "What it does"] },
    },
    {
      kind: "diagram",
      id: "states",
      title: "Where an order can be",
      diagram: EXAMPLE_STATES,
      steps: [
        { text: "It is paid.", signals: ["money"] },
        { text: "It is sent.", boxes: ["sent"] },
      ],
    },
    {
      kind: "facts",
      title: "Limits",
      facts: [{ value: "5 a day", description: "Orders a visitor may send." }],
    },
  ],
};

export const EXAMPLE_ANSWER: AnswerDraft = {
  question: "Why is an order refused?",
  conclusion: "It is `sold out`.",
  flows: ["order/sold-out"],
  panels: [
    {
      title: "What happens",
      steps: [
        {
          text: "The visitor asks.",
          signals: ["ask"],
          code: { file: ROUTE_FILE, from: "function Page" },
        },
        { text: "The shop looks.", boxes: ["store"] },
      ],
    },
    {
      title: "The two ways",
      table: { columns: ["Way", "Kept"], rows: [["In stock", "yes"]] },
    },
    { title: "Where", code: [{ file: PART_FILE, from: "Basket()", lines: 2 }] },
  ],
  unconfirmed: ["Whether anyone reads the letter."],
};

export const EXAMPLE_CONFIG: MapConfig = {
  title: "The shop",
  intro: "How it works.",
  told: [
    {
      id: "specs",
      noun: "behaviour",
      source: numberedItems({ folder: "docs/specs", heading: "Behaviour" }),
      cite: { before: "In the specs", address: "https://example.com/{name}" },
    },
  ],
  system: EXAMPLE_SYSTEM,
  codebase: {
    sections: [
      {
        kind: "workspaces",
        title: "Workspaces",
        source: npmWorkspaces(),
      },
      {
        kind: "catalog",
        id: "parts",
        noun: "part",
        title: "Parts",
        source: codeFolders({
          folder: "apps/shop/src/parts",
          aliases: { "@/parts": "apps/shop/src/parts" },
        }),
        descriptions: { Basket: "What is bought.", Price: "An amount." },
        show: {
          as: "links",
          hint: "Click a part.",
          words: { uses: "Uses", usedBy: "Used by" },
        },
      },
      {
        kind: "catalog",
        id: "routes",
        noun: "route",
        title: "Addresses",
        source: ROUTES,
        descriptions: { "/orders/[id]": "An order" },
        isTold: true,
        show: { as: "table", columns: ["Address", "What answers"] },
      },
      {
        kind: "places",
        title: "The rest",
        places: [{ path: "docs/specs", description: "What it must do" }],
      },
    ],
  },
};
