import { beforeAll, describe, expect, it } from "vitest";
import { isTestFile } from "../code/code-files.ts";
import { loadGrammars } from "../code/lists/grammars.ts";
import { exampleRepository } from "../testing/example.ts";
import { rustTestsIn } from "./rust-tests.ts";

const LIB = `use crate::store::Store;

#[cfg(test)]
mod testutil;

pub fn save() {}

#[cfg(any(test, feature = "slow"))]
pub fn wait() {}

#[cfg(test)]
#[allow(unused)]
mod tests {
    use regex::Regex;
    mod fixtures;

    #[test]
    fn saves() {}
}

pub fn load() {}
`;

const FILES = {
  "crates/a/src/lib.rs": LIB,
  "crates/a/src/testutil.rs": "use regex::Regex;",
  "crates/a/src/testutil/more.rs": "use regex::Regex;",
  "crates/a/src/fixtures.rs": "use a::B;",
  "crates/a/src/both.rs":
    '#[cfg(all(feature = "x", test))]\nmod tests {}\nuse a::B;',
  "crates/a/src/store.rs": "#[cfg(test)]\nmod tests;\nuse a::B;",
  "crates/a/src/store/tests.rs": "use regex::Regex;",
  "crates/a/src/only.rs": "#![cfg(test)]\nuse regex::Regex;",
};

describe("rustTestsIn", () => {
  beforeAll(() => loadGrammars(["lib.rs"]));

  it("finds the tests among the code, and the files that are for tests alone", () => {
    const isInTests = rustTestsIn(exampleRepository(FILES));
    function linesOf(path: keyof typeof FILES): string[] {
      return FILES[path]
        .split("\n")
        .filter((text, line) => text !== "" && !isInTests({ path, line }));
    }
    expect(linesOf("crates/a/src/lib.rs")).toEqual([
      "use crate::store::Store;",
      "pub fn save() {}",
      '#[cfg(any(test, feature = "slow"))]',
      "pub fn wait() {}",
      "pub fn load() {}",
    ]);
    expect(linesOf("crates/a/src/fixtures.rs")).toEqual(["use a::B;"]);
    expect(linesOf("crates/a/src/both.rs")).toEqual(["use a::B;"]);
    expect(linesOf("crates/a/src/testutil.rs")).toEqual([]);
    expect(linesOf("crates/a/src/testutil/more.rs")).toEqual([]);
    expect(linesOf("crates/a/src/store.rs")).toEqual(["use a::B;"]);
    expect(linesOf("crates/a/src/store/tests.rs")).toEqual([]);
    expect(linesOf("crates/a/src/only.rs")).toEqual([]);
  });

  it("takes what Cargo builds beside a crate for tests, in Rust alone", () => {
    expect(isTestFile("crates/a/examples/simple.rs")).toBe(true);
    expect(isTestFile("crates/a/benches/bench.rs")).toBe(true);
    expect(isTestFile("examples/simple.go")).toBe(false);
  });
});
