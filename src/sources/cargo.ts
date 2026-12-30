import { dirname, join } from "node:path/posix";
import { parse } from "smol-toml";
import { z } from "zod";
import { pathsByName } from "./paths-by-name.ts";
import type { FoundWorkspace, WorkspaceSource } from "./source.types.ts";

const inherited = z.object({ workspace: z.literal(true) });

const dependencySchema = z.union([
  z.string(),
  z.object({
    path: z.string().optional(),
    package: z.string().optional(),
    workspace: z.boolean().optional(),
  }),
]);

const dependenciesSchema = z.record(z.string(), dependencySchema).default({});

/** What a crate is built with. What only its tests need is not read. */
const listsSchema = z.object({
  dependencies: dependenciesSchema,
  "build-dependencies": dependenciesSchema,
  // As Cargo takes it before the edition of 2024.
  build_dependencies: dependenciesSchema,
});

const crateSchema = z
  .object({
    name: z.string(),
    description: z.union([z.string(), inherited]).optional(),
    workspace: z.string().optional(),
  })
  .optional();

const manifestSchema = listsSchema.extend({
  package: crateSchema,
  // What Cargo called it first, and takes before the edition of 2024.
  project: crateSchema,
  target: z.record(z.string(), listsSchema).default({}),
  workspace: z
    .object({
      dependencies: dependenciesSchema,
      package: z.object({ description: z.string().optional() }).default({}),
    })
    .optional(),
  patch: z.record(z.string(), dependenciesSchema).default({}),
});

type Manifest = z.infer<typeof manifestSchema>;
type Dependency = z.infer<typeof dependencySchema>;

function parseManifest({
  file,
  text,
}: {
  file: string;
  text: string;
}): Manifest {
  try {
    return manifestSchema.parse(parse(text));
  } catch (error) {
    const reason =
      error instanceof z.ZodError
        ? z.prettifyError(error)
        : String(error instanceof Error ? error.message : error);
    throw new Error(
      `${file} is not as expected: ${reason.trim()}\nIf it is no part of the system, leave it out with isShown.`
    );
  }
}

/** A folder and those it is in, up to the repository's root, which is `.`. */
function foldersAbove(path: string): string[] {
  return path === "." ? ["."] : [path, ...foldersAbove(dirname(path))];
}

/**
 * Every crate of a repository of Rust, described by its `description`, and which others it depends
 * on, by its `Cargo.toml`: also under another name, for one system only, for its build script, by a
 * feature, or as the workspace says. What only its tests need does not count. A crate at the
 * repository's root is one of them. `isShown` leaves some out, such as a crate that fuzzes another.
 */
export function cargoWorkspaces({
  isShown = () => true,
}: {
  isShown?: ((path: string) => boolean) | undefined;
} = {}): WorkspaceSource {
  return {
    find({ files, read }): FoundWorkspace[] {
      const manifests = new Map(
        files
          .filter((file) => /(?:^|\/)Cargo\.toml$/.test(file))
          .flatMap((file) => {
            const path = dirname(file);
            try {
              const manifest = parseManifest({ file, text: read(file) });
              return [[path, { file, manifest }] as const];
            } catch (error) {
              // One that is not shown may be a broken one, such as a test's.
              if (isShown(path)) {
                throw error;
              }
              return [];
            }
          })
      );
      const crates = [...manifests].flatMap(([path, { file, manifest }]) => {
        const own = manifest.package ?? manifest.project;
        // One that is not shown can still say what the others inherit.
        return own === undefined || !isShown(path)
          ? []
          : [{ path, file, manifest, own }];
      });
      const paths = new Set(crates.map(({ path }) => path));
      // Says so when two have one name, which Cargo refuses in one workspace.
      pathsByName(crates.map(({ path, own }) => ({ path, name: own.name })));

      return crates.map(({ path, file, manifest, own }) => {
        const above =
          own.workspace === undefined
            ? foldersAbove(path)
            : [join(path, own.workspace)];
        const root = above.find(
          (folder) => manifests.get(folder)?.manifest.workspace !== undefined
        );
        const workspace =
          root === undefined
            ? undefined
            : manifests.get(root)?.manifest.workspace;

        // A patch puts a crate of the repository in the place of the published one.
        const patches = new Map(
          Object.values(manifests.get(root ?? path)?.manifest.patch ?? {})
            .flatMap((crates) => Object.entries(crates))
            .flatMap(([name, patch]): [string, string][] =>
              typeof patch === "object" && patch.path !== undefined
                ? [[patch.package ?? name, join(root ?? path, patch.path)]]
                : []
            )
        );

        /** Where a dependency is, and what its crate is called. */
        function placeOf([name, dependency]: [string, Dependency]): {
          name: string;
          folder: string | undefined;
        } {
          const isInherited =
            typeof dependency === "object" && dependency.workspace === true;
          const said = isInherited ? workspace?.dependencies[name] : dependency;
          const from = isInherited ? (root ?? path) : path;
          const { package: called = name, path: place } =
            typeof said === "object" ? said : {};
          return {
            name: called,
            folder:
              place === undefined ? patches.get(called) : join(from, place),
          };
        }

        const places = [manifest, ...Object.values(manifest.target)]
          .flatMap((lists) => [
            ...Object.entries(lists.dependencies),
            ...Object.entries(lists["build-dependencies"]),
            ...Object.entries(lists.build_dependencies),
          ])
          .map(placeOf)
          .map(({ name, folder }) => ({
            name,
            folder: folder?.replace(/(?<=.)\/$/, ""),
          }));
        const { description } = own;
        return {
          path,
          title: path === "." ? own.name : undefined,
          description:
            typeof description === "object"
              ? workspace?.package.description
              : description,
          imports: [
            ...new Set(
              places.flatMap(({ folder }) =>
                folder !== undefined && folder !== path && paths.has(folder)
                  ? [folder]
                  : []
              )
            ),
          ],
          libraries: [
            ...new Set(
              places.flatMap(({ name, folder }) =>
                folder === undefined ? [name] : []
              )
            ),
          ],
          manifest: file,
        };
      });
    },
  };
}
