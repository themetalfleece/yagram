const CODE = /\.(?:[cm]?[jt]sx?|vue|svelte|astro)$/;
const NOT_CODE =
  /\.(?:test|test-d|spec|bench|cy|e2e|e2e-spec|stories|story)(?:\.\w+)?\.(?:[cm]?[jt]sx?|svelte)$|\.d\.[cm]?ts$|(?:^|\/)(?:__(?:tests|mocks|stories)__|\.(?:rn)?storybook|cypress\/(?:component|e2e|fixtures|plugins|support))\//;

/** What runs before the tests, and what they share: `vitest.setup.ts`, `setupTests.ts`, `jest/setup.js`. */
const OF_TEST_RUN =
  /(?:^|\/)(?:(?:vitest|jest|tests?)[.-]?setup|setup[.-]?(?:vitest|jest|tests?)|tests?[.-]?utils|(?:vitest|jest)\/[\w-]*setup[\w-]*)(?:\.\w+)?\.[cm]?[jt]sx?$/i;

const OF_TESTS = /\/(?:__tests__|e2e|tests?)\//;

/** Whether a file is in a folder of tests, somewhere under the first part of its path. */
export function isUnderTests(path: string): boolean {
  return OF_TESTS.test(path);
}

/**
 * Whether a file is JavaScript or TypeScript that runs in what it is of: no test or its setup, no story of
 * Storybook, which shows a component among others, and no declaration. A component's file that
 * holds some, such as a `.vue`, counts.
 */
export function isCodeFile(file: string): boolean {
  return CODE.test(file) && !(NOT_CODE.test(file) || OF_TEST_RUN.test(file));
}

/** The same of a page of MDX too, which imports what it shows but is no code of its own. */
export function canImport(file: string): boolean {
  return isCodeFile(file.replace(/\.mdx$/i, ".jsx"));
}

/**
 * What each language calls its tests. In Go and Rust a folder or a file of the code itself can be
 * called `spec` or `test`, as `pod_spec.go`.
 */
const TESTS_BY_ENDING: [ending: RegExp, test: RegExp][] = [
  [/\.go$/, /_test\.go$/],
  // What Cargo builds beside a crate. Tests among the code are found by their attributes.
  [/\.rs$/, /(?:^|\/)(?:tests|examples|benches)\//],
  [
    /\.pyi?$/,
    /(?:^|\/)(?:tests?|__mocks__)\/|(?:^|\/)(?:test_[^/]*|[^/]*_tests?|conftest|tests)\.pyi?$/,
  ],
];

/** The names in all others: `ATest.java`, `test_a.cpp`. */
const TEST_NAME =
  /(?:^|\/)(?:test_[^/]*|[^/]*(?:[._-]tests?|[a-z\d](?:Tests?|IT)))\.\w+$/;

/** And `a_spec.rb`, `ASpec.kt`. */
const SPEC_NAME = /(?:^|\/)[^/]*(?:[._-]specs?|[a-z\d]Spec)\.\w+$/;

/** Here a specification is a class of the code itself: `CustomerByIdSpec.cs`, `JobSpec.java`. */
const HAS_SPECS = /\.(?:java|cs|vb|fs|c|cc|cpp|cxx|h|hh|hpp|hxx|mm?|dart)$/;

/** Whether a file of any language is a test, by its name or its folder. */
export function isTestFile(path: string): boolean {
  const own = TESTS_BY_ENDING.find(([ending]) => ending.test(path));
  if (own !== undefined) {
    return own[1].test(path);
  }
  return (
    TEST_NAME.test(path) ||
    (SPEC_NAME.test(path) && !HAS_SPECS.test(path)) ||
    isUnderTests(`/${path}`) ||
    /(?:^|\/)(?:__mocks__|__stories__)\//.test(path) ||
    // The folder that RSpec and Jasmine have.
    /(?:^|\/)spec\/.*\.(?:rb|[cm]?[jt]sx?)$/.test(path) ||
    (CODE.test(path) && !isCodeFile(path))
  );
}
