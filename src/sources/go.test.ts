import { describe, expect, it } from "vitest";
import { exampleRepository } from "../testing/example.ts";
import { goFolders, goModules } from "./go.ts";

const FILES = {
  "go.mod": `// The shop's server.
module example.com/shop/v2

go 1.26

require (
	example.com/shop/tools v0.0.0
	github.com/lib/pq v1.10.9 // pinned (see its notes)
	golang.org/x/sys v0.51.0 // indirect
)

require github.com/google/uuid v1.6.0

exclude (
	github.com/old/one v1.0.0
)
`,
  "main.go": `package main

import "example.com/shop/v2/internal/orders"
`,
  "internal/orders/orders.go": `/* import "example.com/shop/v2/internal/mail" */
package orders

import (
	"fmt"
	money "example.com/shop/v2/internal/money"
	_ "example.com/shop/tools/lint" // and "example.com/shop/v2/internal/mail"
)

const note = \`
import "example.com/shop/v2/internal/mail"
\`
`,
  "internal/orders/orders_test.go":
    'package orders\n\nimport "example.com/shop/v2/internal/mail"\n',
  "internal/orders/orders_windows.go":
    'package orders\n\nimport "example.com/shop/v2/internal/deep/wide"\n',
  "internal/orders/gen.go":
    '//go:build ignore\n\npackage main\n\nimport "example.com/shop/v2/internal/mail"\n',
  "internal/orders/testdata/a.go":
    'package a\n\nimport "example.com/shop/v2/internal/mail"\n',
  "internal/money/money.go": "package money\n",
  "internal/mail/mail.go": "package mail\n",
  "internal/deep/wide/wide.go": "package wide\n",
  "internal/spec/pod_spec.go":
    'package spec\n\nimport "example.com/shop/v2/internal/mail"\n',
  "tools/go.mod": "module example.com/shop/tools\n",
  "tools/doc.go":
    "// Package tools checks\n// the code.\n//\n// More of it.\npackage tools\n",
};

describe("goFolders", () => {
  it("reads which folders the files of each import, as Go builds them", () => {
    const found = goFolders({ folder: "internal" }).find(
      exampleRepository(FILES)
    );
    expect(found).toHaveLength(5);
    expect(found).toContainEqual({ name: "orders", uses: ["money", "deep"] });
    // Only a name that ends in `_test.go` is a test in Go.
    expect(found).toContainEqual({ name: "spec", uses: ["mail"] });
    expect(found).toContainEqual({ name: "mail", uses: [] });
  });

  it("keeps a folder whose code is made by a tool and left out of git", () => {
    const from = "example.com/shop/v2/internal";
    const found = goFolders({ folder: "internal" }).find(
      exampleRepository({
        "go.mod": "module example.com/shop/v2\n",
        "internal/web/web.go": `package web\n\nimport "${from}/pages"\nimport "${from}/proto"\n`,
        "internal/pages/home.templ": `package pages\n\nimport "${from}/money"\n\ntempl Home() {\n  import "${from}/mail"\n}\n`,
        "internal/money/money.go": "package money\n",
      })
    );
    expect(found.toSorted((a, b) => a.name.localeCompare(b.name))).toEqual([
      { name: "money", uses: [] },
      { name: "pages", uses: ["money"] },
      { name: "proto", uses: [] },
      { name: "web", uses: ["pages", "proto"] },
    ]);
  });

  it("takes the package at the root for none of the folders", () => {
    const files = {
      "go.mod": "module example.com/kit\n",
      "kit.go": 'package kit\n\nimport "example.com/kit/render"\n',
      "kittest/t.go":
        'package kittest\n\nimport (\n\t"example.com/kit"\n\t"example.com/kit/render"\n)\n',
      "render/r.go": "package render\n",
    };
    expect(goFolders({ folder: "." }).find(exampleRepository(files))).toEqual([
      { name: "kittest", uses: ["render"] },
      { name: "render", uses: [] },
    ]);
  });

  it("says when a go.mod names no module", () => {
    expect(() =>
      goFolders({ folder: "." }).find(
        exampleRepository({ "go.mod": "go 1.26" })
      )
    ).toThrow("go.mod names no module.");
  });
});

describe("goModules", () => {
  it("finds every module, what it is for, and whose code it imports", () => {
    expect(goModules().find(exampleRepository(FILES))).toEqual([
      {
        path: ".",
        title: "shop",
        description: "The shop's server.",
        imports: ["tools"],
        libraries: ["github.com/lib/pq", "github.com/google/uuid"],
        manifest: "go.mod",
      },
      {
        path: "tools",
        title: undefined,
        description: "Package tools checks the code.",
        imports: [],
        libraries: [],
        manifest: "tools/go.mod",
      },
    ]);
  });

  it("takes an empty go.mod for the edge of the module around it, and one in testdata for none", () => {
    const files = {
      "go.mod": "module example.com/shop\n",
      "internal/a/a.go": 'package a\n\nimport "example.com/shop/internal/b"\n',
      "internal/b/b.go": "package b\n",
      "internal/web/go.mod": "",
      "internal/web/gen.go":
        'package web\n\nimport "example.com/shop/internal/b"\n',
      "x/go.mod": "module example.com/x\n",
      "x/x.go": 'package x\n\nimport "example.com/shop/internal/b"\n',
      "testdata/bad/go.mod": "modul oops",
    };
    const repository = exampleRepository(files);
    expect(
      goModules()
        .find(repository)
        .map(({ path, imports }) => [path, imports])
    ).toEqual([
      [".", []],
      ["x", ["."]],
    ]);
  });

  it("draws nothing to the module around one that is hidden", () => {
    const files = {
      "go.mod": "// All.\nmodule example.com/shop\n",
      "api/go.mod": "module example.com/shop/api\n",
      "svc/go.mod": "module example.com/shop/svc\n",
      "svc/main.go": 'package main\n\nimport "example.com/shop/api"\n',
    };
    const found = goModules({ isShown: (path) => path !== "api" }).find(
      exampleRepository(files)
    );
    expect(found.map(({ path, imports }) => [path, imports])).toEqual([
      [".", []],
      ["svc", []],
    ]);
  });
});

describe("what Go builds and is written another way", () => {
  function usesOf(files: Record<string, string>) {
    return goFolders({ folder: "." }).find(
      exampleRepository({
        "go.mod": "module x",
        "b/b.go": "package b",
        ...files,
      })
    );
  }

  it.each([
    {
      what: "indented",
      code: ' package a\n\n import (\n\t "x/b"\n )\n var c = 1\n',
    },
    { what: "on one line", code: 'package a; import "x/b"' },
    {
      what: "after a package named like a declaration",
      code: 'package css\nimport "x/b"',
    },
    {
      what: "with a bracket in a comment",
      code: 'package a\nimport (\n\t"fmt" // (:\n\t"x/b"\n)',
    },
    {
      what: "after code of C",
      code: 'package a\n/*\nconst int c;\n"x/c"\n*/\nimport "C"\nimport "x/b"',
    },
    {
      what: "before a string of many megabytes",
      code: `package a\nimport "x/b"\nconst c = "${"x".repeat(17_000_000)}"`,
    },
  ])("reads an import $what", ({ code }) => {
    expect(usesOf({ "a/a.go": code })).toContainEqual({
      name: "a",
      uses: ["b"],
    });
  });

  it("takes no string of the code itself for an import", () => {
    const code = 'package a\n func f() { print("x/b") }\n';
    expect(usesOf({ "a/a.go": code })).toContainEqual({ name: "a", uses: [] });
  });

  it("follows a module that stands in the place of another, under its own name", () => {
    const files = exampleRepository({
      "a/go.mod":
        "module x/a\n\nrequire y/b v1.0.0\n\nreplace (\n\ty/b v1.0.0 => ../b\n\t// y/c => ../c\n)\n",
      "a/one/a.go": 'package one\nimport "y/b/sub"\n',
      "b/go.mod": "module z/b\n",
      "b/sub/b.go": "package sub\n",
    });
    expect(goModules().find(files)).toMatchObject([
      { path: "a", imports: ["b"], libraries: [] },
      { path: "b", imports: [] },
    ]);
    expect(goFolders({ folder: "." }).find(files)).toContainEqual({
      name: "a",
      uses: ["b"],
    });
  });
});
