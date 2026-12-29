import {
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { filesNamedIn, licenseTextIn } from "./licenses.ts";

let root = "";

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "yagram-licenses-")));
  mkdirSync(join(root, "node_modules"));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

async function resolve() {
  return undefined;
}

const EXPORTS = '{ "exports": { "./*.css": "./src/*.css" } }';

it.each([
  ["a plugin of Tailwind", '@plugin "daisy";', "daisy/package.json", "daisy"],
  [
    "a file of Sass without its ending",
    '@use "boot/scss/boot" with ($a: 1);',
    "boot/scss/_boot.scss",
    "boot/scss/_boot.scss",
  ],
  [
    "the second of two in one statement",
    '@import "gone",\n  "@fonts/nice/400";',
    "@fonts/nice/400.css",
    "@fonts/nice/400.css",
  ],
  [
    "an export for many files",
    "@import url(own/theme.css) layer(base);",
    "own/src/theme.css",
    "own/src/theme.css",
  ],
  ["a font", "a { src: url('./x.woff2') }", "../x.woff2", "../x.woff2"],
  [
    "one of a version",
    "a { src: url(./x.woff2?v=4) }",
    "../x.woff2",
    "../x.woff2",
  ],
])("finds %s", async (_, css, file, found) => {
  const packages = join(root, "node_modules");
  mkdirSync(join(packages, "own"), { recursive: true });
  writeFileSync(join(packages, "own/package.json"), EXPORTS);
  mkdirSync(dirname(join(packages, file)), { recursive: true });
  writeFileSync(join(packages, file), "{}");
  expect(await filesNamedIn({ css, folder: root, resolve })).toContain(
    join(packages, found)
  );
});

it("leaves out what is only in a comment, or only looked up", async () => {
  mkdirSync(join(root, "node_modules/own"));
  const css = '/* @import "own"; */ @reference "own";';
  expect(await filesNamedIn({ css, folder: root, resolve })).toEqual([]);
});

it("finds what a package needs where pnpm keeps it", async () => {
  const kept = join(root, "node_modules/.pnpm/design@1/node_modules");
  for (const name of ["design", "tokens"]) {
    mkdirSync(join(kept, name), { recursive: true });
    writeFileSync(join(kept, name, "a.css"), "");
  }
  symlinkSync(join(kept, "design"), join(root, "node_modules/design"));
  const [, design = ""] = await filesNamedIn({
    css: '@import "design/a.css";',
    folder: root,
    resolve,
  });
  const files = await filesNamedIn({
    css: '@import "tokens/a.css";',
    folder: dirname(design),
    resolve,
  });
  expect(files).toEqual([join(kept, "tokens"), join(kept, "tokens/a.css")]);
});

it("asks for a name of the project's own", async () => {
  const own = join(root, "own.css");
  writeFileSync(own, "");
  const files = await filesNamedIn({
    css: '@import "@/own.css"; @import "https://a.test/b.css";',
    folder: root,
    resolve: async ({ name }) => (name === "@/own.css" ? own : undefined),
  });
  expect(files).toEqual([own]);
});

it("holds every license of a package, a font's and one of another name too", () => {
  const files = {
    LICENSE_FONT: "a",
    "OFL.txt": "b",
    "Terms.md": "c",
    "license.js": "code",
    "noticeable.md": "other",
  };
  for (const [name, text] of Object.entries(files)) {
    writeFileSync(join(root, name), text);
  }
  const license = "SEE LICENSE IN ./terms.md";
  expect(licenseTextIn({ folder: root, license })).toBe("a\n\nb\n\nc");
  expect(licenseTextIn({ folder: root })).toBe("a\n\nb");
});
