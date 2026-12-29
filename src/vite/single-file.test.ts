import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "vite";
import { describe, expect, it, onTestFinished } from "vitest";
import { scriptText, singleFile } from "./single-file.ts";

describe("scriptText", () => {
  it("neither ends its element nor opens a comment, and means the same", () => {
    const text = "<!-- a <script> and </SCRIPT> <b>";
    const code = scriptText(JSON.stringify(text));
    expect(code).not.toMatch(/<!--|<script|<\/script/i);
    // As JavaScript, whose strings know \\x3c, which JSON's do not.
    expect(new Function(`return ${code}`)()).toBe(text);
  });
});

describe("singleFile", () => {
  it("takes in a part that is imported when it is needed", async () => {
    const root = await mkdtemp(join(tmpdir(), "yagram-"));
    onTestFinished(() => rm(root, { recursive: true, force: true }));
    const files = {
      "index.html":
        '<head></head><script type="module" src="/main.js"></script>',
      "main.js": 'import("./late.js").then(({ late }) => late());',
      "late.js":
        'import "./late.css"; export const late = () => alert("late");',
      "late.css": "p { color: red }",
    };
    for (const [name, text] of Object.entries(files)) {
      await writeFile(join(root, name), text);
    }
    await build({
      root,
      configFile: false,
      logLevel: "silent",
      plugins: [singleFile()],
    });
    expect(await readdir(join(root, "dist"))).toEqual(["index.html"]);
    const page = await readFile(join(root, "dist/index.html"), "utf8");
    expect(page).toMatch(/alert\(.late.\)/);
    expect(page).toContain("color:red");
    // What Vite puts in for the files to load first, and fills in at the end.
    expect(page).not.toContain("__VITE_PRELOAD__");
  });
});
