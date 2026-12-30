import { describe, expect, it } from "vitest";
import { namedCalls } from "./calls.ts";
import { documents, numberedItems } from "./documents.ts";
import { codeFolders } from "./folders.ts";
import type { Repository } from "./source.types.ts";
import { npmWorkspaces } from "./workspaces.ts";

function repositoryOf(texts: Record<string, string>): Repository {
  return {
    root: "/",
    files: Object.keys(texts),
    read: (file) => texts[file] ?? "",
  };
}

describe("npmWorkspaces", () => {
  it.each([
    "vitest.setup.ts",
    "jest.setup.js",
    "src/setupTests.ts",
    "src/test-utils.tsx",
    ".storybook/preview.tsx",
    "cypress/support/commands.ts",
    "src/sort.bench.ts",
    ".eslintrc.cjs",
    "vitest.workspace.ts",
    "vite.config.ts",
    ".rnstorybook/preview.tsx",
    "jest/setup.js",
    "playwright/fixtures.ts",
  ])("takes nothing from %s, which is no code of the workspace", (file) => {
    const texts = {
      "web/package.json":
        '{ "name": "web", "devDependencies": { "mocks": "*", "tools": "^1.0.0" } }',
      "mocks/package.json": '{ "name": "mocks" }',
    };
    const text = 'import "mocks";\nimport "tools";';
    const webWith = (name: string) =>
      npmWorkspaces()
        .find(repositoryOf({ ...texts, [`web/${name}`]: text }))
        .find(({ path }) => path === "web");
    expect(webWith(file)).toMatchObject({ imports: [], libraries: [] });
    for (const own of [
      "src/setup.ts",
      "src/app/app.config.ts",
      "src/jest/run.ts",
    ]) {
      expect(webWith(own)).toMatchObject({
        imports: ["mocks"],
        libraries: ["tools"],
      });
    }
  });

  it("reads a workspace that has the name of a tool", () => {
    const [cypress] = npmWorkspaces().find(
      repositoryOf({
        "packages/cypress/package.json":
          '{ "name": "cypress-kit", "devDependencies": { "mocks": "*" } }',
        "packages/cypress/src/index.ts": 'import "mocks";',
        "packages/mocks/package.json": '{ "name": "mocks" }',
      })
    );
    expect(cypress).toMatchObject({ imports: ["packages/mocks"] });
  });

  const repository = repositoryOf({
    "package.json": "{}",
    "apps/web/package.json": JSON.stringify({
      name: "@example/web",
      description: "The site.",
      dependencies: { framework: "1.0.0" },
      optionalDependencies: { "@example/store": "workspace:*" },
      devDependencies: { "@example/config": "workspace:*" },
    }),
    "packages/store/package.json": JSON.stringify({ name: "@example/store" }),
  });

  it("tells the workspaces a manifest depends on from outside packages", () => {
    expect(npmWorkspaces().find(repository)).toEqual([
      {
        path: "apps/web",
        description: "The site.",
        imports: ["packages/store"],
        libraries: ["framework"],
        manifest: "apps/web/package.json",
      },
      {
        path: "packages/store",
        description: undefined,
        imports: [],
        libraries: [],
        manifest: "packages/store/package.json",
      },
    ]);
  });

  it("counts a development dependency that a stylesheet imports", () => {
    const [site] = npmWorkspaces().find(
      repositoryOf({
        "site/package.json":
          '{ "devDependencies": { "@a/theme": "*", "@a/old": "*", "@a/tokens": "*", "@a/brand": "*" } }',
        "site/src/globals.css":
          '/* @import "@a/old"; */\n@import "@a/theme/theme.css";\n@import "./own.css";',
        "site/src/App.vue":
          "<template><p /></template><style>@import url(@a/tokens/t.css);</style>",
        "site/src/page.css": '@reference "@a/brand/b.css";',
        "brand/package.json": '{ "name": "@a/brand" }',
        "tokens/package.json": '{ "name": "@a/tokens" }',
        "theme/package.json": '{ "name": "@a/theme" }',
        "old/package.json": '{ "name": "@a/old" }',
      })
    );
    expect(site?.imports.toSorted()).toEqual(["brand", "theme", "tokens"]);
  });

  it("counts a development dependency that the code imports", () => {
    const manifest = JSON.stringify({
      name: "site",
      devDependencies: {
        ui: "*",
        config: "*",
        fixtures: "*",
        ui2: "*",
        framework: "1",
        linter: "1",
      },
    });
    const [site] = npmWorkspaces().find(
      repositoryOf({
        "site/package.json": manifest,
        "site/src/page.tsx":
          '// import "ui2"\nimport { Button } from "ui/button";\nimport "framework";\nimport "events";\nimport "undeclared/x";',
        "site/src/page.test.tsx": 'import "fixtures";',
        "site/vite.config.ts": 'import config from "config";',
        "ui/package.json": '{ "name": "ui" }',
        "undeclared/package.json": '{ "name": "undeclared" }',
        "events/package.json": '{ "name": "events" }',
        "ui2/package.json": '{ "name": "ui2" }',
        "config/package.json": '{ "name": "config" }',
        "fixtures/package.json": '{ "name": "fixtures" }',
      })
    );
    expect(site).toMatchObject({
      imports: ["ui", "undeclared"],
      libraries: ["framework"],
    });
  });

  it("leaves out what is not shown", () => {
    const shown = npmWorkspaces({
      isShown: (path) => path.startsWith("apps/"),
    });
    expect(shown.find(repository).map(({ path }) => path)).toEqual([
      "apps/web",
    ]);
  });
});

describe("namedCalls", () => {
  const source = namedCalls({ callee: "defineJob" });

  it("reads each name, and not the function that defines them", () => {
    const repository = repositoryOf({
      "jobs.ts": `export function defineJob<Payload>(job) {}
        const A = defineJob({
          name: "thing",
          attempts: 3,
        });
        const B = defineJob({ name: "image", payload });`,
      "jobs.test.ts": 'defineJob({ name: "tested" })',
      "test/jobs.ts": "defineJob(options);",
    });
    expect(source.find(repository)).toMatchObject([
      { name: "thing" },
      { name: "image" },
    ]);
  });

  it("refuses a name it cannot read rather than skipping the thing", () => {
    expect(() =>
      source.find(
        repositoryOf({ "jobs.ts": "defineJob({ name: NAME, payload })" })
      )
    ).toThrow("jobs.ts: a call of defineJob does not open with a literal name");
  });

  it("reads calls with type arguments, and refuses ones too deep to read", () => {
    const find = (text: string) => source.find(repositoryOf({ "a.ts": text }));
    const text =
      'export const A = defineJob<{ run: (id: string) => Map<string, Set<number>> }>({ name: "typed" })';
    expect(find(text)).toMatchObject([{ name: "typed" }]);
    expect(() => find('defineJob<A<B<C<D>>>>({ name: "deep" })')).toThrow(
      "does not open with a literal name"
    );
  });

  it("takes no string that speaks of a typed call for one", () => {
    const files = {
      "map.ts": `const from = 'const A = defineJob<Data>({ name: "a" })';`,
      "a.ts": 'const A = defineJob<Data>({ name: "a" });',
    };
    expect(source.find(repositoryOf(files))).toMatchObject([{ name: "a" }]);
  });

  it("reads names in any quotes, but none that is put together", () => {
    const find = (text: string) => source.find(repositoryOf({ "a.ts": text }));
    expect(find("defineJob({ name: 'single' })")).toMatchObject([
      { name: "single" },
    ]);
    expect(find("defineJob({ name: `plain` })")).toMatchObject([
      { name: "plain" },
    ]);
    // biome-ignore lint/suspicious/noTemplateCurlyInString: the source it reads has one.
    expect(() => find("defineJob({ name: `a-${b}` })")).toThrow("literal");
  });

  it("reads another key", () => {
    expect(
      namedCalls({ callee: "on", key: "event" }).find(
        repositoryOf({ "a.ts": 'on({ event: "paid" })' })
      )
    ).toMatchObject([{ name: "paid" }]);
  });

  it("finds every call, also of objects without a comma", () => {
    const text = 'defineJob({ name: "a" });\ndefineJob({ name: "b" });';
    expect(source.find(repositoryOf({ "a.ts": text }))).toEqual([
      { name: "a", text: 'defineJob({ name: "a" });' },
      { name: "b", text: 'defineJob({ name: "b" });' },
    ]);
  });

  it("gives each the code of its file without the other calls", () => {
    const textOf = (rest: string) =>
      source.find(
        repositoryOf({
          "a.ts": `import { a } from "./a";\nconst LIMIT = 5;\nexport const A = defineJob({ name: "a", run: () => a(LIMIT, ")") });\n${rest}`,
        })
      )[0]?.text;
    const alone = textOf("");
    expect(alone).toContain("LIMIT = 5");
    expect(alone).toContain("a(LIMIT");
    expect(
      textOf(
        '\nimport { b } from "./b";\n// Another.\nexport const B = defineJob({\n  name: "b",\n  run: () => b(),\n});\n'
      )
    ).toBe(alone);
    expect(textOf("const OTHER = 6;")).not.toBe(alone);
  });
});

describe("codeFolders", () => {
  it("gathers a folder's imports of its neighbours, not of itself", () => {
    const source = codeFolders({
      folder: "web/parts",
      aliases: { "@/parts/": "web/parts" },
    });
    expect(
      source.find(
        repositoryOf({
          "web/parts/Wall/Wall.tsx": `import { Badge } from "@/parts/Badges/Badge";
             import { size } from "@/parts/Wall/size";`,
          "web/parts/Wall/Row/Row.tsx": `const Card = lazy(() => import("@/parts/Gone/Card"));`,
          "web/parts/Badges/Badge.tsx": "import x from '@/parts/Wall/size';",
          "web/parts/index.ts": "",
        })
      )
    ).toEqual([
      { name: "Wall", uses: ["Badges"] },
      { name: "Badges", uses: ["Wall"] },
    ]);
  });
});

describe("codeFolders with the aliases of TypeScript", () => {
  const code = {
    "web/src/app/page.tsx": 'import { db } from "@/db/client";',
    "web/src/db/client.ts": 'import { mail } from "~mail/send";',
    "web/src/mail/send.ts": "",
  };
  const uses = [
    { name: "app", uses: ["db"] },
    { name: "db", uses: ["mail"] },
    { name: "mail", uses: [] },
  ];

  it("reads them from the config over the folder, comments and all", () => {
    const config = `{
  // As the framework writes it.
  "compilerOptions": { "paths": { "@/*": ["./src/*"], "~mail/*": ["./src/mail/*"], }, },
}`;
    expect(
      codeFolders({ folder: "web/src" }).find(
        repositoryOf({ ...code, "web/tsconfig.json": config })
      )
    ).toEqual(uses);
  });

  it("reads them from the configs that one refers to, and names from its base", () => {
    expect(
      codeFolders({ folder: "web/src" }).find(
        repositoryOf({
          ...code,
          "web/src/app/list.ts":
            'import x from "mail/send"; const y = "db/no";',
          "web/tsconfig.json":
            '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }',
          "web/tsconfig.app.json":
            '{ "compilerOptions": { "baseUrl": "src", "paths": { "@/*": ["./*"], "~mail/*": ["./mail/*"] } } }',
        })
      )
    ).toEqual([{ name: "app", uses: ["db", "mail"] }, ...uses.slice(1)]);
  });

  it("refuses an alias that nothing explains, until it is told", () => {
    const repository = repositoryOf({
      "src/app/a.ts": 'import { db } from "$lib/db";',
      "src/lib/db.ts": "",
      "tsconfig.json": '{ "extends": "./.made/tsconfig.json" }',
    });
    expect(() => codeFolders({ folder: "src" }).find(repository)).toThrow(
      "Git does not have .made/tsconfig.json"
    );
    expect(
      codeFolders({ folder: "src", aliases: { $lib: "src/lib" } }).find(
        repository
      )
    ).toEqual([
      { name: "app", uses: ["lib"] },
      { name: "lib", uses: [] },
    ]);
  });

  it("reads the ones of a package for itself", () => {
    const [app] = codeFolders({ folder: "src" }).find(
      repositoryOf({
        "src/app/a.ts": 'import "#code/db/client.ts";',
        "src/db/client.ts": "",
        "package.json": '{ "imports": { "#code/*": "./src/*" } }',
      })
    );
    expect(app).toEqual({ name: "app", uses: ["db"] });
  });

  it("reads them from a config that one extends", () => {
    const base =
      '{ "compilerOptions": { "baseUrl": "web/src", "paths": { "@/*": ["*"], "~*": ["*"] } } }';
    expect(
      codeFolders({ folder: "web/src" }).find(
        repositoryOf({
          ...code,
          "web/tsconfig.json": '{ "extends": "../tsconfig.base" }',
          "tsconfig.base.json": base,
        })
      )
    ).toEqual(uses);
  });
});

describe("codeFolders with relative imports", () => {
  it("reads the script of a component's own kind of file", () => {
    const files = {
      "web/parts/Card/index.ts": 'export { default } from "./Card.vue";',
      "web/parts/Card/Card.vue": `<template><p>Don't // stop</p><Button /></template>
<script setup>
import Button from "../Button/Button.svelte";
</script>`,
      "web/parts/Button/Button.svelte": "<button />",
      "web/parts/Icon/Icon.astro": "",
    };
    expect(
      codeFolders({ folder: "web/parts" }).find(repositoryOf(files))
    ).toEqual([
      { name: "Card", uses: ["Button"] },
      { name: "Button", uses: [] },
      { name: "Icon", uses: [] },
    ]);
  });

  it("follows them to the thing they lead to, without an alias", () => {
    expect(
      codeFolders({ folder: "web/parts" }).find(
        repositoryOf({
          "web/parts/Wall/Row/Row.tsx": `import { Badge } from "../../Badges/Badge";
             import { size } from "../size"; import x from "../../../other/Badges/x";`,
          "web/parts/Badges/Badge.tsx": 'import { Wall } from "../Wall";',
          "web/other/Badges/x.ts": "",
        })
      )
    ).toEqual([
      { name: "Wall", uses: ["Badges"] },
      { name: "Badges", uses: ["Wall"] },
    ]);
  });
});

describe("namedCalls under another name", () => {
  it("refuses it, since its calls would be missing", () => {
    const files = {
      "a.ts": 'import { defineJob as job } from "./jobs"; job({ name: "a" });',
    };
    expect(() =>
      namedCalls({ callee: "defineJob" }).find(repositoryOf(files))
    ).toThrow("a.ts imports defineJob as job");
  });
});

describe("npmWorkspaces with a dependency named by its place", () => {
  it.each([
    "file:../shared/",
    "workspace:../shared",
    "workspace:@a/shared",
    "link:../shared",
  ])("knows the workspace of %s", (version) => {
    const [web] = npmWorkspaces().find(
      repositoryOf({
        "web/package.json": JSON.stringify({
          name: "web",
          dependencies: { common: version },
        }),
        "shared/package.json": '{ "name": "@a/shared" }',
      })
    );
    expect(web).toMatchObject({ imports: ["shared"], libraries: [] });
  });
});

describe("namedCalls of a method", () => {
  it("reads a call whose chain is broken before the dot", () => {
    expect(
      namedCalls({ callee: "queue.add" }).find(
        repositoryOf({
          "a.ts":
            'queue\n  .add({ name: "mail" }); queue?.add({ name: "sms" });',
        })
      )
    ).toMatchObject([{ name: "mail" }, { name: "sms" }]);
  });
});

describe("numberedItems", () => {
  const source = numberedItems({ folder: "specs", heading: "Behaviour" });

  it("reads the numbered items under its heading alone, across the headings inside", () => {
    const home = `# Home

## Purpose

1. Not a behaviour.

## Behaviour

### Loading

1. When a visitor opens it, it opens.
   1. A list inside an item.

### Shelves

12. When another, 3. is no item.

## Rules

2. Not a behaviour.
`;
    expect(
      source.find(
        repositoryOf({
          "specs/home.md": home,
          "specs/box.md": "## Behaviour\n\n1. It turns.",
          "specs/README.md": "1. Text.",
        })
      )
    ).toMatchObject([
      { name: "home 1" },
      { name: "home 12", text: "When another, 3. is no item." },
      { name: "box 1" },
    ]);
  });
});

describe("numberedItems beside shown code", () => {
  it("takes no line of it for a heading or an item, and keeps it in the text", () => {
    const text =
      " ##  Behaviour ##\n\n 1.\tIt runs:\n\n```md\n## Other\n7. No item\n```\n\n2. It ends.\n";
    expect(
      numberedItems({ folder: "specs", heading: "Behaviour" }).find(
        repositoryOf({ "specs/a.md": text })
      )
    ).toEqual([
      { name: "a 1", text: "It runs:\n\n```md\n## Other\n7. No item\n```" },
      { name: "a 2", text: "It ends." },
    ]);
  });
});

describe("numberedItems that stand in", () => {
  it("reads them, and not the ones inside an item", () => {
    const text =
      "## Behaviour\n\n```npm i``` first.\n\n  1. One.\n     1. Inside.\n  2. Two.\n";
    expect(
      numberedItems({ folder: "specs", heading: "Behaviour" })
        .find(repositoryOf({ "specs/a.md": text }))
        .map(({ name }) => name)
    ).toEqual(["a 1", "a 2"]);
  });
});

describe("documents", () => {
  it("names a folder's documents by their paths", () => {
    expect(
      documents({ folder: "ops" }).find(
        repositoryOf({ "ops/restore.md": "", "ops/run.sh": "", "other.md": "" })
      )
    ).toMatchObject([{ name: "ops/restore.md" }]);
  });
});

describe("what a source must not drop in silence", () => {
  it("refuses a number that stands twice in a document", () => {
    const source = numberedItems({ folder: "./specs/", heading: "Behaviour" });
    const find = (text: string) =>
      source.find(repositoryOf({ "specs/a.md": text }));
    expect(find("## Behaviour  \n\n1. One.\n2. Two.")).toHaveLength(2);
    expect(() => find("## Behaviour\n\n1. One.\n1. Two.")).toThrow(
      "specs/a.md has the number 1 more than once"
    );
  });

  it("names the file that is broken, and two workspaces of one name", () => {
    const find = (texts: Record<string, string>) =>
      npmWorkspaces().find(repositoryOf(texts));
    expect(() => find({ "a/package.json": "{" })).toThrow("a/package.json");
    expect(() => find({ "a/package.json": '{"name":1}' })).toThrow(
      "a/package.json"
    );
    const twin = JSON.stringify({ name: "twin" });
    expect(() =>
      find({ "a/package.json": twin, "test/a/package.json": twin })
    ).toThrow("a and test/a are both called twin");
  });

  it("calls a workspace that is not shown no outside package, broken or not", () => {
    const repository = repositoryOf({
      "a/package.json": JSON.stringify({ dependencies: { hidden: "1" } }),
      "b/package.json": JSON.stringify({ name: "hidden" }),
      "test/package.json": "{",
    });
    expect(
      npmWorkspaces({ isShown: (path) => path === "a" }).find(repository)
    ).toMatchObject([{ path: "a", imports: [], libraries: [] }]);
  });
});

describe("namedCalls beside what only looks like a call", () => {
  const find = (text: string) =>
    namedCalls({ callee: "$jobs.add" })
      .find(repositoryOf({ "a.ts": text }))
      .map(({ name }) => name);

  it("leaves comments, strings and methods alone", () => {
    expect(
      find(`// $jobs.add({ name: "old" })
        /** Use $jobs.add() for each. */
        const url = "https://example.com"; $jobs.add({ name: "after-a-url" });
        throw new Error("$jobs.add() needs a name");
        $jobsXadd({ name: "other" });
        $jobs.add({ /* first */ name: "it's" });`)
    ).toEqual(["after-a-url", "it's"]);
    expect(
      namedCalls({ callee: "defineJob" }).find(
        repositoryOf({
          "a.ts":
            'class A { defineJob(job: Job): void {} #a = defineJob({ name: "a" }); }',
        })
      )
    ).toMatchObject([{ name: "a" }]);
  });

  it("finds the calls after a regular expression that holds a quote", () => {
    const text = [
      "const plain = (text) => text.replace(/`/g, '');",
      'defineJob({ name: "a" });',
      'defineJob({ name: "b" });',
      "const other = `one`;",
      'defineJob({ name: "c" });',
    ].join("\n");
    const found = namedCalls({ callee: "defineJob" }).find({
      root: "",
      files: ["jobs.ts"],
      read: () => text,
    });
    expect(found.map(({ name }) => name)).toEqual(["a", "b", "c"]);
  });

  it("finds the calls after a template that holds templates", () => {
    expect(
      find(
        [
          "const letter = (id, url) => `",
          '  <a href="§{url ?? `https://shop.example/orders/§{id}`}">Open</a>',
          "`;",
          '$jobs.add({ name: "one" });',
          "const hello = `Hello §{name ? `it's §{name}` : 'you'}!`;",
          '$jobs.add({ name: "two" });',
          "const last = `Order §{[id].map((each) => { return `#§{each}`; })}`;",
          '$jobs.add({ name: "three" });',
        ]
          .join("\n")
          .replaceAll("§", "$")
      )
    ).toEqual(["one", "two", "three"]);
  });

  it("refuses a name that is put together, and leaves an interface alone", () => {
    expect(() => find('$jobs.add({ name: "mail." + KIND });')).toThrow(
      "literal name"
    );
    expect(
      namedCalls({ callee: "defineJob" }).find(
        repositoryOf({
          "a.ts": `interface Jobs {
  defineJob(options: Options): Job;
}
defineJob({ name: "a" });`,
        })
      )
    ).toMatchObject([{ name: "a" }]);
  });

  it("takes no regular expression for a comment, nor a choice for a method", () => {
    expect(
      find(
        `const trim = (path) => path.replace(/\\/*$/, "");
        $jobs.add({ name: "one" });
        /** Cleans up. */
        $jobs.add(path.replace(/[/]\\//g, "-"), $jobs.add({ name: "two" }));`.replace(
          "$jobs.add(path",
          "other(path"
        )
      )
    ).toEqual(["one", "two"]);
    expect(
      find(`const A = isOn ? $jobs.add({ name: "a" }) : undefined

        const options = {}
        const B = isOn ? $jobs.add({ name: "b" }) : { name: "none" };`)
    ).toEqual(["a", "b"]);
    expect(() => find("const A = isOn ? $jobs.add(job) : {};")).toThrow(
      "literal name"
    );
    expect(find(`throw new Error(\`$jobs.add(\${job}) failed\`);`)).toEqual([]);
  });
});

describe("what counts as an import", () => {
  const places = (files: Record<string, string>) =>
    Object.fromEntries(
      npmWorkspaces()
        .find(repositoryOf(files))
        .map(({ path, imports }) => [path, imports])
    );

  it("is no query that takes from a table with a workspace's name", () => {
    expect(
      places({
        "services/api/package.json": '{ "name": "api" }',
        "services/api/src/a.ts":
          'db.select("*").from("users");\nawait sql`select * from "users"`;\nfrom("users");',
        "services/users/package.json": '{ "name": "users" }',
      })
    ).toEqual({ "services/api": [], "services/users": [] });
  });

  it("is every way a module has to name another", () => {
    const text = `import "a1";
import one, { two as three } from "a2";
import * as all from 'a3';
export {
  type Four,
  five,
} from "a4";
export*from"a5";
const six = await import("a6");
const seven = require( "a7" );
import eight = require("a8");`;
    const names = ["a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8"];
    const files = Object.fromEntries(
      names.map((name) => [`${name}/package.json`, `{ "name": "${name}" }`])
    );
    expect(
      places({ ...files, "app/package.json": "{}", "app/index.ts": text }).app
    ).toEqual(names);
  });

  it("counts in a workspace that is a folder of tests, and under another name", () => {
    expect(
      places({
        "apps/e2e/package.json":
          '{ "name": "e2e", "devDependencies": { "@acme/db": "workspace:*" } }',
        "apps/e2e/src/seed.ts": 'import { db } from "@acme/db";',
        "apps/web/package.json":
          '{ "dependencies": { "data": "workspace:@acme/db@*" } }',
        "packages/db/package.json": '{ "name": "@acme/db" }',
      })
    ).toEqual({
      "apps/e2e": ["packages/db"],
      "apps/web": ["packages/db"],
      "packages/db": [],
    });
  });

  it("is no folder of its own that has the name of another workspace", () => {
    expect(
      places({
        "apps/web/package.json":
          '{ "name": "web", "dependencies": { "@acme/shared": "file:../../shared" } }',
        "apps/web/tsconfig.json": '{ "compilerOptions": { "baseUrl": "src" } }',
        "apps/web/src/main.tsx": 'import { orders } from "api/orders";',
        "apps/web/src/api/orders.ts": "",
        "apps/api/package.json": '{ "name": "api" }',
        "shared/package.json": '{ "name": "shared" }',
      })
    ).toEqual({ "apps/web": ["shared"], "apps/api": [], shared: [] });
  });

  it("is a path or an alias into another workspace", () => {
    expect(
      places({
        "client/package.json": "{}",
        "client/src/a.ts": 'import type { Order } from "../../shared/types";',
        "server/package.json": "{}",
        "server/tsconfig.json":
          '{ "compilerOptions": { "paths": { "@shared/*": ["../shared/*"] } } }',
        "server/src/a.ts": 'import { order } from "@shared/order";',
        "shared/package.json": "{}",
        "shared/types.ts": "",
      })
    ).toEqual({ client: ["shared"], server: ["shared"], shared: [] });
  });
});

describe("codeFolders in other layouts", () => {
  const usesOf = ({
    folder,
    files,
    aliases,
    name,
  }: {
    folder: string;
    files: Record<string, string>;
    aliases?: Record<string, string | string[] | null>;
    /** The thing to look at, or the first one. */
    name?: string;
  }) =>
    codeFolders({ folder, aliases })
      .find(repositoryOf(files))
      .find((thing) => name === undefined || thing.name === name)?.uses ?? [];
  const web = {
    "apps/web/src/cart/i.ts": 'import { price } from "@web/price/i";',
    "apps/web/src/price/i.ts": "",
  };

  it.each<[string, object, object]>([
    [
      "paths here and the base there",
      { baseUrl: "." },
      { paths: { "@web/*": ["apps/web/src/*"] } },
    ],
    [
      "the base here and paths there",
      { paths: { "@web/*": ["./src/*"] } },
      { baseUrl: "." },
    ],
  ])("joins a config with the one it extends: %s", (_, base, own) => {
    const files = {
      ...web,
      "tsconfig.base.json": JSON.stringify({ compilerOptions: base }),
      "apps/web/tsconfig.json": JSON.stringify({
        extends: "../../tsconfig.base.json",
        compilerOptions: own,
      }),
    };
    expect(usesOf({ folder: "apps/web/src", files })).toEqual(["price"]);
  });

  it("reads a whole repository, whose folders are at its root", () => {
    const files = {
      "app/page.tsx": 'import { a } from "@/lib/a"; import b from "../ui/b";',
      "lib/a.ts": "",
      "ui/b.ts": "",
      "next.config.ts": "",
    };
    for (const root of [".", "./"]) {
      expect(usesOf({ folder: ".", files, aliases: { "@": root } })).toEqual([
        "lib",
        "ui",
      ]);
    }
  });

  it("asks what ~ stands for", () => {
    const files = { "src/cart/i.ts": 'import { price } from "~/price/i";' };
    expect(() => usesOf({ folder: "src", files })).toThrow('aliases: { "~"');
  });

  it("reads the imports of a package that end in the files' own or depend on who asks", () => {
    const files = {
      "src/cart/i.ts": 'import { price } from "#price/i"; import "#ui/b";',
      "src/price/i.ts": "",
      "src/ui/b.ts": "",
      "package.json": JSON.stringify({
        imports: {
          "#price/*": "./src/price/*.ts",
          "#ui/*": { types: "./src/ui/*.ts", default: "./src/ui/*.ts" },
        },
      }),
    };
    expect(usesOf({ folder: "src", files })).toEqual(["price", "ui"]);
  });

  const app = {
    "apps/web/src/cart/i.tsx":
      'import { price } from "@/pricing/price"; import x from "@acme/ui"; import path from "node:path";',
    "apps/web/src/pricing/price.ts": "",
    "apps/web/package.json": '{ "dependencies": { "@acme/ui": "1" } }',
  };

  it("names the folder an alias seems to stand for, and refuses one that is not there", () => {
    const folder = "apps/web/src";
    expect(() => usesOf({ folder, files: app })).toThrow(
      'aliases: { "@": "apps/web/src" }'
    );
    for (const wrong of ["src", "/src"]) {
      expect(() =>
        usesOf({ folder, files: app, aliases: { "@": wrong } })
      ).toThrow("which is not in the repository");
    }
    expect(usesOf({ folder, files: app, aliases: { "@": folder } })).toEqual([
      "pricing",
    ]);
    expect(usesOf({ folder, files: app, aliases: { "@": null } })).toEqual([]);
    expect(() => usesOf({ folder, files: app, aliases: {} })).toThrow(
      "Tell codeFolders"
    );
  });

  it.each(["@components/Card", "components/Card", "~components/Card.jsx"])(
    "refuses %s, which leads to a folder and that nothing explains",
    (path) => {
      const files = {
        "src/pages/Home.jsx": `import Card from "${path}";`,
        "src/components/Card.jsx": "",
      };
      expect(() => usesOf({ folder: "src", files })).toThrow(
        `aliases: { "${path.split("/")[0]}": "src/components" }`
      );
    }
  );

  it("takes no other text for an import where an alias is a word", () => {
    const files = {
      "src/settings/i.tsx":
        '<Tab id="api" />; fetch("api/orders"); import { a } from "hooks/a";',
      "src/api/orders.ts": "",
      "src/hooks/a.ts": "",
      "tsconfig.json":
        '{ "compilerOptions": { "paths": { "api": ["./src/api"], "api/*": ["./src/api/*"], "hooks/*": ["./src/hooks/*"] } } }',
    };
    expect(usesOf({ folder: "src", files })).toEqual(["hooks"]);
  });

  it("takes the place that is there of several, and one from the config's own folder", () => {
    const files = {
      "web/src/cart/i.ts": 'import "@/price/i"; import "#in/ui/b.js";',
      "web/src/price/i.ts": "",
      "web/src/ui/b.ts": "",
      "base.json":
        // biome-ignore lint/suspicious/noTemplateCurlyInString: TypeScript's own way to name the folder.
        '{ "compilerOptions": { "paths": { "@/*": ["${configDir}/*", "${configDir}/src/*"] } } }',
      "web/tsconfig.json": '{ "extends": "../base.json" }',
      "web/package.json": JSON.stringify({
        imports: {
          "#in/*.js": { types: "./dist/*.d.ts", default: "./src/*.ts" },
        },
      }),
    };
    expect(usesOf({ folder: "web/src", files })).toEqual(["price", "ui"]);
  });

  it("names every alias that nothing explains at once, with what to write", () => {
    const files = {
      "src/routes/i.svelte":
        '<script>import { page } from "$app/state"; import { u } from "$lib/u"; import icon from "~icons/a?raw"; import "virtual:pwa"; import type { P } from "geojson";</script><a href="../lib">Back</a>',
      "src/lib/u.ts": "",
      "src/stores/app.ts": "",
      "src/geojson/i.ts": "",
      "package.json": '{ "devDependencies": { "@types/geojson": "1" } }',
      "tsconfig.json": '{ "extends": "./.svelte-kit/tsconfig.json" }',
    };
    const folder = "src";
    expect(() => usesOf({ folder, files })).toThrow(
      'aliases: { "$app": null, "$lib": "src/lib", "~icons": null }'
    );
    const aliases = { $app: null, $lib: "src/lib", "~icons": null };
    expect(usesOf({ folder, files, aliases })).toEqual(["lib"]);
  });

  it("asks of a package that no manifest has, where there are some", () => {
    const files = {
      "src/cart/i.ts": 'import { Button } from "@ui/Button";',
      "src/components/ui/Button.ts": "",
    };
    expect(usesOf({ folder: "src", files })).toEqual([]);
    const known = {
      ...files,
      "package.json": '{ "dependencies": { "react": "1" } }',
    };
    expect(() => usesOf({ folder: "src", files: known })).toThrow(
      '"@ui": null'
    );
    const aliases = { "@ui/*": "src/components/ui/*" };
    expect(usesOf({ folder: "src", files: known, aliases })).toEqual([
      "components",
    ]);
  });

  it("reads the config nearest to each module, and what a repository's libraries share", () => {
    const paths = (place: string) =>
      JSON.stringify({ compilerOptions: { paths: { "@/*": [place] } } });
    const apps = {
      "apps/a/src/i.ts": 'import "@/i"; import "@shop/data";',
      "apps/b/src/i.ts": 'import "@/i"; import "@/../../a/src/i";',
      "apps/a/tsconfig.json": paths("./src/*"),
      "apps/b/tsconfig.json": paths("./src/*"),
    };
    expect(
      codeFolders({ folder: "apps", aliases: { "@shop": null } }).find(
        repositoryOf(apps)
      )
    ).toEqual([
      { name: "a", uses: [] },
      { name: "b", uses: ["a"] },
    ]);
    const libraries = {
      "libs/ui/src/i.ts": 'import { data } from "@shop/data";',
      "libs/data/src/i.ts": "",
      "tsconfig.base.json":
        '{ "compilerOptions": { "paths": { "@shop/data": ["libs/data/src/i.ts"] } } }',
    };
    expect(usesOf({ folder: "libs", files: libraries })).toEqual(["data"]);
  });

  it("follows the name of a package of the repository, also where an alias leads to what is built", () => {
    const files = {
      "projects/shop/src/i.ts": 'import { a } from "my-lib/a";',
      "projects/my-lib/src/a.ts": "",
      "projects/my-lib/package.json": '{ "name": "my-lib" }',
      "tsconfig.json":
        '{ "compilerOptions": { "paths": { "my-lib/*": ["./dist/my-lib/*"] } } }',
    };
    expect(usesOf({ folder: "projects", files })).toEqual(["my-lib"]);
  });

  it("counts a worker and a file that is asked for, and no link or style", () => {
    const files = {
      "src/a/i.tsx":
        '<Link to="../link" />; navigate("../go"); new Worker(new URL("../worker/w.ts", import.meta.url)); require.resolve("../asked"); new URL("https://a.example");',
      "src/link/i.ts": "",
      "src/go/i.ts": "",
      "src/worker/w.ts": "",
      "src/asked/i.ts": "",
      "src/a/b.vue":
        '<style>@import "../go/i.css"; @import "~theme/a";</style>',
    };
    expect(usesOf({ folder: "src", files })).toEqual(["worker", "asked"]);
  });

  it("suggests the folder that has most of what an alias names", () => {
    const files = {
      "src/features/cart/Page.jsx":
        'import { Card } from "@/components"; import { useUser } from "@/features/user/useUser";',
      "src/features/cart/components/Row.jsx": "",
      "src/features/user/useUser.js": "",
      "src/components/index.js": "",
    };
    const folder = "src/features";
    expect(() => usesOf({ folder, files })).toThrow('aliases: { "@": "src" }');
    expect(usesOf({ folder, files, aliases: { "@": "src" } })).toEqual([
      "user",
    ]);
    const wrong = { "@": "src/components" };
    expect(() => usesOf({ folder, files, aliases: wrong })).toThrow(
      "where none of its imports lead to anything"
    );
  });

  it("takes an alias of each application for its own, and a config's before a given one", () => {
    const files = {
      "apps/docs/src/i.js": 'import "$lib/u";',
      "apps/docs/src/lib/u.js": "",
      "apps/web/src/i.js": 'import "$lib/u"; import "@/lib/u";',
      "apps/web/src/lib/u.js": "",
      "apps/web/jsconfig.json":
        '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      "apps/admin/src/i.js": 'import "@/lib/u";',
      "apps/admin/src/lib/u.js": "",
    };
    const source = (aliases: Record<string, string | string[] | null>) =>
      codeFolders({ folder: "apps", aliases }).find(repositoryOf(files));
    const both = ["apps/docs/src/lib", "apps/web/src/lib"];
    expect(() => source({})).toThrow(
      `aliases: { "$lib": ${JSON.stringify(both)}, "@": "apps/admin/src" }`
    );
    expect(source({ $lib: both, "@": "apps/admin/src" })).toEqual([
      { name: "docs", uses: [] },
      { name: "web", uses: [] },
      { name: "admin", uses: [] },
    ]);
  });

  it("reads an alias with something after its star, and a package's own name", () => {
    const files = {
      "modules/cart/src/index.ts":
        // biome-ignore lint/suspicious/noTemplateCurlyInString: A path that the module puts together.
        'import "@mod/price"; import `x`; import(`../../${name}/a`); import(`${name}/a`); import.meta.glob("../../pages/*.ts");',
      "modules/price/src/index.ts": "",
      "modules/pages/a.ts": "",
      "tsconfig.json":
        '{ "compilerOptions": { "paths": { "@mod/*": ["./modules/*/src"] } } }',
    };
    expect(usesOf({ folder: "modules", files })).toEqual(["price", "pages"]);
    const itself = {
      "ui/src/card/i.ts": 'import "@acme/ui/lib/utils";',
      "ui/src/lib/utils.ts": "",
      "ui/package.json": '{ "name": "@acme/ui" }',
    };
    expect(usesOf({ folder: "ui/src", files: itself })).toEqual(["lib"]);
  });

  it("takes no code that is shown for an import, and sees one that is spread or listed", () => {
    const files = {
      "src/docs/i.tsx": [
        'const A = `import { b } from "../button";\\nexport default b;`;',
        "const B = \"import b from '../button'\";",
        // biome-ignore lint/suspicious/noTemplateCurlyInString: A template of the module.
        'const C = `<p>${await import("../made")}</p>`;',
        'module.exports = [...require("../auth/routes"), ...require("../shop/routes")];',
        'import.meta.glob<{ default: string }>(["../pages/*.md", "!../button/*.md"]);',
        'import { größe } from "../sizes";',
      ].join("\n"),
      ...Object.fromEntries(
        ["button", "made", "auth", "shop", "pages", "sizes"].map((name) => [
          `src/${name}/i.ts`,
          "",
        ])
      ),
    };
    expect(usesOf({ folder: "src", files }).toSorted()).toEqual([
      "auth",
      "made",
      "pages",
      "shop",
      "sizes",
    ]);
  });

  it("takes a package for no folder that has its name", () => {
    const files = {
      "src/ui/i.js":
        // biome-ignore lint/suspicious/noTemplateCurlyInString: A path that the module puts together.
        'import { createStore } from "redux"; import { a } from "api"; import(`pages/${name}`);',
      "package.json": '{ "dependencies": { "redux": "5" } }',
      "src/redux/store.js": "",
      "src/api/index.js": "",
      "src/pages/a.js": "",
      "jsconfig.json": '{ "compilerOptions": { "baseUrl": "src" } }',
    };
    expect(usesOf({ folder: "src", files })).toEqual(["api", "pages"]);
  });

  it("takes a component whose own name starts with Lazy for itself", () => {
    const files = {
      "src/Gallery/Gallery.vue": `<script setup>
import LazyImage from "../LazyImage/LazyImage.vue";
</script>
<template><LazyImage /><lazy-chart /></template>`,
      "src/Image/Image.vue": "",
      "src/LazyImage/LazyImage.vue": "",
      "src/Chart/Chart.vue": "",
      "src/LazyChart/LazyChart.vue": "",
    };
    expect(
      usesOf({ folder: "src", files, name: "Gallery" })?.toSorted()
    ).toEqual(["LazyChart", "LazyImage"]);
  });

  it("finds the components that a template uses with no import", () => {
    const files = {
      "app/components/tool-card/ToolCard.vue": `<script setup lang="ts">
import Price from "other-library";
</script>
<template>
  <!-- <Hidden /> -->
  <Price /><LazyLoanButton /><base-link to="/" /><Transition /><Item />
</template>`,
      "app/components/loan-button/LoanButton.vue": "",
      "app/components/base/Link.vue": "",
      "app/components/price/Price.vue": "",
      "app/components/hidden/Hidden.vue": "",
      "app/components/a/Item.vue": "",
      "app/components/b/Item.vue": "",
    };
    expect(usesOf({ folder: "app/components", files })).toEqual([
      "loan-button",
      "base",
    ]);
  });

  it("takes no folder for a module of Node, and a style from the base for one", () => {
    const files = {
      "src/queue/i.ts":
        'import { EventEmitter } from "events"; import "styles/a.css";',
      "src/events/index.ts": "",
      "src/styles/a.css": "",
      "src/styles/i.ts": "",
      "tsconfig.json": '{ "compilerOptions": { "baseUrl": "src" } }',
    };
    expect(usesOf({ folder: "src", files })).toEqual(["styles"]);
  });

  it("names components as Nuxt does, and by their file alone without it", () => {
    const files = {
      "app/components/cart/Summary.vue":
        "<template><UiCardHeader /><Chart /><Icon /><OrderItemRow /><Price /></template>",
      "app/components/ui/card/CardHeader.vue": "",
      "app/components/chart/Chart.client.vue": "",
      "app/components/chart/Chart.server.vue": "",
      "app/components/brand/Icon.vue": "",
      "app/components/order/item/ItemRow.vue": "",
      "app/components/(shop)/Price.vue": "",
    };
    const usesIn = (dependencies: Record<string, string>) =>
      codeFolders({ folder: "app/components" })
        .find(
          repositoryOf({
            ...files,
            ...("nuxt" in dependencies
              ? { "nuxt.config.ts": "export default { ssr: false }" }
              : {}),
            "package.json": JSON.stringify({ dependencies }),
          })
        )
        .find(({ name }) => name === "cart")?.uses;
    expect(usesIn({ nuxt: "4" })?.toSorted()).toEqual([
      "(shop)",
      "chart",
      "order",
      "ui",
    ]);
    expect(usesIn({ vue: "3" })).toContain("brand");
  });

  it("says once what a component's name repeats of the end of its folder's, as Nuxt does", () => {
    const files = {
      "nuxt.config.ts": "// pathPrefix: false",
      "app/components/shopping-cart/CartItem.vue": "",
      "app/components/AppHeader/HeaderNav.vue": "",
      "app/components/ui/data-table/TableRow.vue": "",
      "app/components/page/Page.vue":
        "<template><ShoppingCartItem /><AppHeaderNav /><UiDataTableRow /></template>",
    };
    expect(
      usesOf({ folder: "app/components", files, name: "page" })?.toSorted()
    ).toEqual(["AppHeader", "shopping-cart", "ui"]);
  });

  it("names components by the prefix that a config of Nuxt gives their folder", () => {
    const files = {
      "nuxt.config.ts": `export default defineNuxtConfig({
        /* prefix: "No" */
        shadcn: { prefix: "", componentDir: "@/components/ui" },
        components: [
          { path: "~/components/special", prefix: "Special", ignore: ["**/*.old.vue"] },
          { path: "~/components/all", prefix: "The", pathPrefix: false },
          "~/components/base",
          "~/components",
        ],
        routes: [{ path: "/product" }],
      })`,
      "app/components/ui/card/CardHeader.vue": "",
      "app/components/special/buy/Btn.vue": "",
      "app/components/all/deep/Logo.vue": "",
      "app/components/base/form/Input.vue": "",
      "app/components/product/Icon.vue": "",
      "app/components/page/Page.vue":
        "<template><CardHeader /><SpecialBuyBtn /><TheLogo /><Icon /><FormInput /></template>",
    };
    expect(
      usesOf({ folder: "app/components", files, name: "page" })?.toSorted()
    ).toEqual(["all", "base", "special", "ui"]);
  });

  it("follows what is imported by name from all of Nuxt's components", () => {
    const files = {
      "package.json": '{ "dependencies": { "nuxt": "4" } }',
      "nuxt.config.ts": "export default {}",
      "app/components/ui/Modal.vue": "",
      "app/components/chart/Line.vue": "",
      "app/components/order/Row.vue": "",
      "app/components/cart/Pay.vue": `<script setup>
        import { UiModal as Modal, type LazyChartLine, NuxtLink } from "#components";
        const row = resolveComponent("OrderRow");
        </script><template><Modal /></template>`,
    };
    expect(
      usesOf({ folder: "app/components", files, name: "cart" })?.toSorted()
    ).toEqual(["chart", "order", "ui"]);
  });

  it.each([
    {
      says: "takes the innermost folder that a config names, whatever stands in its paths",
      config: `export default {
        components: { dirs: [
          { path: '~/components', pathPrefix: false },
          { path: '~/components/ui', prefix: 'Ui', pattern: '**/*.{vue,ts}' },
        ] },
      }`,
      others: {
        "app/components/ui/Button.vue": "",
        "app/components/form/Button.vue": "",
        "app/components/checkout/components/Pay.vue": "",
        "app/components/nav/bar/index.vue": "",
      },
      markup: "<UiButton /><Pay /><Bar /><Button />",
      uses: ["checkout", "form", "nav", "ui"],
    },
    {
      says: "starts the names anew in the folder that Nuxt has for global ones",
      config: "export default { ssr: false }",
      others: { "app/components/global/Notice.vue": "" },
      markup: "<Notice />",
      uses: ["global"],
    },
    {
      says: "says a prefix once, and reads it beside a path that is put together",
      config: `export default { components: [
        { path: resolve('./app/components/ui'), prefix: 'Ui' },
        { path: '~/components/base', prefix: 'Base', pathPrefix: false },
      ] }`,
      others: {
        "app/components/ui/Button.vue": "",
        "app/components/base/BaseLink.vue": "",
      },
      markup: "<UiButton /><BaseLink />",
      uses: ["base", "ui"],
    },
    {
      says: "takes no folder of another setting",
      config: `export default {
        alias: { ui: '~/components/ui' }, primevue: { components: { include: ['Button'] } },
        //{ path: '~/components/ui', prefix: '' }
      }`,
      others: { "app/components/ui/Button.vue": "" },
      markup: "<Button />",
      uses: [],
    },
    {
      says: "finds a folder whose path is put together, and shadcn's own",
      config: `export default {
        components: [{ path: join(here, 'components'), pathPrefix: false }],
        shadcn: { prefix: 'S' },
      }`,
      others: {
        "app/components/ui/card/Card.vue": "",
        "app/components/form/Field.vue": "",
      },
      markup: "<SCard /><Field />",
      uses: ["form", "ui"],
    },
    {
      says: "keeps what one application says from another",
      config: "export default {}",
      others: {
        "apps/two/nuxt.config.ts":
          "export default { components: [{ path: '~/components', pathPrefix: false }] }",
        "app/components/ui/Button.vue": "",
      },
      markup: "<Button />",
      uses: [],
    },
    {
      says: "takes no component from a comment",
      config: "export default {}",
      others: { "app/components/ui/Button.vue": "" },
      markup: `<!-- <UiButton /> resolveComponent("UiButton") --><p />
        </template><script>
        // import { UiButton } from "#components";
        /* resolveComponent("UiButton") */
        </script><template>`,
      uses: [],
    },
    {
      says: "reads an import with comments between its names",
      config: "export default {}",
      others: { "app/components/ui/Button.vue": "" },
      markup: `<p /></template><script>
        import { // links, all of them
          NuxtLink, // and a button
          UiButton,
        } from "#components";
        </script><template>`,
      uses: ["ui"],
    },
  ])("$says", ({ config, others, markup, uses }) => {
    const files = {
      "package.json": '{ "dependencies": { "nuxt": "4" } }',
      "nuxt.config.ts": config,
      "app/components/page/Page.vue": `<template>${markup}</template>`,
      ...others,
    };
    expect(
      usesOf({ folder: "app/components", files, name: "page" })?.toSorted()
    ).toEqual(uses);
  });

  it("names the components under a folder of components as Nuxt does", () => {
    const files = {
      "package.json": '{ "dependencies": { "nuxt": "4" } }',
      "app/components/ui/card/CardHeader.vue": "",
      "app/components/ui/panel/Panel.vue":
        "<template><UiCardHeader /></template>",
    };
    expect(
      usesOf({ folder: "app/components/ui", files, name: "panel" })
    ).toEqual(["card"]);
    const bare = {
      ...files,
      "nuxt.config.ts":
        "export default { components: [{ path: '~/components', pathPrefix: false }] }",
      "app/components/ui/panel/Panel.vue":
        "<template><CardHeader /></template>",
    };
    expect(
      usesOf({ folder: "app/components/ui", files: bare, name: "panel" })
    ).toEqual(["card"]);
  });

  it("takes no story and no test for what a component uses", () => {
    const files = {
      "src/Button/Button.tsx": "",
      "src/Button/Button.stories.tsx": 'import "../Icon/Icon";',
      "src/Button/Button.stories.native.tsx": 'import "../Icon/Icon";',
      "src/Button/__stories__/Shown.tsx": 'import "../../Icon/Icon";',
      "src/Button/Button.cy.tsx": 'import "../Icon/Icon";',
      "src/Button/tests/button.tsx": 'import "../../Icon/Icon";',
      "src/Icon/Icon.tsx": "",
    };
    expect(usesOf({ folder: "src", files, name: "Button" })).toEqual([]);
  });

  it("guesses an alias that differs from its folder in case only", () => {
    const files = {
      "src/pages/i.js": 'import a from "Utils/date";',
      "src/utils/date.js": "",
      "package.json": '{ "dependencies": { "react": "19" } }',
    };
    expect(() => usesOf({ folder: "src", files })).toThrow(
      'aliases: { "Utils": "src/utils" }'
    );
  });

  it("takes a name of Node's that the config says is a folder's", () => {
    const files = {
      "tsconfig.json":
        '{ "compilerOptions": { "paths": { "domain": ["./src/domain/index.ts"] } } }',
      "src/pages/i.ts": 'import a from "domain"; import "events";',
      "src/domain/index.ts": "",
      "src/events/index.ts": "",
    };
    expect(usesOf({ folder: "src", files, name: "pages" })).toEqual(["domain"]);
  });

  it("finds a module that has a file for each platform only", () => {
    const files = {
      "tsconfig.json": '{ "compilerOptions": { "baseUrl": "src" } }',
      "src/ui/Home/Home.tsx": 'import { Map } from "ui/Map/Map";',
      "src/ui/Map/Map.ios.tsx": "",
      "src/ui/Map/Map.android.tsx": "",
    };
    expect(usesOf({ folder: "src/ui", files, name: "Home" })).toEqual(["Map"]);
  });

  it("refuses an alias that is named like a package, and no package that is there", () => {
    const files = {
      "src/pages/i.js":
        'import a from "ui/button"; import b from "react/jsx"; import type { N } from "estree"; import logo from "/logo.svg";',
      "src/design/button.js": "",
      "package.json":
        '{ "dependencies": { "react": "19" }, "devDependencies": { "@types/estree": "1" } }',
    };
    expect(() => usesOf({ folder: "src", files, name: "pages" })).toThrow(
      'aliases: { "ui": null }'
    );
    expect(
      usesOf({
        folder: "src",
        files,
        name: "pages",
        aliases: { ui: "src/design" },
      })
    ).toEqual(["design"]);
  });

  it("guesses an alias whose name is of no folder by the whole path under it", () => {
    const files = {
      "src/pages/i.js":
        'import F from "@site/src/features/F"; import L from "@theme/Layout";',
      "src/features/F/index.js": "",
      "package.json": '{ "dependencies": { "react": "19" } }',
    };
    expect(() => usesOf({ folder: "src", files })).toThrow(
      'aliases: { "@site": ".", "@theme": null }'
    );
  });

  it("takes a folder called constants for one", () => {
    const files = {
      "src/pages/i.js": 'import { MAX } from "constants";',
      "src/constants/index.js": "",
      "jsconfig.json": '{ "compilerOptions": { "baseUrl": "src" } }',
    };
    expect(
      codeFolders({ folder: "src" })
        .find(repositoryOf(files))
        .find(({ name }) => name === "pages")?.uses
    ).toEqual(["constants"]);
  });

  it("follows what a package exports of itself, and the source of what is built", () => {
    const files = {
      "src/components/button.ts":
        'import "@acme/ui/utils"; import "@acme/ui/addons/tone.js"; import "#app/db/q.js";',
      "src/lib/utils.ts": "",
      "types/index.d.ts": "",
      "src/more/tone.ts": "",
      "src/db/q.ts": "",
      "package.json": JSON.stringify({
        name: "@acme/ui",
        imports: { "#app/*": "./dist/*" },
        exports: {
          "./utils": {
            types: "./types/index.d.ts",
            source: "./src/lib/utils.ts",
            default: "./dist/lib/utils.js",
          },
          "./addons/*": "./dist/more/*",
        },
      }),
    };
    expect(usesOf({ folder: "src", files })).toEqual(["lib", "more", "db"]);
  });

  it("asks for an application's own alias where the root's leads to another's file", () => {
    const files = {
      "tsconfig.json":
        '{ "compilerOptions": { "paths": { "@/*": ["./apps/web/src/*"] } } }',
      "apps/web/package.json": '{ "name": "web" }',
      "apps/web/src/lib/utils.ts": "",
      "apps/web/src/pages/i.ts": 'import "@/lib/utils";',
      "apps/admin/package.json": '{ "name": "admin" }',
      "apps/admin/src/lib/utils.js": "",
      "apps/admin/src/pages/i.jsx": 'import "@/lib/utils";',
    };
    const folder = "apps/admin/src";
    expect(() => usesOf({ folder, files })).toThrow(
      'aliases: { "@": "apps/admin/src" }'
    );
    const [, pages] = codeFolders({ folder, aliases: { "@": folder } }).find(
      repositoryOf(files)
    );
    expect(pages).toEqual({ name: "pages", uses: ["lib"] });
    const web = codeFolders({ folder: "apps/web/src" }).find(
      repositoryOf(files)
    );
    expect(web[1]).toEqual({ name: "pages", uses: ["lib"] });
    expect(
      npmWorkspaces()
        .find(repositoryOf(files))
        .map(({ imports }) => imports)
    ).toEqual([[], []]);
  });

  it("reads the script of a component and not what its template shows", () => {
    const files = {
      "src/a/A.vue":
        "<template>/api/* <pre>import x from '../shown'</pre></template>\n<script setup>\nimport B from '../b/B.vue'; /* a */\n</script>",
      "src/b/B.vue": "",
      "src/shown/i.ts": "",
    };
    expect(usesOf({ folder: "src", files })).toEqual(["b"]);
  });

  it("takes a file beside a folder of its name for the file", () => {
    const files = {
      "src/api/i.ts":
        'import { q } from "../db"; import "../db.js"; import "../log";',
      "src/db.ts": "",
      "src/db/schema.ts": "",
      "src/log/index.ts": "",
    };
    expect(usesOf({ folder: "src", files })).toEqual(["log"]);
  });

  it.each([
    [
      "a config that refers to another application",
      { references: [{ path: "apps/admin" }] },
    ],
    [
      "a config for the root alone",
      { compilerOptions: { paths: { "@/*": ["./src/*"] } } },
    ],
  ])("takes no alias of another program: %s", (_, root) => {
    const files = {
      "tsconfig.json": JSON.stringify(root),
      "apps/admin/package.json": '{ "name": "admin" }',
      "apps/admin/tsconfig.json":
        '{ "compilerOptions": { "paths": { "@/*": ["./src/*"] } } }',
      "apps/admin/src/main.ts": "",
      "apps/web/package.json": '{ "name": "web" }',
      "apps/web/src/pages/home.jsx": 'import "@/widgets/basket";',
      "apps/web/src/widgets/basket.jsx": "",
    };
    const folder = "apps/web/src";
    expect(() => usesOf({ folder, files })).toThrow(
      'aliases: { "@": "apps/web/src" }'
    );
    expect(usesOf({ folder, files, aliases: { "@": folder } })).toEqual([
      "widgets",
    ]);
    expect(
      npmWorkspaces()
        .find(repositoryOf(files))
        .map(({ imports }) => imports)
    ).toEqual([[], []]);
  });
});

describe("imports in forms that are seldom written", () => {
  it.each([
    {
      what: "a name in quotes",
      file: "src/a/a.ts",
      code: 'import { "b-c" as b } from "../b/b";',
    },
    {
      what: "an export under a name in quotes",
      file: "src/a/a.ts",
      code: 'export * as "b c" from "../b/b";',
    },
    {
      what: "a component whose script is a file",
      file: "src/a/a.vue",
      code: '<template><p /></template>\n<script lang="ts" src="../b/b.ts"></script>',
    },
  ])("reads $what", ({ file, code }) => {
    const found = codeFolders({ folder: "src" }).find(
      repositoryOf({ [file]: code, "src/b/b.ts": "" })
    );
    expect(found).toContainEqual({ name: "a", uses: ["b"] });
  });
});

describe("a page of MDX", () => {
  const files = {
    "package.json": "{}",
    "web/package.json": '{ "name": "web" }',
    "ui/package.json": '{ "name": "@shop/ui" }',
    "web/src/parts/Price/Price.tsx": "export const a = 1;",
    "web/src/parts/Price/Price.mdx":
      'import { Row } from "../Row/Row";\nimport T from "@theme/Tabs";\nimport { b } from "@shop/ui";\n',
    "web/src/parts/Row/Row.tsx": "export const Row = 1;",
    "web/src/parts/Notes/notes.mdx": 'import { Row } from "../Row/Row";',
  };

  it("adds what it imports to a thing with code, and is none by itself", () => {
    expect(
      codeFolders({ folder: "web/src/parts" }).find(repositoryOf(files))
    ).toEqual([
      { name: "Price", uses: ["Row"] },
      { name: "Row", uses: [] },
    ]);
  });

  it("shows which workspace its own one imports", () => {
    const found = npmWorkspaces().find(repositoryOf(files));
    expect(found.find(({ path }) => path === "web")?.imports).toEqual(["ui"]);
  });
});
