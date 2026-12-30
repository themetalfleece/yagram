import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadMap } from "../config/load-map.ts";
import { field, occurrence } from "../testing/scip.ts";
import { writeIndex } from "./write-index.ts";

let root: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "yagram-")));
  spawnSync("git", ["init", "--quiet"], { cwd: root });
});

afterEach(() => {
  rmSync(root, { recursive: true });
});

function write({ file, text }: { file: string; text: string | Buffer }) {
  mkdirSync(join(root, file, ".."), { recursive: true });
  writeFileSync(join(root, file), text);
}

/** An index of the whole repository, in which one file of the service uses another. */
function indexOf(folder: string): Buffer {
  return Buffer.concat([
    field(1, field(3, pathToFileURL(root).href)),
    field(
      2,
      Buffer.concat([
        field(1, `${folder}shop/orders/place.py`),
        occurrence({ symbol: "py shop billing/charge().", roles: 8 }),
      ])
    ),
    field(
      2,
      Buffer.concat([
        field(1, `${folder}shop/billing/charge.py`),
        occurrence({ symbol: "py shop billing/charge().", roles: 1 }),
      ])
    ),
    field(2, field(1, "other/shop/a.py")),
  ]);
}

describe("writeIndex", () => {
  it.each([
    {
      what: "a map of the whole repository",
      service: "",
      map: "docs/system-map",
      top: undefined,
      connections: undefined,
    },
    {
      what: "a map in another folder",
      service: "",
      map: "docs/map",
      top: undefined,
      connections: "docs/map/connections.txt",
    },
    {
      what: "a map in the project it is of",
      service: "services/api/",
      map: "services/api/docs/system-map",
      top: "../..",
      connections: undefined,
    },
    {
      what: "a map beside the project it is of",
      service: "services/api/",
      map: "docs/system-map",
      top: "../../services/api",
      connections: "connections.txt",
    },
  ])(
    "writes what the source of $what reads",
    async ({ service, map, top, connections }) => {
      write({ file: `${service}shop/orders/place.py`, text: "" });
      write({ file: `${service}shop/billing/charge.py`, text: "" });
      write({ file: "index.scip", text: indexOf(service) });
      const source = JSON.stringify({ folder: "shop", connections });
      const sections =
        '[{ kind: "catalog", id: "parts", title: "Parts", noun: "part", show: { as: "diagram" }, descriptions: { orders: "Orders.", billing: "Money." }, source }]';
      write({
        file: `${map}/map.config.mjs`,
        text: `import { indexedFolders } from "yagram/sources/indexed";
const source = indexedFolders(${source});
export default { title: "Shop", root: ${JSON.stringify(top)}, codebase: { sections: ${sections} } };`,
      });
      const folder = join(root, map);
      const said = await writeIndex({
        folder,
        scip: [join(root, "index.scip")],
      });
      expect(said).toContain("of 2 files");
      expect(said.includes("Name it in the config")).toBe(
        connections !== undefined
      );
      expect(said).toContain(connections ?? "");
      const { problems, items } = await loadMap(folder);
      expect(problems).toEqual([]);
      expect([...items.values()].flat()).toContainEqual({
        name: "orders",
        uses: ["billing"],
      });
    }
  );

  it("tells of the uses it can settle for no folder", async () => {
    const symbol = "scip-python python shop 0.1.0 shop/Money#";
    const paths = ["shop/billing/a.py", "shop/mail/b.py", "shop/orders/c.py"];
    for (const file of paths) {
      write({ file, text: "" });
    }
    write({
      file: "index.scip",
      text: Buffer.concat([
        field(1, field(3, pathToFileURL(root).href)),
        ...paths.map((path) =>
          field(
            2,
            Buffer.concat([
              field(1, path),
              occurrence({ symbol, roles: path.endsWith("c.py") ? 8 : 1 }),
            ])
          )
        ),
      ]),
    });
    write({
      file: "docs/system-map/map.config.mjs",
      text: 'export default { title: "Shop" };',
    });
    const said = await writeIndex({
      folder: join(root, "docs/system-map"),
      scip: [join(root, "index.scip")],
    });
    expect(said).toContain(
      "- shop/orders/c.py uses shop/Money#, of shop/billing/a.py, shop/mail/b.py\n"
    );
  });

  it("refuses an index of none of the files the map is of", async () => {
    write({ file: "other/shop/a.py", text: "" });
    write({ file: "services/api/a.py", text: "" });
    write({ file: "index.scip", text: indexOf("services/api/") });
    write({
      file: "docs/system-map/map.config.mjs",
      text: 'export default { title: "Shop", root: "../../services/api" };',
    });
    await expect(
      writeIndex({
        folder: join(root, "docs/system-map"),
        scip: [join(root, "index.scip")],
      })
    ).rejects.toThrow("no file of services/api, which the map is of");
    expect(() =>
      readFileSync(join(root, "services/api/connections.txt"))
    ).toThrow("ENOENT");
  });
});
