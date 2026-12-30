import { describe, expect, it } from "vitest";
import { isTestFile } from "../code/code-files.ts";
import { field, occurrence } from "../testing/scip.ts";
import {
  CONNECTIONS,
  connectionsIn,
  parseConnections,
  writeConnections,
} from "./connections.ts";
import { indexedFolders } from "./indexed.ts";
import { readIndex } from "./scip-index.ts";

const INDEX = Buffer.concat([
  field(1, Buffer.concat([field(1, 0), field(3, "file:///work/shop")])),
  field(
    2,
    Buffer.concat([
      field(4, "go"),
      field(1, "orders/place.go"),
      occurrence({ symbol: "go shop orders/Place().", roles: 1 }),
      occurrence({ symbol: "go shop billing/Charge().", roles: 8 }),
      occurrence({ symbol: "local 1", roles: 1 }),
      occurrence({ symbol: "ts shop `types.ts`/global/Window#", roles: 0 }),
      occurrence({
        symbol: "rust-analyzer cargo shop 0.1.0 bin/shop/",
        roles: 0,
      }),
    ])
  ),
  field(
    2,
    Buffer.concat([
      field(1, "billing/charge.go"),
      occurrence({ symbol: "go shop billing/Charge().", roles: 5 }),
    ])
  ),
]);

describe("readIndex", () => {
  it("reads what each file defines and uses, in any order of the fields", () => {
    expect(readIndex({ bytes: INDEX })).toEqual({
      root: "file:///work/shop",
      files: [
        {
          path: "orders/place.go",
          defines: ["go shop orders/Place()."],
          uses: ["go shop billing/Charge()."],
        },
        {
          path: "billing/charge.go",
          defines: ["go shop billing/Charge()."],
          uses: [],
        },
      ],
    });
  });

  it("leaves out what is in a test, however an indexer writes the line", () => {
    const line = (number: number) => field(1, number);
    const places = [
      field(1, Buffer.from([7, 0, 3])),
      field(8, Buffer.concat([line(7), field(2, 1)])),
      field(9, line(7)),
      // A line of 0 is not written.
      field(8, field(2, 1)),
    ];
    const uses = places.map((place, index) =>
      field(2, Buffer.concat([place, field(2, `rust a use${index}`)]))
    );
    const bytes = Buffer.concat([
      field(1, field(3, "file:///work")),
      field(2, Buffer.concat([...uses, field(1, "a.rs")])),
    ]);
    const { files } = readIndex({
      bytes,
      testsOf: (root) => (place) =>
        root === "file:///work" && place.path === "a.rs" && place.line === 7,
    });
    expect(files.flatMap((file) => file.uses)).toEqual(["rust a use3"]);
  });

  it("refuses an index that is cut off", () => {
    expect(() => readIndex({ bytes: INDEX.subarray(0, -3) })).toThrow(
      "ends in the middle"
    );
  });
});

/** What a file uses of a symbol that others define, and whether that is unsettled. */
function connectionOf({
  by,
  symbol = "pkg/",
  definers,
  also = [],
}: {
  by: string;
  symbol?: string;
  definers: string[];
  /** The files whose own symbols it uses too. */
  also?: string[];
}) {
  const files = definers.map((path) => ({
    path,
    defines: [symbol, path],
    uses: [],
  }));
  const user = { path: by, defines: [], uses: [symbol, ...also] };
  const { connections: found, unsettled } = connectionsIn([[...files, user]]);
  return { uses: found.get(by), unsettled };
}

describe("the file of connections", () => {
  const { connections } = connectionsIn([readIndex({ bytes: INDEX }).files]);

  it("comes back as it was written", () => {
    expect(connections).toEqual(
      new Map([
        ["billing/charge.go", []],
        ["orders/place.go", ["billing/charge.go"]],
      ])
    );
    expect(parseConnections(writeConnections(connections))).toEqual(
      connections
    );
  });

  it("names the folder for what several files of it define", () => {
    expect(
      connectionOf({
        by: "src/orders/c.go",
        definers: ["src/pay/a.go", "src/pay/b.go"],
      })
    ).toEqual({ uses: ["src/pay/"], unsettled: [] });
    expect(
      connectionOf({
        by: "src/orders/c.go",
        definers: ["src/pay/a.go", "src/pay/in/b.go"],
      })
    ).toEqual({ uses: ["src/pay/"], unsettled: [] });
  });

  it("names no folder where a file of it is known, or for what stands beside the user", () => {
    expect(
      connectionOf({
        by: "src/orders/c.go",
        definers: ["src/pay/a.go", "src/pay/b.go"],
        also: ["src/pay/b.go"],
      })
    ).toEqual({ uses: ["src/pay/b.go"], unsettled: [] });
    expect(connectionOf({ by: "c.go", definers: ["a.go", "b.go"] })).toEqual({
      uses: [],
      unsettled: [],
    });
  });

  it("tells of what files of several folders define", () => {
    const definers = ["src/pay/a.ts", "src/mail/b.ts"];
    const [path, symbol] = ["src/orders/c.ts", "Money#"];
    expect(connectionOf({ by: path, symbol, definers })).toEqual({
      uses: [],
      unsettled: [{ path, symbol, definers }],
    });
    // One of a type's parts is known, and the other can be meant too.
    expect(
      connectionOf({ by: path, symbol, definers, also: ["src/pay/a.ts"] })
    ).toEqual({
      uses: ["src/pay/a.ts"],
      unsettled: [{ path, symbol, definers }],
    });
    // A namespace is mentioned with whatever is used of it.
    expect(
      connectionOf({ by: path, definers, also: ["src/pay/a.ts"] })
    ).toEqual({
      uses: ["src/pay/a.ts"],
      unsettled: [],
    });
  });

  it("keeps two parts with files of the same names apart, and joins two that share", () => {
    const parts = ["a", "b"].map((part) => [
      { path: `${part}/store.py`, defines: ["app.store/"], uses: [] },
      { path: `${part}/place.py`, defines: [], uses: ["app.store/"] },
    ]);
    const other = { path: "c/use.py", defines: [], uses: ["app.store/"] };
    const { connections: both, unsettled } = connectionsIn([...parts, [other]]);
    expect(both.get("a/place.py")).toEqual(["a/store.py"]);
    expect(both.get("b/place.py")).toEqual(["b/store.py"]);
    expect(both.get("c/use.py")).toEqual([]);
    expect(unsettled).toEqual([
      {
        path: "c/use.py",
        symbol: "app.store/",
        definers: ["a/store.py", "b/store.py"],
      },
    ]);
    const [first = []] = parts;
    expect(connectionsIn([first, [other]]).connections.get("c/use.py")).toEqual(
      ["a/store.py"]
    );
  });
});

describe("indexedFolders", () => {
  const TEXT = writeConnections(
    new Map([
      ["src/billing/charge.go", []],
      ["src/orders/place.go", ["src/billing/charge.go"]],
      ["src/orders/place_test.go", ["src/mail/send.go"]],
      ["src/mail/send.go", []],
    ])
  );
  const FILES = [
    CONNECTIONS,
    "src/billing/charge.go",
    "src/mail/send.go",
    "src/new/later.go",
    "src/orders/place.go",
    "src/orders/place_test.go",
    "src/pictures/a.png",
  ];
  function find(files: string[]) {
    return indexedFolders({ folder: "src" }).find({
      root: "/",
      files,
      read: () => TEXT,
    });
  }

  it("draws what the files of a folder use, and leaves tests and pictures out", () => {
    expect(find(FILES)).toEqual([
      { name: "billing", uses: [] },
      { name: "mail", uses: [] },
      { name: "new", uses: [] },
      { name: "orders", uses: ["billing"] },
    ]);
  });

  it("draws the use of a folder of which no file is known", () => {
    const uses = new Map([
      ["src/orders/place.go", ["src/billing/"]],
      ["src/billing/charge.go", []],
    ]);
    const found = indexedFolders({ folder: "src" }).find({
      root: "/",
      files: [CONNECTIONS, ...uses.keys()],
      read: () => writeConnections(uses),
    });
    expect(found).toContainEqual({ name: "orders", uses: ["billing"] });
  });

  it("takes a file beside the folders for a thing where a file is a module", () => {
    const uses = new Map([
      ["src/main.rs", ["src/mailer.rs", "src/wait/long.rs"]],
      ["src/lib.rs", ["src/mailer.rs"]],
      ["src/mailer.rs", []],
      ["src/mailer/template.rs", ["src/wait.rs"]],
      ["src/wait.rs", []],
      ["src/wait/long.rs", []],
      ["src/help.go", ["src/mailer.rs"]],
    ]);
    const found = indexedFolders({ folder: "src" }).find({
      root: "/",
      files: [CONNECTIONS, ...uses.keys()],
      read: () => writeConnections(uses),
    });
    expect(found).toEqual([
      { name: "main", uses: ["mailer", "wait"] },
      { name: "mailer", uses: ["wait"] },
      { name: "wait", uses: [] },
    ]);
  });

  it("leaves out the files that Rust has for its tests alone", () => {
    const texts: Record<string, string> = {
      "src/lib.rs": "#[cfg(test)]\nmod testutil;\nmod store;",
      "src/testutil.rs": "",
      "src/store.rs": '#[cfg(test)]\n#[path = "store_tests.rs"]\nmod tests;\n',
      "src/store_tests.rs": "",
    };
    const uses = new Map([
      ["src/store.rs", []],
      ["src/store_tests.rs", ["src/store.rs"]],
      ["src/testutil.rs", []],
    ]);
    const found = indexedFolders({ folder: "src" }).find({
      root: "/",
      files: [CONNECTIONS, ...Object.keys(texts)],
      read: (path) => texts[path] ?? writeConnections(uses),
    });
    expect(found).toEqual([{ name: "store", uses: [] }]);
  });

  it("asks for a new index when a file is gone, and for one when there is none", () => {
    expect(() =>
      find(FILES.filter((file) => file !== "src/mail/send.go"))
    ).toThrow("it has src/mail/send.go, which is gone");
    expect(() => find([])).toThrow("yagram index");
  });
});

describe("isTestFile", () => {
  it.each([
    "a/place_test.go",
    "a/test_place.py",
    "src/test/java/shop/Place.java",
    "app/PlaceTest.kt",
    "app/PlaceTests.cs",
    "spec/models/place_spec.rb",
    "src/place.test.ts",
    "a/conftest.py",
    "tests/helpers.py",
    "spec/support/login.rb",
    "app/PlaceSpec.kt",
    "crates/a/tests/all.rs",
  ])("takes %s for a test", (path) => {
    expect(isTestFile(path)).toBe(true);
  });

  it.each([
    "app/latest.py",
    "src/contest/entry.go",
    "app/Request.java",
    "app/attestation.rs",
    "src/Latest.kt",
    "internal/spec/pod_spec.go",
    "src/spec/mod.rs",
    "app/spec/x.py",
    "src/Specifications/OrderByIdSpec.cs",
    "src/main/java/jobs/JobSpec.java",
    "src/cluster_spec.h",
  ])("takes %s for none", (path) => {
    expect(isTestFile(path)).toBe(false);
  });
});
