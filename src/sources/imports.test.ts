import { describe, expect, it } from "vitest";
import { importsIn } from "./imports.ts";

function pathsIn(text: string, file = "src/a.tsx"): string[] {
  return importsIn({ file, text });
}

describe("importsIn with import()", () => {
  it("finds each path that a choice can come to", () => {
    expect(
      pathsIn('const a = await import(kind === "x" ? "./dark" : "./light");')
    ).toEqual(["./dark", "./light"]);
    expect(pathsIn("import(name ?? `./a`)")).toEqual(["./a"]);
  });

  it("takes no text that only decides for a path", () => {
    expect(pathsIn('import(find("left", "right"))')).toEqual([]);
    expect(pathsIn('import(/* webpackChunkName: "one" */ "./a")')).toEqual([
      "./a",
    ]);
  });

  it("finds one between text of a page that looks like a string or a comment", () => {
    const text =
      'const 頁 = "😀"; const a = <p>It is ` here /* {load(() => import("./b"))} </p>;';
    expect(pathsIn(text)).toEqual(["./b"]);
  });

  it("reads the code over a component of Astro", () => {
    const text =
      '---\nconst a = await import(b ? "./b" : "./c");\n---\n<p>It`s {a}</p>';
    expect(pathsIn(text, "a.astro")).toEqual(["./b", "./c"]);
  });

  it("keeps to the script of a component", () => {
    const text =
      '<script setup lang="ts">const a = <T>(b: T) => import(b ? "./b" : "./c");</script><p>import("./d")</p>';
    expect(pathsIn(text, "a.vue")).toEqual(["./b", "./c"]);
  });
});

it("reads a module whose string is longer than a pattern can go through", () => {
  const long = "x\\n".repeat(6_000_000);
  const text = `import a from "./a"; export * from "./b"; const data = "${long}"; import("./c"); require("./d"); new URL("./e.js", import.meta.url);`;
  expect(pathsIn(text, "src/a.js")).toEqual([
    ...["./a", "./b", "./c", "./d", "./e.js"],
  ]);
});

const LONG = "x".repeat(12_000_000);

it.each([
  [
    "a list of many",
    "a.js",
    `const l = [${"1,".repeat(200_000)}]; const s = "${LONG}";`,
  ],
  ["a template with more in it", "a.js", `const s = \`${LONG}\${x}${LONG}\`;`],
  ["Astro", "a.astro", `---\nconst s = "${LONG}";`],
])("reads on after a long string in %s", (_, file, text) => {
  const end = file.endsWith(".astro") ? "\n---\n<p>It`s</p>" : "";
  expect(pathsIn(`${text}\nconst a = require("../b");${end}`, file)).toEqual([
    "../b",
  ]);
});

it("names a file it cannot read for a long string", () => {
  const text = `const a: = "${LONG}"; require("../b");`;
  expect(() => pathsIn(text, "src/a.js")).toThrow("src/a.js holds a text");
});

it("reads what a page of MDX imports, and not what it shows", () => {
  const text = `---
title: One
---
import { Card } from "../card";
export { a } from "./a";
import {
  Row,
} from "../row";

Now import "./nothing" from here.

\`\`\`\`ts
import x from "./shown";
\`\`\`
import y from "./shown-too";
\`\`\`\`

<Card />
`;
  expect(pathsIn(text, "docs/a.mdx")).toEqual(["../card", "./a", "../row"]);
});
