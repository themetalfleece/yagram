import { isBuiltin } from "node:module";
import { dirname, join } from "node:path/posix";
import { z } from "zod";
import { isCodeFile, isUnderTests } from "../code/code-files.ts";
import { withoutComments } from "../code/comments.ts";
import { aliasesOf } from "./aliases.ts";
import { configuredFile, importsIn, packageOf } from "./imports.ts";
import { parseJson } from "./parse-json.ts";
import { pathsByName } from "./paths-by-name.ts";
import { type Places, placesOf } from "./places.ts";
import type {
  FoundWorkspace,
  Repository,
  WorkspaceSource,
} from "./source.types.ts";

const manifestSchema = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  dependencies: z.record(z.string(), z.string()).default({}),
  optionalDependencies: z.record(z.string(), z.string()).default({}),
  peerDependencies: z.record(z.string(), z.string()).default({}),
  devDependencies: z.record(z.string(), z.string()).default({}),
});

/** The name in a manifest that is not shown, which may be a broken one, such as a test's. */
function nameIn(text: string): string | undefined {
  try {
    return z.object({ name: z.string() }).parse(JSON.parse(text)).name;
  } catch {
    return undefined;
  }
}

/** The package a dependency is of, which it can call otherwise: `"ui": "workspace:@acme/ui@*"`. */
function dependencyOf([name, version]: [string, string]): string {
  return (
    /^(?:npm|workspace):(@[^/@]+\/[^/@]+|[a-z][^/@]*(?=@))/i.exec(
      version
    )?.[1] ?? name
  );
}

/** A dependency that is named by where it is, as in `file:../shared`. */
function linkedIn({
  path,
  version,
}: {
  path: string;
  version: string;
}): string | undefined {
  const place = /^(?:(?:file|link|portal):|workspace:(?=\.))(.+?)\/?$/.exec(
    version
  )?.[1];
  return place === undefined ? undefined : join(path, place);
}

/**
 * What only a tool runs, by its path in the workspace: `vite.config.ts`, `vitest.workspace.ts`,
 * `.eslintrc.cjs`, `playwright/fixtures.ts`. Further in, `src/app/app.config.ts` is code of an app.
 */
const OF_TOOLS =
  /^\/?(?:[^/]+\.config\.\w+$|(?:jest|vitest|playwright|\.[\w-]+)\/)|(?:^|\/)(?:vitest\.workspace|\.[\w-]+rc)\.\w+$/;

/**
 * What the modules of a workspace import: the names of packages, and the other workspaces whose files
 * they reach by a path or an alias. Its tests do not count, nor do the configs of its tools.
 */
function importedIn({
  path,
  files,
  read,
  places: known,
  workspaceOf,
  aliasesIn,
}: {
  path: string;
  /** Its own, without those of a workspace inside it. */
  files: string[];
  read: Repository["read"];
  places: Places;
  /** The workspace a path is in, or is. */
  workspaceOf: (path: string) => string | undefined;
  aliasesIn: ReturnType<typeof aliasesOf>;
}): { names: Set<string>; places: Set<string> } {
  const names = new Set<string>();
  const places = new Set<string>();
  const own = files.filter((file) => !isUnderTests(file.slice(path.length)));
  // A theme can be a workspace that only stylesheets import.
  const styled = own.filter((file) =>
    /\.(?:css|less|sass|scss|vue|svelte|astro)$/.test(file)
  );
  for (const file of styled) {
    const text = read(file);
    const styles = /\.(?:vue|svelte|astro)$/.test(file)
      ? [...text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)]
          .map(([, style = ""]) => style)
          .join("\n")
      : text;
    const css = withoutComments({ text: styles, hasHashComments: false });
    const imports = css.matchAll(
      /@(?:import|use|forward|reference)\s+(?:url\(\s*["']?|["'])~?([^"'()\s]+)/g
    );
    for (const [, imported = ""] of imports) {
      names.add(packageOf(imported));
    }
  }
  const modules = own.filter(
    (file) => isCodeFile(file) && !OF_TOOLS.test(file.slice(path.length))
  );
  for (const file of modules) {
    const { aliases } = aliasesIn(dirname(file));
    for (const imported of importsIn({ file, text: read(file) })) {
      // A workspace can have the name of a module of Node, which that import is of.
      if (isBuiltin(imported)) {
        continue;
      }
      const reached = configuredFile({
        path: imported,
        from: file,
        aliases,
        places: known,
      });
      // A folder of its own can have the name of another workspace, or of a package.
      if (reached?.isFound !== true) {
        names.add(packageOf(imported));
      }
      const other =
        reached === undefined ? undefined : workspaceOf(reached.file);
      if (other !== undefined && other !== path) {
        places.add(other);
      }
    }
  }
  return { names, places };
}

/**
 * Every folder with a `package.json`, the root's aside, described by its `description`. One of its
 * dependencies that is another workspace's name is an import, and any other is a library. What a
 * module of the workspace imports counts too where the manifest has it among the development
 * dependencies, as in an app that is bundled, or lacks another workspace, which it can also reach by a
 * path. `isShown` leaves some out, such as the fixtures of tests.
 */
export function npmWorkspaces({
  isShown = () => true,
}: {
  isShown?: ((path: string) => boolean) | undefined;
} = {}): WorkspaceSource {
  return {
    find(repository): FoundWorkspace[] {
      const { files, read } = repository;
      const places = placesOf(files);
      const aliasesIn = aliasesOf(repository);
      const all = files
        .filter((file) => file.endsWith("/package.json"))
        .map((file) => ({ file, path: dirname(file) }));
      const manifests = all
        .filter(({ path }) => isShown(path))
        .map(({ file, path }) => ({
          file,
          path,
          manifest: parseJson({
            file,
            text: read(file),
            schema: manifestSchema,
            hint: "If it is no part of the system, leave it out with isShown.",
          }),
        }));
      const pathByName = pathsByName(
        manifests.map(({ path, manifest }) => ({ path, name: manifest.name }))
      );
      const hidden = new Set(
        all
          .filter(({ path }) => !isShown(path))
          .map(({ file }) => nameIn(read(file)))
      );

      const nameByPath = new Map(
        [...pathByName].map(([name, path]) => [path, name])
      );

      const paths = new Set(all.map(({ path }) => path));
      function workspaceOf(path: string): string | undefined {
        let folder = path;
        while (folder !== "." && !paths.has(folder)) {
          folder = dirname(folder);
        }
        return folder === "." ? undefined : folder;
      }
      const filesByPath = Map.groupBy(files, workspaceOf);

      return manifests.map(({ file, path, manifest }) => {
        function nameOf([name, version]: [string, string]): string {
          const linked = linkedIn({ path, version });
          const other =
            linked === undefined ? undefined : nameByPath.get(linked);
          return other ?? dependencyOf([name, version]);
        }

        const imported = importedIn({
          path,
          files: filesByPath.get(path) ?? [],
          read,
          places,
          workspaceOf,
          aliasesIn,
        });
        const names = [
          ...new Set([
            ...Object.entries({
              ...manifest.dependencies,
              ...manifest.optionalDependencies,
              ...manifest.peerDependencies,
            }).map(nameOf),
            ...Object.entries(manifest.devDependencies)
              .filter(([name]) => imported.names.has(name))
              .map(nameOf),
            ...[...pathByName.keys()].filter(
              (name) => imported.names.has(name) && name !== manifest.name
            ),
          ]),
        ];
        return {
          path,
          description: manifest.description,
          imports: [
            ...new Set([
              ...names.flatMap((name) => pathByName.get(name) ?? []),
              ...[...imported.places].filter(isShown),
            ]),
          ],
          libraries: names.filter(
            (name) => !(pathByName.has(name) || hidden.has(name))
          ),
          manifest: file,
        };
      });
    },
  };
}
