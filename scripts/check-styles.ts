// Fails on what VS Code warns of in a stylesheet, which Biome does not know, such as a prefixed property
// without its standard one. `pnpm lint` runs it.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import languages from "vscode-css-languageservice";

/** What the editor warns of in a stylesheet, a line for each. */
export function findStyleProblems({
  file,
  css,
}: {
  file: string;
  css: string;
}): string[] {
  const service = languages.getCSSLanguageService();
  service.configure({
    validate: true,
    // CSS Modules has it, and the editor does not know it.
    lint: { validProperties: ["composes"] },
  });
  const document = languages.TextDocument.create(file, "css", 1, css);
  return service
    .doValidation(document, service.parseStylesheet(document))
    .map(({ range, message }) => `${file}:${range.start.line + 1} ${message}`);
}

if (import.meta.main) {
  const { stdout } = spawnSync(
    "git",
    ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "*.css"],
    { encoding: "utf8" }
  );
  // One that is deleted and not yet staged is still listed.
  const files = stdout.split("\0").filter((file) => file && existsSync(file));
  if (files.length === 0) {
    throw new Error(
      "Git lists no stylesheet. Run it from the repository's root."
    );
  }
  const problems = files.flatMap((file) =>
    findStyleProblems({ file, css: readFileSync(file, "utf8") })
  );
  for (const problem of problems) {
    console.error(problem);
  }
  if (problems.length > 0) {
    process.exitCode = 1;
  }
}
