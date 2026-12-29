/** Finds the yagram that is installed beside a map, which may not be the one that was started. */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import { parseJson } from "../sources/parse-json.ts";

const manifestSchema = z.object({ version: z.string() });

/** The version in a package's folder. */
export function versionIn(folder: string): string {
  const file = join(folder, "package.json");
  return parseJson({
    file,
    text: readFileSync(file, "utf8"),
    schema: manifestSchema,
  }).version;
}

/**
 * The command of the yagram a map in `folder` was installed with, when it has another version than
 * `version`. `npx` started elsewhere in the repository takes the newest one there is, whose check
 * would ask for a newer skill than the one the map's own accepts.
 */
export function otherVersionBeside({
  folder,
  version,
}: {
  folder: string;
  version: string;
}): string | undefined {
  const installed = join(folder, "node_modules/yagram");
  if (existsSync(join(installed, "package.json"))) {
    const command = join(installed, "dist/cli/cli.js");
    return versionIn(installed) !== version && existsSync(command)
      ? command
      : undefined;
  }
  const parent = dirname(folder);
  return parent === folder
    ? undefined
    : otherVersionBeside({ folder: parent, version });
}
