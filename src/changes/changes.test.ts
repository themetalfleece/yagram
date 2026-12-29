import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { describeMap } from "../code/describe-map.ts";
import { loadMap } from "../config/load-map.ts";
import type {
  GraphDiagram,
  MapConfig,
  SystemMap,
} from "../config/map.types.ts";
import type { MapChanges, PageStep } from "../config/page-map.types.ts";
import {
  EXAMPLE_CONFIG,
  EXAMPLE_STATES,
  EXAMPLE_SYSTEM,
  EXAMPLE_TOUR,
  exampleRepository,
  ROUTE_FILE,
  STATUS_FILE,
} from "../testing/example.ts";
import { compareMaps } from "./compare-maps.ts";
import { flowsToReread } from "./flows-to-reread.ts";
import { loadChanges } from "./load-changes.ts";
import { withSnapshot } from "./snapshot.ts";
import { stepChanges } from "./step-changes.ts";
import { changesToMarkdown, escaped } from "./to-markdown.ts";

const BASE = { name: "main", revision: "0123456789abcdef" };

function versionOf({
  system = {},
  config = {},
  files = {},
}: {
  system?: Partial<SystemMap>;
  config?: Partial<MapConfig>;
  files?: Record<string, string | undefined>;
}) {
  return describeMap({
    config: {
      ...EXAMPLE_CONFIG,
      system: { ...EXAMPLE_SYSTEM, ...system },
      ...config,
    },
    repository: exampleRepository(files),
  });
}

/** What changed from the example to a version of it. */
function changesTo(later: Parameters<typeof versionOf>[0]): MapChanges {
  return compareMaps({
    base: BASE,
    before: versionOf({}),
    after: versionOf(later),
  });
}

function step(text: string, signals: string[] = ["ask"]): PageStep {
  return { text, signals };
}

describe("stepChanges", () => {
  it("tells a reworded, a new and a removed step from those that only moved along", () => {
    const [ask, look, keep, answer] = ["Ask.", "Look.", "Keep.", "Answer."].map(
      (text) => step(text)
    );
    if (!(ask && look && keep && answer)) {
      throw new Error("There are four steps");
    }
    expect(
      stepChanges({
        before: [ask, keep, answer],
        after: [ask, look, keep, answer],
      })
    ).toEqual([{ label: "Step 2, new", before: undefined, after: "Look." }]);
    expect(
      stepChanges({ before: [ask, look, keep], after: [ask, keep] })
    ).toEqual([{ label: "Step 2 before", before: "Look.", after: undefined }]);
    expect(
      stepChanges({ before: [ask, look, keep], after: [ask, answer, keep] })
    ).toEqual([{ label: "Step 2", before: "Look.", after: "Answer." }]);
    expect(
      stepChanges({ before: [ask], after: [step("Ask.", ["ask", "keep"])] })
    ).toEqual([
      { label: "Step 1 lights up", before: "ask", after: "ask, keep" },
    ]);
    expect(
      stepChanges({ before: [ask], after: [step("Look.", ["keep"])] })
    ).toEqual([
      { label: "Step 1", before: "Ask.", after: "Look." },
      { label: "Step 1 lights up", before: "ask", after: "keep" },
    ]);
  });

  it("numbers the steps of a case from where it leaves its flow", () => {
    expect(
      stepChanges({
        before: [step("Ask.")],
        after: [step("Look.")],
        numbersFrom: 4,
      })
    ).toEqual([{ label: "Step 4", before: "Ask.", after: "Look." }]);
  });
});

describe("compareMaps", () => {
  it("calls a new order of what a step lights up no change", () => {
    expect(
      stepChanges({
        before: [step("Ask.", ["ask", "answer"])],
        after: [step("Ask.", ["answer", "ask"])],
      })
    ).toEqual([]);
  });

  it("finds nothing between two versions that say the same", () => {
    const changes = changesTo({});
    expect(changes).toMatchObject({ sections: [], reread: [] });
    expect(changes.drawing).toBeUndefined();
    expect(changesToMarkdown({ changes, problems: [] })).toContain(
      "nothing changed"
    );
  });

  it("tells what changed in a tour, unless it is made from the boxes", () => {
    const [first, ...others] = EXAMPLE_TOUR;
    if (first === undefined) {
      throw new Error("The example has a tour");
    }
    const tour = [{ ...first, text: "Many ask it." }, ...others];
    expect(changesTo({ system: { tour } }).sections).toMatchObject([
      {
        title: "Guided tour",
        items: [
          {
            title: "A shop",
            change: "changed",
            lines: [{ before: "Someone asks it.", after: "Many ask it." }],
          },
        ],
      },
    ]);
  });

  it("tells a new order of what has one: a tour and the messages of a sequence", () => {
    const [first, second, ...others] = EXAMPLE_TOUR;
    if (first === undefined || second === undefined) {
      throw new Error("The example's tour has two steps");
    }
    const tour = [second, first, ...others];
    expect(changesTo({ system: { tour } }).sections).toMatchObject([
      { title: "Guided tour", items: [{ title: "The order of its steps" }] },
    ]);

    const sections = (texts: string[]): MapConfig["codebase"] => ({
      sections: [
        {
          kind: "diagram",
          id: "paying",
          title: "Paying",
          diagram: {
            kind: "sequence",
            label: "How one pays",
            actors: { shop: { title: "Shop" }, bank: { title: "Bank" } },
            messages: texts.map((text) => ({ from: "shop", to: "bank", text })),
          },
        },
      ],
    });
    const changes = compareMaps({
      base: BASE,
      before: versionOf({ config: { codebase: sections(["hold", "take"]) } }),
      after: versionOf({ config: { codebase: sections(["take", "hold"]) } }),
    });
    expect(changes.sections).toMatchObject([
      {
        title: "Paying",
        items: [
          {
            title: "The sequence",
            lines: [
              { label: "Message 1 before", before: "Shop → Bank: hold" },
              { label: "Message 2", after: "Shop → Bank: hold" },
            ],
          },
        ],
      },
    ]);
  });

  it("calls a box that moved no change", () => {
    const { shop, ...others } = EXAMPLE_SYSTEM.nodes;
    if (shop?.box === undefined) {
      throw new Error("The example has a shop");
    }
    const moved = { ...shop, box: { ...shop.box, y: 60 } };
    expect(
      changesTo({ system: { nodes: { ...others, shop: moved } } }).sections
    ).toEqual([]);
  });

  it("marks what is new and gone on one drawing", () => {
    const { store, ...others } = EXAMPLE_SYSTEM.nodes;
    if (store === undefined) {
      throw new Error("The example has a store");
    }
    const box = { x: 250, y: 0, width: 100, height: 40 };
    const changes = changesTo({
      system: {
        nodes: { ...others, mail: { ...store, title: "Mail", box } },
        connections: EXAMPLE_SYSTEM.connections.filter(
          ({ signal }) => signal !== "keep"
        ),
      },
    });
    expect(changes.drawing?.nodes).toEqual({ mail: "added", store: "removed" });
    expect(Object.values(changes.drawing?.arrows ?? {})).toEqual(["removed"]);
    expect(Object.keys(changes.drawing?.system.nodes ?? {})).toContain("store");
  });

  it("draws no removed arrow to where a box no longer stands", () => {
    const { store } = EXAMPLE_SYSTEM.nodes;
    if (store?.box === undefined) {
      throw new Error("The example has a store");
    }
    const moved = { ...store, box: { ...store.box, y: store.box.y + 200 } };
    const { drawing } = changesTo({
      system: {
        nodes: { ...EXAMPLE_SYSTEM.nodes, store: moved },
        connections: EXAMPLE_SYSTEM.connections.filter(
          ({ signal }) => signal !== "keep"
        ),
      },
    });
    expect(Object.values(drawing?.arrows ?? {})).toEqual([]);
  });

  it("draws no removed box where another one is now", () => {
    const { store, ...others } = EXAMPLE_SYSTEM.nodes;
    if (store === undefined) {
      throw new Error("The example has a store");
    }
    const { drawing } = changesTo({
      system: { nodes: { ...others, mail: { ...store, title: "Mail" } } },
    });
    expect(Object.keys(drawing?.system.nodes ?? {})).not.toContain("store");
    expect(drawing?.nodes).toMatchObject({ store: "removed" });
  });

  it("names the flows whose code or document changed and whose words did not", () => {
    const files = {
      [ROUTE_FILE]: "export default function Page() { return 1; }",
      "docs/specs/orders.md":
        "# Orders\n\n## Behaviour\n\n1. It is kept.\n2. It waits.\n",
    };
    expect(changesTo({ files }).reread).toEqual([
      { id: "order", title: "Someone orders", because: ["/orders/[id]"] },
      {
        id: "order/sold-out",
        title: "Someone orders: It is sold out",
        because: ["orders 2"],
      },
    ]);

    // Telling one more thing leaves the words as they were.
    const tellsMore = structuredClone(EXAMPLE_SYSTEM.flows);
    const first = tellsMore[0]?.flows[0];
    if (first !== undefined) {
      first.tells = { ...first.tells, specs: ["orders 1", "orders 2"] };
    }
    expect(
      changesTo({ files, system: { flows: tellsMore } }).reread.map(
        ({ id }) => id
      )
    ).toContain("order");

    const flows = structuredClone(EXAMPLE_SYSTEM.flows);
    const flow = flows[0]?.flows[0];
    flow?.steps.push({ text: "It is told.", signals: ["ask"] });
    const changes = changesTo({ files, system: { flows } });
    expect(changes.reread.map(({ id }) => id)).toEqual(["order/sold-out"]);
    expect(changes.sections.map(({ title }) => title)).toEqual([
      "Flows and cases",
    ]);
  });

  it("names a flow whose thing has another name since, or went, when its code changed", () => {
    const before = versionOf({});
    function because({ name, text }: { name?: string; text?: string }) {
      const flows = structuredClone(EXAMPLE_SYSTEM.flows);
      const flow = flows[0]?.flows[0];
      if (flow !== undefined) {
        flow.tells = {
          ...flow.tells,
          routes: name === undefined ? [] : [name],
        };
      }
      const after = versionOf({ system: { flows } });
      const routes = (before.items.get("routes") ?? [])
        .filter((item) => name !== undefined || item.name !== "/orders/[id]")
        .map((item) =>
          item.name === "/orders/[id]"
            ? { ...item, name: name ?? "", text: text ?? item.text }
            : item
        );
      const items = new Map([...before.items, ["routes", routes]]);
      return flowsToReread({ before, after: { ...after, items } })
        .filter(({ id }) => id === "order")
        .flatMap((found) => found.because);
    }
    expect(because({ name: "/bills/[id]", text: "changed();" })).toEqual([
      "/bills/[id]",
    ]);
    expect(because({ name: "/bills/[id]" })).toEqual([]);
    expect(because({})).toEqual(["/orders/[id]"]);
  });

  it("follows numbered things that moved on, and names the flow of the one that changed", () => {
    function because(...items: string[]) {
      const before = versionOf({});
      const flows = structuredClone(EXAMPLE_SYSTEM.flows);
      const flow = flows[0]?.flows[0];
      if (flow !== undefined) {
        flow.tells = { specs: ["orders 2"] };
      }
      const after = versionOf({ system: { flows } });
      const specs = ["Guests may.", ...items].map((text, index) => ({
        name: `orders ${index + 1}`,
        text,
      }));
      const was = [{ name: "orders 1", text: "One." }];
      const told = structuredClone(before.map);
      const first = told.system?.flows[0]?.flows[0];
      if (first !== undefined) {
        first.tells = { specs: ["orders 1"] };
      }
      return flowsToReread({
        before: { map: told, items: new Map([["specs", was]]) },
        after: { ...after, items: new Map([["specs", specs]]) },
      })
        .filter(({ id }) => id === "order")
        .flatMap((found) => found.because);
    }
    expect(because("One.")).toEqual([]);
    expect(because("One, or two.")).toEqual(["orders 2"]);
  });

  it.each<{
    is: string;
    was: string[];
    told: number[];
    now: string[];
    tells: number[];
    because: string[];
  }>([
    {
      is: "one put before two, of which one changed",
      was: ["A", "B"],
      told: [1, 2],
      now: ["X", "A", "C"],
      tells: [2, 3],
      because: ["orders 3"],
    },
    {
      is: "one before them gone, and the last changed",
      was: ["X", "A", "B"],
      told: [2, 3],
      now: ["A", "C"],
      tells: [1, 2],
      because: ["orders 2"],
    },
    {
      is: "one put before two, which the flow does not follow",
      was: ["A", "B"],
      told: [1, 2],
      now: ["X", "A", "B"],
      tells: [1, 2],
      because: ["orders 1"],
    },
    {
      is: "one put before, of which the flow tells too",
      was: ["A"],
      told: [1],
      now: ["X", "A"],
      tells: [1, 2],
      because: [],
    },
    {
      is: "another thing under the name, while the old one has a new name",
      was: ["A"],
      told: [1],
      now: ["X", "A"],
      tells: [1],
      because: ["orders 1"],
    },
    {
      is: "two of the same words, of which one changed",
      was: ["A", "A"],
      told: [1, 2],
      now: ["C", "A"],
      tells: [1, 2],
      because: ["orders 1"],
    },
    {
      is: "one that moved and changed, whose number a new one has",
      was: ["A", "B", "C"],
      told: [1, 2, 3],
      now: ["A", "changed", "B", "X"],
      tells: [1, 2, 3, 4],
      because: ["orders 2", "orders 4"],
    },
  ])("tells which thing a flow is read again for: $is", (one) => {
    function versionWith(texts: string[], tells: number[]) {
      const flows = structuredClone(EXAMPLE_SYSTEM.flows);
      const flow = flows[0]?.flows[0];
      if (flow !== undefined) {
        flow.tells = { specs: tells.map((number) => `orders ${number}`) };
      }
      const specs = texts.map((text, index) => ({
        name: `orders ${index + 1}`,
        text,
      }));
      const version = versionOf({ system: { flows } });
      return { ...version, items: new Map([["specs", specs]]) };
    }
    const found = flowsToReread({
      before: versionWith(one.was, one.told),
      after: versionWith(one.now, one.tells),
    });
    expect(
      found
        .filter(({ id }) => id === "order")
        .flatMap((flow) => flow.because)
        .sort()
    ).toEqual(one.because);
  });

  it("compares what the lists of the map say", () => {
    const { sections } = changesTo({
      files: { "apps/shop/src/parts/Till/Till.tsx": 'import "../Basket";' },
    });
    // The new part has no description, which is the check's to say.
    expect(sections).toEqual([]);
    const codebase = structuredClone(
      EXAMPLE_CONFIG.codebase?.sections.filter(({ kind }) => kind === "places")
    );
    const [places] = codebase ?? [];
    if (places?.kind !== "places") {
      throw new Error("The example has places");
    }
    places.places = [{ path: "docs/specs", description: "The <rules>" }];
    const before = versionOf({
      config: {
        codebase: {
          sections: [
            {
              ...places,
              places: [{ path: "docs/specs", description: "What it must do" }],
            },
          ],
        },
      },
    });
    const after = versionOf({ config: { codebase: { sections: [places] } } });
    const changes = compareMaps({ base: BASE, before, after });
    expect(changes.sections).toHaveLength(1);
    expect(changesToMarkdown({ changes, problems: [] })).toContain(
      "- **Changed**: docs/specs\n  - What it holds: ~~What it must do~~ → The \\<rules>"
    );
  });
});

describe("what the lists say", () => {
  function placesSection({ title, text }: { title: string; text: string }) {
    return {
      kind: "places" as const,
      title,
      places: [{ path: ROUTE_FILE, description: text }],
    };
  }

  it("tells two rows of a table apart that the page calls the same", () => {
    function pages(described: Record<string, string>, label = "/") {
      return versionOf({
        config: {
          codebase: {
            sections: [
              {
                kind: "catalog",
                id: "pages",
                noun: "page",
                title: "Pages",
                source: {
                  find: () =>
                    Object.keys(described).map((name) => ({
                      name,
                      label,
                    })),
                },
                descriptions: described,
                show: { as: "table", columns: ["Page", "What it is for"] },
              },
            ],
          },
        },
      });
    }
    const both = { "shop.tsx": "The shop.", "admin.tsx": "The office." };
    const [same, gone] = [both, { "shop.tsx": "The shop." }].map((later) =>
      changesToMarkdown({
        changes: compareMaps({
          base: BASE,
          before: pages(both),
          after: pages(later),
        }),
        problems: [],
      })
    );
    expect(same).toContain("nothing changed");
    expect(gone).toContain("/ (admin.tsx)");

    const renamed = compareMaps({
      base: BASE,
      before: pages({ "shop.tsx": "The shop." }),
      after: pages({ "shop.tsx": "The shop." }, "/shop"),
    });
    expect(changesToMarkdown({ changes: renamed, problems: [] })).toContain(
      "- **Changed**: /shop\n  - Name: ~~/~~ → /shop"
    );
  });

  it("tells two tables of places apart", () => {
    function withFirst(text: string) {
      return versionOf({
        config: {
          codebase: {
            sections: [
              placesSection({ title: "One", text }),
              placesSection({ title: "Two", text: "Same." }),
            ],
          },
        },
      });
    }
    const { sections } = compareMaps({
      base: BASE,
      before: withFirst("Old."),
      after: withFirst("New."),
    });
    expect(sections.map(({ title }) => title)).toEqual(["One"]);
  });

  it("tells the steps of a diagram from a box that is called so", () => {
    const states = versionOf({
      system: {
        sections: [
          {
            kind: "diagram",
            id: "build",
            title: "A build",
            diagram: {
              kind: "graph",
              label: "How a build goes",
              nodes: {
                start: { title: "Start" },
                steps: { title: "Its steps" },
              },
              arrows: [{ from: "start", to: "steps" }],
            },
            steps: [
              { text: "It starts.", boxes: ["start"] },
              { text: "Its steps run.", boxes: ["steps"] },
            ],
          },
        ],
      },
    });
    const { sections } = compareMaps({
      base: BASE,
      before: states,
      after: states,
    });
    expect(sections).toEqual([]);
  });

  it("lists what came to a diagram, and names each step whose lines changed", () => {
    const [group, ...others] = EXAMPLE_SYSTEM.flows;
    const [order, ...rest] = group?.flows ?? [];
    if (group === undefined || order === undefined) {
      throw new Error("The example has flows");
    }
    const code = { file: STATUS_FILE, from: "STATUSES" };
    const steps = order.steps.map((each) => ({ ...each, code }));
    const flows = [
      { ...group, flows: [{ ...order, steps }, ...rest] },
      ...others,
    ];
    const list = 'export const STATUSES = ["open", "paid", "sent"]';
    const { sections, claims, reread } = compareMaps({
      base: BASE,
      before: versionOf({ system: { flows } }),
      after: versionOf({
        system: {
          flows,
          sections: [
            {
              kind: "diagram",
              id: "states",
              title: "Where an order can be",
              diagram: {
                ...EXAMPLE_STATES,
                arrows: [
                  ...EXAMPLE_STATES.arrows,
                  { from: "open", to: "sent", text: "a gift" },
                ],
              },
            },
          ],
        },
        files: { [STATUS_FILE]: `${list}; // sorted` },
      }),
    });
    const states = sections.find(
      ({ title }) => title === "Where an order can be"
    );
    expect(states?.items.map(({ title, change }) => [title, change])).toEqual([
      ["Open → Sent", "added"],
      ["Its steps", "removed"],
    ]);
    expect(reread).toEqual([]);
    expect(
      claims.filter(({ place }) => place.startsWith("Someone orders"))
    ).toEqual(
      order.steps.map(({ text }, index) => ({
        place: `Someone orders, step ${index + 1}`,
        address: `#flow/order:${index + 1}`,
        text,
        because: [STATUS_FILE],
      }))
    );
  });

  it("calls an arrow whose words changed one that changed, and an arrow beside it none", () => {
    const sections = (texts: (string | undefined)[]) => [
      {
        kind: "diagram" as const,
        id: "states",
        title: "States",
        diagram: {
          ...EXAMPLE_STATES,
          arrows: [
            { from: "begin", to: "open" },
            { from: "paid", to: "sent", text: "a letter" },
            ...texts.map((text) => ({ from: "open", to: "paid", text })),
          ],
        },
      },
    ];
    const changesOf = (before: string[], after: string[]) =>
      compareMaps({
        base: BASE,
        before: versionOf({ system: { sections: sections(before) } }),
        after: versionOf({ system: { sections: sections(after) } }),
      }).sections.flatMap(({ items }) => items);
    expect(changesOf(["money"], ["a card"])).toMatchObject([
      {
        title: "Open → Paid",
        change: "changed",
        lines: [{ label: "Carries", before: "money", after: "a card" }],
      },
    ]);
    expect(
      changesOf(["money"], ["a card", "a gift"]).map(({ change }) => change)
    ).toEqual(["added", "added", "removed"]);
  });

  it("says which of several arrows between two boxes is gone", () => {
    const states = (texts: string[]) =>
      versionOf({
        system: {
          sections: [
            {
              kind: "diagram",
              id: "states",
              title: "States",
              diagram: {
                ...EXAMPLE_STATES,
                arrows: [
                  { from: "begin", to: "open" },
                  { from: "paid", to: "sent", text: "a letter" },
                  ...texts.map((text) => ({ from: "open", to: "paid", text })),
                ],
              },
            },
          ],
        },
      });
    const changes = compareMaps({
      base: BASE,
      before: states(["money", "a card"]),
      after: states(["money"]),
    });
    expect(changesToMarkdown({ changes, problems: [] })).toContain(
      "- **Removed**: Open → Paid\n  - Carries: ~~a card~~"
    );
  });

  it("tells two arrows of one signal apart by their words", () => {
    const between = (...labels: string[]) =>
      versionOf({
        system: {
          connections: [
            ...EXAMPLE_SYSTEM.connections,
            ...labels.map((label) => ({
              signal: "pay",
              from: "visitor",
              to: "shop",
              path: `M150 80 V${label.length} H246`,
              label: { text: label, x: 200, y: 70 },
            })),
          ],
        },
      });
    const changesOf = (before: string[], after: string[]) =>
      compareMaps({
        base: BASE,
        before: between(...before),
        after: between(...after),
      }).sections.flatMap(({ items }) =>
        items.map(({ change, lines }) => [change, lines[0]?.before])
      );
    expect(changesOf(["a card", "cash"], ["a card", "cash"])).toEqual([]);
    expect(changesOf(["a card", "cash"], ["cash"])).toEqual([
      ["removed", "a card"],
    ]);
    expect(changesOf(["a card", "cash"], ["a card", "coins"])).toEqual([
      ["changed", "cash"],
    ]);
  });

  it("tells a heading that is reworded, and nothing under it", () => {
    const withTitle = (title: string, summary: string) =>
      versionOf({
        system: {
          sections: [
            {
              kind: "facts",
              title,
              facts: [{ value: "5", description: "Tries" }],
            },
            {
              kind: "diagram",
              id: "asking",
              title: `${title} again`,
              diagram: {
                kind: "sequence",
                label: "Someone asks",
                actors: {
                  a: { title: "A user", summary: [summary] },
                  b: { title: "The shop" },
                },
                messages: [{ from: "a", to: "b", text: "asks" }],
              },
            },
          ],
        },
      });
    const { sections } = compareMaps({
      base: BASE,
      before: withTitle("Limits", "a person"),
      after: withTitle("What is the most", "an employee"),
    });
    expect(sections.map(({ title, items }) => [title, items])).toMatchObject([
      [
        "What is the most again",
        [
          {
            change: "changed",
            lines: [
              {
                before: "A user (a person)",
                after: "A user (an employee)",
              },
            ],
          },
        ],
      ],
      [
        "The page",
        [
          {
            lines: [
              { before: "Limits", after: "What is the most" },
              { before: "Limits again", after: "What is the most again" },
            ],
          },
        ],
      ],
    ]);
  });

  it("asks for no flow to be read again for the space after its code", () => {
    const version = versionOf({});
    const items = new Map(
      [...version.items].map(([list, found]) => [
        list,
        found.map((item) => ({ ...item, text: `${item.text ?? ""}\n\n` })),
      ])
    );
    const { reread } = compareMaps({
      base: BASE,
      before: { ...version, items: new Map(items) },
      after: {
        ...version,
        items: new Map(
          [...items].map(([list, found]) => [
            list,
            found.map((item) => ({ ...item, text: item.text.trimEnd() })),
          ])
        ),
      },
    });
    expect(reread).toEqual([]);
  });

  it("tells of a part that is another's now, or of another shape", () => {
    const withStates = (nodes: GraphDiagram["nodes"]) =>
      versionOf({
        system: {
          sections: [
            {
              kind: "diagram",
              id: "states",
              title: "Where an order can be",
              diagram: {
                ...EXAMPLE_STATES,
                nodes: { ...EXAMPLE_STATES.nodes, ...nodes },
              },
            },
          ],
        },
      });
    const code = { file: STATUS_FILE, from: "STATUSES" };
    const { sections } = compareMaps({
      base: BASE,
      before: withStates({}),
      after: withStates({
        open: { title: "Open", shape: "round", group: "Support", code },
        paid: { title: "Paid", shape: "decision", rows: ["amount: number"] },
      }),
    });
    expect(sections.flatMap(({ items }) => items)).toMatchObject([
      { lines: [{ label: "Group", before: "Before", after: "Support" }] },
      { lines: [{ label: "Shape", before: "round", after: "decision" }] },
    ]);
  });

  it("arranges a drawing without places again, with what was removed in it", () => {
    const nodes = Object.fromEntries(
      Object.entries(EXAMPLE_SYSTEM.nodes).map(([id, node]) => [
        id,
        { ...node, box: undefined },
      ])
    );
    const connections = EXAMPLE_SYSTEM.connections.map(
      ({ signal, from, to }) => ({ signal, from, to })
    );
    const free = { nodes, connections, zones: undefined };
    const { store: _, ...fewer } = nodes;
    const { drawing } = compareMaps({
      base: BASE,
      before: versionOf({ system: free }),
      after: versionOf({
        system: {
          ...free,
          nodes: fewer,
          connections: connections.filter(({ signal }) => signal !== "keep"),
        },
      }),
    });
    expect(drawing?.nodes).toEqual({ store: "removed" });
    expect(Object.values(drawing?.arrows ?? {})).toEqual(["removed"]);
    const boxes = Object.values(drawing?.system.nodes ?? {});
    expect(new Set(boxes.map(({ box }) => box.x)).size).toBe(3);
  });
});

describe("changesToMarkdown", () => {
  it("keeps an address whole, which GitHub links as it stands", () => {
    expect(
      escaped("See https://example.com/a_b_c?d=1&e=2#part, not a_b_c <br>.")
    ).toBe("See https://example.com/a_b_c?d=1&e=2#part, not a\\_b\\_c \\<br>.");
  });

  it("keeps text on its line, and names no person or issue", () => {
    const markdown = changesToMarkdown({
      changes: changesTo({
        config: { title: "One\n\n## Two @someone #12 `@a/b` and ` alone" },
      }),
      problems: [],
    });
    expect(markdown).toContain(
      "One ## Two @\u200bsomeone #\u200b12 `@a/b` and \\` alone"
    );
    expect(markdown).not.toContain("not finished");
  });

  it("says what it may leave out when the map is not finished", () => {
    const markdown = changesToMarkdown({
      changes: changesTo({}),
      problems: ["Jobs does not describe: monthly-digest."],
    });
    expect(markdown).toContain("### The map is not finished");
    expect(markdown).toContain("- Jobs does not describe: monthly-digest.");
  });
});

describe("loadChanges", () => {
  let root: string;

  function git(...args: string[]): string {
    const { status, stdout, stderr } = spawnSync(
      "git",
      ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args],
      { cwd: root, encoding: "utf8" }
    );
    if (status !== 0) {
      throw new Error(stderr);
    }
    return stdout;
  }

  function writeMap(description: string) {
    mkdirSync(join(root, "docs/system-map"), { recursive: true });
    writeFileSync(join(root, "kept.md"), "");
    writeFileSync(
      join(root, "docs/system-map/map.config.mjs"),
      `import { NAME } from "a-package";
export default {
  title: NAME,
  codebase: { sections: [{ kind: "places", title: "All", places: [{ path: "kept.md", description: "${description}" }] }] },
};`
    );
  }

  function commit(message: string) {
    git("add", ".");
    git("commit", "--quiet", "--message", message);
  }

  async function changesSince(base: string) {
    return loadChanges({
      loaded: await loadMap(join(root, "docs/system-map")),
      base,
    });
  }

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), "yagram-")));
    git("init", "--quiet", "--initial-branch=main");
    writeFileSync(join(root, ".gitignore"), "node_modules\n");
    const installed = join(root, "docs/system-map/node_modules/a-package");
    mkdirSync(installed, { recursive: true });
    writeFileSync(
      join(installed, "package.json"),
      '{ "name": "a-package", "type": "module", "exports": "./index.js" }'
    );
    writeFileSync(join(installed, "index.js"), 'export const NAME = "One";');
  });

  afterEach(() => {
    rmSync(root, { recursive: true });
  });

  it("compares the working tree with where the branch left, and touches nothing", async () => {
    writeMap("One");
    commit("One");
    git("switch", "--quiet", "--create", "branch");
    writeMap("Two");
    commit("Two");
    git("switch", "--quiet", "main");
    writeFileSync(join(root, "later.md"), "");
    writeMap("Of main alone");
    commit("Three");
    git("switch", "--quiet", "branch");
    writeMap("Not committed");
    writeFileSync(join(root, "staged.md"), "");
    git("add", "staged.md");

    const status = git("status", "--porcelain");
    const { sections } = await changesSince("main");
    expect(sections[0]?.items[0]?.lines).toEqual([
      { label: "What it holds", before: "One", after: "Not committed" },
    ]);
    expect(git("status", "--porcelain")).toBe(status);
    expect(git("worktree", "list").trim().split("\n")).toHaveLength(1);
    // The link to the packages goes, and the packages stay.
    expect(readdirSync(join(root, "docs/system-map/node_modules"))).toEqual([
      "a-package",
    ]);
  });

  it("finds the map through a link, and beside a hook's variables and a failing filter", async () => {
    writeMap("One");
    commit("One");
    writeMap("Two");
    writeFileSync(join(root, ".git/info/attributes"), "* filter=bad\n");
    git("config", "filter.bad.smudge", "false");
    git("config", "filter.bad.required", "true");
    const link = `${root}-link`;
    symlinkSync(root, link);
    vi.stubEnv("GIT_DIR", join(root, ".git"));
    vi.stubEnv("GIT_INDEX_FILE", join(root, "no-such-index"));
    try {
      const { isFirst, sections } = await loadChanges({
        loaded: await loadMap(join(link, "docs/system-map")),
        base: "main",
      });
      expect(isFirst).toBe(false);
      expect(sections).toHaveLength(1);
    } finally {
      vi.unstubAllEnvs();
      unlinkSync(link);
    }
  });

  it("says when the earlier commit has no map, and when there is no such commit", async () => {
    writeFileSync(join(root, "kept.md"), "");
    commit("One");
    writeMap("One");
    const changes = await changesSince("main");
    expect(changes.isFirst).toBe(true);
    expect(changesToMarkdown({ changes, problems: [] })).toContain(
      "System map: new"
    );
    await expect(changesSince("no-such-branch")).rejects.toThrow(
      "no-such-branch is no commit here"
    );
    await expect(changesSince("--output=x")).rejects.toThrow("is no commit");
  });

  it("leaves no copy of the repository behind, also when the map cannot be read", async () => {
    vi.stubEnv("TMPDIR", root);
    try {
      writeMap("One");
      commit("One");
      const before = readdirSync(root);
      await changesSince("main");
      expect(readdirSync(root)).toEqual(before);

      const file = join(root, "docs/system-map/map.config.mjs");
      writeFileSync(file, 'throw new Error("An old mistake");');
      commit("Two");
      writeMap("One");
      const names = readdirSync(root);
      await expect(changesSince("main")).rejects.toThrow("An old mistake");
      expect(readdirSync(root)).toEqual(names);

      const flows = join(root, "docs/system-map/flows.ts");
      writeFileSync(flows, "export const flows = [ ;");
      writeFileSync(file, 'export { flows as default } from "./flows.ts";');
      commit("Three");
      writeMap("One");
      const reason: unknown = await changesSince("main").catch(
        (error) => error
      );
      expect(String(reason)).toContain(`[ ${flows}:`);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("leaves out what a sparse checkout does, also where that has moved since", async () => {
    writeMap("One");
    mkdirSync(join(root, "libs/big"), { recursive: true });
    writeFileSync(join(root, "libs/big/index.js"), "One");
    git("add", "libs");
    commit("One");
    git("mv", "libs/big", "libs/large");
    commit("Two");
    git("sparse-checkout", "set", "docs");
    await withSnapshot({
      root,
      revision: "HEAD~1",
      folder: join(root, "docs/system-map"),
      use: async ({ root: snapshot, files }) => {
        expect(files.filter((file) => file.startsWith("libs/"))).toEqual([]);
        expect(existsSync(join(snapshot, "libs"))).toBe(false);
        expect(files.some((file) => file.startsWith("docs/"))).toBe(true);
      },
    });
    // Its rules stay in the repository once it is turned off, and then leave out nothing.
    git("sparse-checkout", "disable");
    await withSnapshot({
      root,
      revision: "HEAD~1",
      folder: join(root, "docs/system-map"),
      use: async ({ files }) => {
        expect(files).toContain("libs/big/index.js");
      },
    });
  });

  it("ends at once when it is told to while a map is read", () => {
    writeMap("One");
    commit("One");
    const { signal, stdout } = spawnSync(
      process.execPath,
      [
        "--input-type=module",
        "--eval",
        `const { withSnapshot } = await import(${JSON.stringify(join(import.meta.dirname, "snapshot.ts"))});
        await withSnapshot({ root: ${JSON.stringify(root)}, revision: "HEAD", folder: ${JSON.stringify(join(root, "docs/system-map"))}, use: async (snapshot) => {
          console.log(snapshot.root);
          process.kill(process.pid, "SIGINT");
        } });
        setTimeout(() => console.log("It went on."), 1000);`,
      ],
      { encoding: "utf8" }
    );
    expect(signal).toBe("SIGINT");
    expect(stdout).not.toContain("It went on.");
    expect(existsSync(stdout.trim())).toBe(false);
  });

  it("leaves out what a sparse checkout does, which is not gone", async () => {
    writeMap("One");
    commit("One");
    writeFileSync(join(root, "own.md"), "One");
    commit("Two");
    // A file can also be marked so that git takes no notice of what is changed in it here.
    git("update-index", "--skip-worktree", "kept.md", "own.md");
    rmSync(join(root, "kept.md"));
    await withSnapshot({
      root,
      revision: "HEAD",
      folder: join(root, "docs/system-map"),
      use: async ({ root: snapshot, files }) => {
        expect(files).toContain(".gitignore");
        expect(files).toContain("own.md");
        expect(files).not.toContain("kept.md");
        // Nor was it written: a clone that lacks it would fetch it for that.
        expect(existsSync(join(snapshot, "own.md"))).toBe(true);
        expect(existsSync(join(snapshot, "kept.md"))).toBe(false);
      },
    });
  });
});
