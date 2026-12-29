import {
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import type { Plugin } from "vite";
import { z } from "zod";

/** Where a built page keeps the licenses. A page that is a single file has them in itself. */
export const LICENSES_FILE = "assets/licenses.md";

const manifestSchema = z.object({
  name: z.string(),
  version: z.string().optional(),
  // Some old ones have an object here, and their license is in its own file.
  license: z.string().optional().catch(undefined),
});

const exportsSchema = z.object({
  exports: z.record(z.string(), z.unknown()).optional().catch(undefined),
});

/** An installed package and the text of its license. */
type Licensed = z.infer<typeof manifestSchema> & { text: string };

/** What a license is called, a font's too. Some ask for what is in a NOTICE beside it. */
const LICENSE_NAME = /^(?:un)?(?:licen[cs]e|copying|notice|ofl)s?(?![a-z])/i;

/** The licenses in a package's folder, with the file that its `package.json` names. */
export function licenseTextIn({
  folder,
  license = "",
}: {
  folder: string;
  license?: string | undefined;
}): string {
  const [, named = ""] = /^see licen[cs]e in (.+)$/i.exec(license.trim()) ?? [];
  const own = basename(named).toLowerCase();
  return readdirSync(folder, { withFileTypes: true })
    .filter(
      ({ name }) =>
        // Code can have such a name too: `license.js`.
        name.toLowerCase() === own ||
        (LICENSE_NAME.test(name) && !/\.(?:[cm]?[jt]s|json|map)$/i.test(name))
    )
    .map(({ name }) => join(folder, name))
    .filter((path) => statSync(path).isFile())
    .map((path) => readFileSync(path, "utf8").trim())
    .join("\n\n");
}

/** The installed package a file is of, or nothing for one of the repository's own. */
function packageOf(file: string): Licensed | undefined {
  // Some have a `package.json` further in that names nothing.
  for (
    let folder = file;
    /[\\/]node_modules[\\/]/.test(folder);
    folder = dirname(folder)
  ) {
    const path = join(folder, "package.json");
    const manifest = existsSync(path)
      ? manifestSchema.safeParse(JSON.parse(readFileSync(path, "utf8"))).data
      : undefined;
    if (manifest !== undefined) {
      const { license } = manifest;
      return { ...manifest, text: licenseTextIn({ folder, license }) };
    }
  }
  return undefined;
}

const STYLESHEET = /\.(?:css|less|sass|scss)(?:$|\?)/;

/** Finds what a stylesheet names in a way of the project's own, such as `@/styles/a.css`. */
type Resolve = (named: {
  name: string;
  folder: string;
}) => Promise<string | undefined>;

/** The files a stylesheet brings in, such as another one or a font, by its path or a package's name. */
export async function filesNamedIn({
  css: written,
  folder,
  resolve,
}: {
  css: string;
  folder: string;
  resolve: Resolve;
}): Promise<string[]> {
  const css = written.replace(/\/\*[\s\S]*?\*\//g, "");
  // One statement of Sass can name several, on lines of their own.
  const statements = css.matchAll(
    /@(?:config|forward|import|plugin|use)\s+((?:,\s*\n|[^;{\n])+)/g
  );
  const strings = [...statements].flatMap(([, named = ""]) => [
    ...named.matchAll(/["']([^"']+)["']/g),
  ]);
  const addresses = css.matchAll(/\burl\(\s*["']?([^"')\s]+)/g);
  const names = [...strings, ...addresses]
    // A font can be asked for with a version: `a.woff2?v=4`.
    .map(([, name = ""]) => name.replace(/^pkg:|(?<=.)[?#].*$/g, ""))
    .filter((name) => !/^(?:[a-z]+:|\/\/|#)/i.test(name));
  const files = await Promise.all(
    names.map(async (name) => {
      const here = filesOf({ name: name.replace(/^~/, ""), folder });
      const there =
        here.length === 0 ? await resolve({ name, folder }) : undefined;
      return there === undefined ? here : [there];
    })
  );
  return files.flat().filter((file) => existsSync(file));
}

/** The file with a name, beside a stylesheet or in an installed package, with that package. */
function filesOf({ name, folder }: { name: string; folder: string }): string[] {
  if (name.startsWith("/")) {
    return [];
  }
  const beside = styleAt(join(folder, name));
  if (beside !== undefined) {
    return [beside];
  }
  // A package can be named alone, and is then a folder.
  const [home = "", place = ""] =
    /^((?:@[^/]+\/)?[^/]+)\/?(.*)$/.exec(name)?.slice(1) ?? [];
  for (let each = folder; each !== dirname(each); each = dirname(each)) {
    const installed = join(each, "node_modules", home);
    if (existsSync(installed)) {
      // What a package needs itself is beside its real folder, where pnpm links to it.
      const real = realpathSync(installed);
      return [real, ...styleIn({ installed: real, place })];
    }
  }
  return [];
}

/** The file of an installed package that a stylesheet names, where it is or where its `exports` say. */
function styleIn({
  installed,
  place,
}: {
  installed: string;
  place: string;
}): string[] {
  const manifest = join(installed, "package.json");
  const { exports = {} } = existsSync(manifest)
    ? (exportsSchema.safeParse(JSON.parse(readFileSync(manifest, "utf8")))
        .data ?? {})
    : {};
  const named = place === "" ? "." : `./${place}`;
  // An export can stand for many files: `"./*.css": "./src/*.css"`.
  const matching = Object.entries(exports).flatMap(([name, exported]) => {
    const [start = "", end] = name.split("*");
    const isNamed =
      end !== undefined &&
      named.length > start.length + end.length &&
      named.startsWith(start) &&
      named.endsWith(end);
    const part = isNamed
      ? named.slice(start.length, named.length - end.length)
      : "";
    return isNamed
      ? pathsIn(exported).map((path) => path.replaceAll("*", part))
      : [];
  });
  return [place, ...pathsIn(exports[named]), ...matching]
    .map((path) => styleAt(join(installed, path)))
    .filter((path) => path !== undefined);
}

/** A stylesheet's file, whose ending or first `_` can be left out in Sass and Less. */
function styleAt(path: string): string | undefined {
  const inFolder = join(path, "index");
  const partials = [path, inFolder].map((each) =>
    join(dirname(each), `_${basename(each)}`)
  );
  const named = [path, ...partials, inFolder].flatMap((each) =>
    [".scss", ".sass", ".less", ".css"].map((ending) => `${each}${ending}`)
  );
  const isFolder = existsSync(path) && statSync(path).isDirectory();
  const files = isFolder ? [...named, path] : [path, ...partials, ...named];
  return files.find((file) => existsSync(file));
}

/** Every path an export names, whatever it asks for: `{ "style": "./a.css", "default": "./a.js" }`. */
function pathsIn(exported: unknown): string[] {
  if (typeof exported === "string") {
    return [exported];
  }
  return typeof exported === "object" && exported !== null
    ? Object.values(exported).flatMap(pathsIn)
    : [];
}

/** The same of the stylesheets it brings in, and of theirs. `found` holds what is seen already. */
async function addFilesNamedIn({
  css,
  folder,
  found,
  resolve,
}: {
  css: string;
  folder: string;
  found: Set<string>;
  resolve: Resolve;
}) {
  for (const file of await filesNamedIn({ css, folder, resolve })) {
    if (found.has(file)) {
      continue;
    }
    found.add(file);
    if (STYLESHEET.test(file) && statSync(file).isFile()) {
      const text = readFileSync(file, "utf8");
      await addFilesNamedIn({
        css: text,
        folder: dirname(file),
        found,
        resolve,
      });
    }
  }
}

/**
 * Puts the licenses of what a page is made with beside it, since most ask to go where a copy goes:
 * of its code, and of the styles and fonts that a theme brings in.
 */
export function licenses(): Plugin {
  const styled = new Set<string>();
  return {
    name: "yagram-licenses",
    // A stylesheet that another imports is no module of its own, so it is found by what that says.
    transform: {
      order: "pre",
      filter: { id: STYLESHEET },
      async handler(css, id) {
        await addFilesNamedIn({
          css,
          folder: dirname(id),
          found: styled,
          // Asked as a script beside it, since the names of a `tsconfig.json` are for those.
          resolve: async ({ name, folder }) => {
            // It throws for a package that says it has no such file.
            const file = await this.resolve(
              name,
              join(folder, "style.ts")
            ).catch(() => null);
            return file?.external === false
              ? file.id.replace(/\?.*$/, "")
              : undefined;
          },
        });
      },
    },
    generateBundle(_, bundle) {
      const code = Object.values(bundle).flatMap((output) =>
        output.type === "chunk" ? Object.keys(output.modules) : []
      );
      const found = new Map<string, Licensed>();
      for (const file of [...code, ...styled]) {
        const licensed = packageOf(file.replace(/^\0|\?.*$/g, ""));
        if (licensed !== undefined) {
          const { name, version = "" } = licensed;
          found.set(`${name} ${version}`, licensed);
        }
      }
      const texts = [...found]
        .toSorted(([first], [second]) => first.localeCompare(second))
        .map(([title, { license = "no license named", text }]) =>
          [`## ${title} (${license})`, text].join("\n\n").trim()
        );
      this.emitFile({
        type: "asset",
        fileName: LICENSES_FILE,
        source: `${["# Licenses of what this page is made with", ...texts].join("\n\n")}\n`,
      });
    },
  };
}
