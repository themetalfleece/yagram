import { describe, expect, it } from "vitest";
import { exampleRepository } from "../testing/example.ts";
import { cargoWorkspaces } from "./cargo.ts";

const FILES = {
  "Cargo.toml": `[package]
name = "shop"
description = "The command."

[dependencies]
orders = { path = "crates/orders/", features = ["slow"] }

[target.'cfg(unix)'.dependencies.signals]
version = "1"

[target.'cfg(windows)'.dependencies]
wide = { package = "shop-wide", path = "crates/wide" }

[build-dependencies]
codes = { path = "crates/codes" }

[dev-dependencies]
fixtures = { path = "crates/fixtures" }

[workspace]
members = ["crates/*"]

[workspace.package]
description = "A part of the shop."

[workspace.dependencies]
codes = { path = "crates/codes" }
serde = "1"
`,
  "crates/orders/Cargo.toml": `[package]
name = "orders"
description.workspace = true

[dependencies]
codes = { workspace = true, optional = true }
serde.workspace = true
json = { package = "serde_json", version = "1" }
`,
  "crates/codes/Cargo.toml":
    '[package]\nname = "codes"\ndescription = """\nThe codes."""',
  "crates/wide/Cargo.toml": '[package]\nname = "shop-wide"',
  "crates/fixtures/Cargo.toml": '[package]\nname = "fixtures"',
};

describe("cargoWorkspaces", () => {
  it("finds every crate, and what each depends on however its manifest says so", () => {
    const found = cargoWorkspaces().find(exampleRepository(FILES));
    expect(found).toContainEqual({
      path: ".",
      title: "shop",
      description: "The command.",
      imports: ["crates/orders", "crates/codes", "crates/wide"],
      libraries: ["signals"],
      manifest: "Cargo.toml",
    });
    expect(found).toContainEqual({
      path: "crates/orders",
      title: undefined,
      description: "A part of the shop.",
      imports: ["crates/codes"],
      libraries: ["serde", "serde_json"],
      manifest: "crates/orders/Cargo.toml",
    });
    expect(found).toHaveLength(5);
  });

  it("leaves a hidden crate out, also of what the others depend on", () => {
    const found = cargoWorkspaces({
      isShown: (path) => path !== "crates/codes",
    }).find(exampleRepository(FILES));
    expect(found.map(({ path }) => path)).not.toContain("crates/codes");
    const orders = found.find(({ path }) => path === "crates/orders");
    expect(orders?.imports).toEqual([]);
    expect(orders?.libraries).not.toContain("codes");
  });

  it("lets a hidden root say what its crates inherit, and passes over a broken hidden one", () => {
    const files = { ...FILES, "fuzz/Cargo.toml": "[package" };
    const found = cargoWorkspaces({
      isShown: (path) => path.startsWith("crates/"),
    }).find(exampleRepository(files));
    expect(found).toHaveLength(4);
    expect(found).toContainEqual(
      expect.objectContaining({
        path: "crates/orders",
        description: "A part of the shop.",
        imports: ["crates/codes"],
      })
    );
  });

  it("follows a patch to the crate that stands in for the published one", () => {
    const files = {
      "Cargo.toml":
        '[workspace]\nmembers = ["a", "b"]\n[patch.crates-io]\nb = { path = "b" }',
      "a/Cargo.toml": '[package]\nname = "a"\n[dependencies]\nb = "1"',
      "b/Cargo.toml": '[package]\nname = "b"',
    };
    const [a] = cargoWorkspaces().find(exampleRepository(files));
    expect(a).toMatchObject({ imports: ["b"], libraries: [] });
  });

  it("names the manifest it cannot read", () => {
    const files = { "crates/a/Cargo.toml": "[package\nname = 1" };
    expect(() => cargoWorkspaces().find(exampleRepository(files))).toThrow(
      /^crates\/a\/Cargo\.toml is not as expected: .*isShown\.$/s
    );
  });
});

describe("the manifests of older editions of Rust", () => {
  it("reads the names that Cargo still takes in them", () => {
    const found = cargoWorkspaces().find(
      exampleRepository({
        "a/Cargo.toml":
          '[project]\nname = "a"\n\n[build_dependencies]\nb = { path = "../b" }\n',
        "b/Cargo.toml": '[package]\nname = "b"\n',
      })
    );
    expect(found).toMatchObject([
      { path: "a", imports: ["b"] },
      { path: "b", imports: [] },
    ]);
  });
});
