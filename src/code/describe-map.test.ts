import { describe, expect, it } from "vitest";
import type {
  CatalogSection,
  MapConfig,
  Section,
  Untold,
} from "../config/map.types.ts";
import type { PagePart } from "../config/page-map.types.ts";
import type { Source } from "../sources/source.types.ts";
import { npmWorkspaces } from "../sources/workspaces.ts";
import {
  EXAMPLE_CONFIG,
  EXAMPLE_FILES,
  EXAMPLE_SYSTEM,
  exampleRepository,
  ROUTE_FILE,
} from "../testing/example.ts";
import { describeMap } from "./describe-map.ts";
import { arrangeWorkspaces } from "./workspace-layout.ts";

function describeExample({
  config = {},
  files = {},
}: {
  config?: Partial<MapConfig>;
  files?: Record<string, string | undefined>;
} = {}) {
  return describeMap({
    config: { ...EXAMPLE_CONFIG, ...config },
    repository: exampleRepository(files),
  });
}

function describeSection({
  section,
  files,
}: {
  section: Section;
  files: Record<string, string | undefined>;
}): { part: PagePart | undefined; problems: string[] } {
  const { map, problems } = describeMap({
    config: { title: "One", codebase: { sections: [section] } },
    repository: exampleRepository(files),
  });
  return { part: map.codebase[0], problems };
}

describe("describeMap", () => {
  it("joins what the code names with what the map says of it", () => {
    const { map, problems } = describeExample();
    expect(problems).toEqual([]);
    expect(map.system?.parts[0]).toMatchObject({
      kind: "table",
      rows: [
        {
          name: "letters",
          facts: ["Night", "Daily, 03:00", "Sends the letters."],
        },
      ],
    });
    expect(map.codebase).toMatchObject([
      { kind: "workspaces", first: "apps/shop" },
      {
        kind: "links",
        first: "Basket",
        entries: [
          { name: "Basket", description: "What is bought.", uses: ["Price"] },
          { name: "Price", description: "An amount.", uses: [] },
        ],
      },
      { kind: "table", rows: [{ name: "/orders/[id]", facts: ["An order"] }] },
      { kind: "table", rows: [{ name: "docs/specs" }] },
    ]);
  });

  it("gives each source a list of files of its own", () => {
    const seen: string[][] = [];
    const source: Source = {
      find({ files }) {
        seen.push([...files]);
        files.length = 0;
        return [{ name: "one" }];
      },
    };
    describeExample({
      config: {
        told: [
          { id: "first", noun: "one", source },
          { id: "second", noun: "one", source },
        ],
      },
    });
    expect(seen[0]?.length).toBeGreaterThan(0);
    expect(seen[1]).toEqual(seen[0]);
  });

  it("counts a catalog's entries in a box", () => {
    expect(describeExample().map.system?.nodes.shop?.summary).toEqual([
      "1 address",
    ]);
  });

  it("counts them in the tour that is made of the boxes too", () => {
    const system = EXAMPLE_SYSTEM;
    const { shop } = system.nodes;
    if (shop === undefined) {
      throw new Error("The example has a shop");
    }
    const { map } = describeExample({
      config: {
        system: {
          ...system,
          tour: undefined,
          nodes: {
            ...system.nodes,
            shop: { ...shop, details: ["It has {count:routes}."] },
          },
        },
      },
    });
    expect(JSON.stringify(map.system?.tour)).toContain("It has 1.");
  });

  it("reports arrows to nothing, flows along no arrow, and steps too long to follow", () => {
    const system = EXAMPLE_SYSTEM;
    const { problems } = describeExample({
      config: {
        system: {
          ...system,
          connections: [
            ...system.connections,
            { signal: "fall", from: "shop", to: "cellar", label: "falls" },
            { signal: "rise", from: "attic", to: "shop", label: "rises" },
          ],
          flows: [
            {
              title: "Buying",
              flows: [
                {
                  id: "order",
                  title: "Order",
                  startedBy: "",
                  cases: [],
                  steps: [
                    { text: "It goes on.", signals: ["glide"] },
                    { text: "l".repeat(281), boxes: ["shop"] },
                  ],
                },
              ],
            },
          ],
        },
      },
    });
    for (const said of ['"cellar"', '"attic"', '"glide"', "281 letters long"]) {
      expect(problems).toContainEqual(expect.stringContaining(said));
    }
  });

  it("reports links to nothing, and two things of one name", () => {
    const { problems } = describeExample({
      config: {
        codebase: {
          sections: [
            {
              kind: "catalog",
              id: "tables",
              noun: "table",
              title: "Tables",
              source: {
                find: () => [
                  { name: "a", uses: ["b", "public.a"], description: "A." },
                  { name: "b", description: "B." },
                  { name: "b", description: "Another." },
                ],
              },
              show: { as: "diagram" },
            },
            {
              kind: "workspaces",
              title: "Modules",
              source: {
                find: () => [
                  {
                    path: "api",
                    description: "The API.",
                    imports: ["example.com/store"],
                    libraries: [],
                    manifest: "api/go.mod",
                  },
                ],
              },
            },
          ],
        },
      },
    });
    expect(problems).toEqual(
      expect.arrayContaining([
        expect.stringContaining("a uses public.a, which is the name of none"),
        expect.stringContaining("tables have b more than once"),
        expect.stringContaining("api imports example.com/store"),
      ])
    );
  });

  it("arranges workspaces under the ones that import them", () => {
    const [part] = describeExample().map.codebase;
    const boxes =
      part?.kind === "workspaces" ? part.workspaces.map(({ box }) => box) : [];
    expect(boxes).toHaveLength(2);
    expect(boxes[1]?.y).toBeGreaterThan(
      (boxes[0]?.y ?? 0) + (boxes[0]?.height ?? 0)
    );
  });

  it("orders each row so that arrows cross where they must alone", () => {
    const workspace = (path: string, ...imports: string[]) => ({
      path,
      manifest: "",
      description: "",
      imports,
      libraries: [],
    });
    const { arranged } = arrangeWorkspaces([
      workspace("a", "z"),
      workspace("b", "y"),
      workspace("c", "x"),
      workspace("x"),
      workspace("y"),
      workspace("z"),
    ]);
    const across = (path: string) =>
      arranged.find((each) => each.path === path)?.box.x;
    expect(["a", "b", "c"].map(across)).toEqual(["z", "y", "x"].map(across));
  });

  it("puts fewer in a row when their names are long", () => {
    const { arranged } = arrangeWorkspaces(
      ["a", "b", "c", "d", "e", "f"].map((letter) => ({
        path: `packages/${letter}-notification-preferences`,
        manifest: "",
        description: "",
        imports: [],
        libraries: [],
      }))
    );
    const rows = new Set(arranged.map(({ box }) => box.y));
    expect(rows.size).toBe(2);
  });

  it("arranges workspaces that import each other", () => {
    const { problems } = describeSection({
      section: { kind: "workspaces", title: "All", source: npmWorkspaces() },
      files: {
        "packages/work/package.json": JSON.stringify({
          name: "@example/work",
          description: "The jobs.",
          dependencies: { "@example/shop": "workspace:*" },
        }),
      },
    });
    expect(problems).toEqual([]);
  });

  it.each<[string, Record<string, string[]>]>([
    ["three in a circle", { a: ["b"], b: ["c"], c: ["a"] }],
    ["a circle that imports another", { a: ["b", "d"], b: ["a", "d"], d: [] }],
    ["a circle under another", { z: ["b"], a: ["b"], b: ["a"] }],
  ])("arranges %s", (_, imports) => {
    const manifests = Object.entries(imports).map(([name, others]) => [
      `packages/${name}/package.json`,
      JSON.stringify({
        name,
        description: "One.",
        dependencies: Object.fromEntries(others.map((other) => [other, "*"])),
      }),
    ]);
    const { part, problems } = describeSection({
      section: { kind: "workspaces", title: "All", source: npmWorkspaces() },
      files: Object.fromEntries(manifests),
    });
    expect(problems).toEqual([]);
    const boxes = part?.kind === "workspaces" ? part.workspaces : [];
    const heightOf = (name: string) =>
      boxes.find(({ path }) => path === `packages/${name}`)?.box.y ?? 0;
    expect(new Set(boxes.map(({ box }) => `${box.x} ${box.y}`)).size).toBe(
      boxes.length
    );
    expect(heightOf("d") === 0 || heightOf("d") > heightOf("b")).toBe(true);
  });

  it("keeps the order the groups are written in", () => {
    const [, parts] = EXAMPLE_CONFIG.codebase?.sections ?? [];
    if (parts?.kind !== "catalog") {
      throw new Error("The example has no parts");
    }
    const { part, problems } = describeSection({
      section: {
        ...parts,
        descriptions: undefined,
        // A source's own description gives way, since a group must name each thing.
        source: {
          find: (repository) =>
            parts.source
              .find(repository)
              .map((item) => ({ ...item, description: "From the code." })),
        },
        groups: [
          { title: "Paying", descriptions: { Till: "Takes the money." } },
          { title: "Buying", descriptions: { Price: "One.", Basket: "Two." } },
        ],
      },
      files: { "apps/shop/src/parts/Till/Till.tsx": "" },
    });
    expect(problems).toEqual([]);
    expect(
      part?.kind === "links" ? part.entries.map(({ name }) => name) : []
    ).toEqual(["Till", "Price", "Basket"]);
  });

  it("needs no description for an item that its source describes", () => {
    const { part, problems } = describeSection({
      section: {
        kind: "catalog",
        id: "queues",
        noun: "queue",
        title: "Queues",
        source: { find: () => [{ name: "mail", description: "Letters." }] },
        show: { as: "table", columns: ["Queue", "Holds"] },
      },
      files: {},
    });
    expect(problems).toEqual([]);
    expect(part).toMatchObject({
      rows: [{ name: "mail", facts: ["Letters."] }],
    });
  });

  it("reports a description that says its fields and no more", () => {
    // A config is often written without a type check.
    const descriptions = JSON.parse('{ "mail": { "holds": "Letters" } }');
    const { problems } = describeSection({
      section: {
        kind: "catalog",
        id: "queues",
        noun: "queue",
        title: "Queues",
        source: { find: () => [{ name: "mail" }] },
        descriptions,
        fields: [{ name: "holds", says: "what it holds" }],
        show: { as: "table", columns: ["Queue", "Holds", "For"] },
      },
      files: {},
    });
    expect(problems).toEqual([
      "The queue mail has no description. Add it to the map's queues.",
    ]);
  });

  it.each<[string, Record<string, string | undefined>, string]>([
    [
      "a thing without a description",
      { "apps/shop/src/app/page.tsx": "" },
      "The route / has no description. Add it to the map's routes.",
    ],
    [
      "a thing in no group",
      {
        "packages/work/src/till.ts":
          'export const TILL = defineJob({ name: "till", run() {} });\n',
      },
      "The job till is in no group of the map's jobs. Describe it in one.",
    ],
    [
      "a thing without a description",
      { "apps/shop/src/parts/Till/Till.tsx": "" },
      "The part Till has no description. Add it to the map's parts.",
    ],
    [
      "a description of something gone",
      { [ROUTE_FILE]: undefined },
      "The map describes the route /orders/[id], which is gone.",
    ],
    [
      "a workspace without a description",
      { "packages/work/package.json": '{ "name": "@example/work" }' },
      "packages/work/package.json: add a description of what it is for.",
    ],
    [
      "a place that is gone",
      { "docs/specs/orders.md": undefined, "docs/specs.md": "" },
      "The map names the place docs/specs, which is gone, or which git ignores.",
    ],
    [
      "a behaviour no flow tells",
      {
        "docs/specs/orders.md": `${EXAMPLE_FILES["docs/specs/orders.md"]}3. It is sent.\n`,
      },
      "No flow tells the behaviour orders 3. Tell it, or say why not in the system's untold.",
    ],
    [
      "a behaviour only a case tells, once it is gone",
      { "docs/specs/orders.md": "## Behaviour\n\n1. It is kept.\n" },
      "A flow names the behaviour orders 2, which is gone.",
    ],
    [
      "a new route that no flow tells",
      { "apps/shop/src/app/page.tsx": "" },
      "No flow tells the route /. Tell it, or say why not in the system's untold.",
    ],
  ])("reports %s", (_, files, problem) => {
    expect(describeExample({ files }).problems).toContain(problem);
  });

  it.each<[string, Partial<CatalogSection>, string]>([
    [
      "a thing described twice",
      {
        groups: [
          { title: "One", descriptions: { mail: "Letters." } },
          { title: "Two", descriptions: { mail: "Post." } },
        ],
      },
      "The queue mail is described twice. Keep one description.",
    ],
    [
      "a thing its source describes too",
      {
        descriptions: { mail: "Letters." },
        source: { find: () => [{ name: "mail", description: "Post." }] },
      },
      "The queue mail is described twice. Keep one description.",
    ],
    [
      "descriptions beside groups",
      { groups: [], descriptions: { mail: "Letters." } },
      "The map's queues have descriptions beside their groups, which are not shown. Move them into a group.",
    ],
    [
      "a description without a field its catalog asks for",
      {
        descriptions: { mail: "Letters." },
        fields: [{ name: "when", says: "when it runs" }],
        show: { as: "table", columns: ["Queue", "When", "Holds"] },
      },
      'The description of the queue mail has no "when". Say when it runs.',
    ],
  ])("reports %s", (_, change, problem) => {
    expect(
      describeSection({
        section: {
          kind: "catalog",
          id: "queues",
          noun: "queue",
          title: "Queues",
          source: { find: () => [{ name: "mail" }] },
          show: { as: "table", columns: ["Queue", "Holds"] },
          ...change,
        },
        files: {},
      }).problems
    ).toContain(problem);
  });

  it("reports a workspace without a place, one that is gone and a dropped library", () => {
    const box = { x: 0, y: 0, width: 100, height: 50 };
    const { problems } = describeExample({
      config: {
        codebase: {
          sections: [
            {
              kind: "workspaces",
              title: "Workspaces",
              source: npmWorkspaces(),
              layout: [
                { path: "apps/shop", summary: [], box, libraries: ["dropped"] },
                { path: "apps/old", summary: [], box },
              ],
            },
          ],
        },
      },
    });
    expect(problems).toEqual(
      expect.arrayContaining([
        "The map's layout has no place for packages/work.",
        "The map's layout has a place for apps/old, which is gone.",
        "The map's layout: apps/shop does not depend on the library dropped.",
      ])
    );
  });

  it("reports a reason kept for something a flow tells, or that is gone", () => {
    const { problems } = describeExample({
      config: {
        system: {
          ...EXAMPLE_SYSTEM,
          untold: [
            { name: "orders 1", reason: "" },
            { name: "orders 9", reason: "" },
          ],
        },
      },
    });
    expect(problems).toEqual([
      "Take orders 1 out of untold: a flow tells it, or it is gone.",
      "Take orders 9 out of untold: a flow tells it, or it is gone.",
    ]);
  });

  it("excuses an item in the list that is meant, and in no other of its name", () => {
    const rule = { find: () => [{ name: "rules 1", description: "One." }] };
    const problemsWith = (untold: Untold[]) =>
      describeExample({
        config: {
          system: { ...EXAMPLE_SYSTEM, untold },
          told: ["quotes", "money"].map((id) => ({
            id,
            noun: `rule of ${id}`,
            source: rule,
          })),
        },
      }).problems.filter((problem) => problem.includes("rules 1"));
    const entry = { name: "rules 1", reason: "Nothing asks for it yet." };
    expect(problemsWith([entry])).toEqual([
      "rules 1 in untold is of more than one list: quotes, money. Give it the `list` that is meant, and each other one that no flow tells an entry of its own.",
    ]);
    expect(problemsWith([{ ...entry, list: "money" }])).toEqual([
      "No flow tells the rule of quotes rules 1. Tell it, or say why not in the system's untold.",
    ]);
    expect(
      problemsWith([
        { ...entry, list: "money" },
        { ...entry, list: "quotes" },
      ])
    ).toEqual([]);
    expect(problemsWith([{ ...entry, list: "gone" }])).toContain(
      'Take rules 1 of "gone" out of untold: a flow tells it, it is gone, or no such list needs it told.'
    );
  });

  it("reports a source that finds nothing, and two sections of one address", () => {
    const nothing = { find: () => [] };
    const facts = (title: string): Section => ({
      kind: "facts",
      title,
      facts: [],
    });
    const { problems } = describeExample({
      config: {
        told: [{ id: "rules", noun: "rule", source: nothing }],
        codebase: { sections: [facts("C++"), facts("C#")] },
      },
    });
    expect(problems).toEqual(
      expect.arrayContaining([
        "The source of the map's rules finds nothing. Check the folder or the name it is given, or take the list out.",
        "Two sections of the map have the address #part/c, which is made from the title. Give each a title of its own.",
      ])
    );
  });

  it("finds a place however its folder is written", () => {
    const places = ["./docs/", ".", "./", "apps"].map((path) => ({
      path,
      description: "",
    }));
    expect(
      describeSection({
        section: { kind: "places", title: "All", places },
        files: {},
      }).problems
    ).toEqual([]);
  });

  it("reports a map that shows nothing", () => {
    expect(
      describeMap({
        config: { title: "Empty" },
        repository: exampleRepository(),
      }).problems
    ).toEqual(["The map shows nothing: give it a system or a codebase."]);
  });
});
