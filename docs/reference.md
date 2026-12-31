# Reference

What the files of a map hold and what the package offers, for changing something by hand. You need none of it to have a map: [the skill](../skills/yagram/SKILL.md) has your agent write them all.

## Start without an agent

```bash
npm install --save-dev --save-exact yagram
npx yagram init
npx yagram dev
```

With pnpm, that is `pnpm add --save-dev --save-exact yagram`, with `-w` at a workspace's root, and `pnpm exec yagram` wherever this page says `npx yagram`: `npx` refuses to run in a project that `pnpm init` made. With Yarn, it is `yarn yagram`.

Have git ignore `node_modules`, or the check takes what is in there for yours. `init` writes a small working map to `docs/system-map` for you to edit, and the skill. To have the skill in fewer folders, list the ones you want under `skills` in the config.

`yagram build` writes to `docs/system-map/dist`, which the map's own `.gitignore` leaves out. ESLint and Prettier don't read that file, so have them ignore the folder too.

## Commands

| Command                                               | Does                                                                                                                                                                                                                |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `yagram init [folder]`                                | Starts a map and installs the skill. Overwrites no map                                                                                                                                                              |
| `yagram check [folder]`                               | Fails when the map and the code differ                                                                                                                                                                              |
| `yagram due [folder]`                                 | Lists what changed since the map was last read, and fails after a month                                                                                                                                             |
| `yagram dev [folder]`                                 | Serves the page, following edits                                                                                                                                                                                    |
| `yagram build [folder]`                               | Builds a static page, which works under any path of any host. It holds the licenses of the packages in it, fonts too, in `assets/licenses.md`                                                                       |
| `yagram diff --compare main [folder]`                 | Prints what changed in the map and in the structure of the code since the branch left `main`, as Markdown                                                                                                           |
| `yagram story --compare main --story <file> [folder]` | Compares the workflows your agent tells of with the code before and after the branch, and prints them for the pull request's description. Fails when the code does not bear one out                                 |
| `yagram index --scip <file> [folder]`                 | Writes which file uses which, in any language, to `connections.txt` beside the config, from what an indexer found. When the source needs to be told where that is, it prints how. Name `--scip` once for each index |
| `yagram skill [folder]`                               | Installs or updates the skill, where the config's `skills` says or `--to` names                                                                                                                                     |

The folder is `docs/system-map` unless named. `dev` takes a `--port`, and an `--agent <command>` to answer questions. `dev` and `build` take `--compare <branch>`, which opens the page on what changed. Comparing reads the older map with the packages you have now, and fails when its config needs one that is gone. `build` takes `--out <folder>`, and `--single-file` for one HTML file that opens without a server.

`diff`, `dev` and `build` take `--story <file>` beside `--compare`, and show its workflows. The file is what your agent wrote as JSON, or a pull request's description that holds what `yagram story` printed. A workflow that the code does not bear out is left out, with the reason. `diff --brief` prints a few lines for a comment on a pull request, with a link to the page that `--page <address>` names. [skills/yagram/pull-requests.md](../skills/yagram/pull-requests.md) has the whole workflow for GitHub.

**Code structure** shows the files that are new, moved or gone since the branch began, and the imports that are. Past 14 of them it shows their folders. It reads the imports of JavaScript, TypeScript and Go by itself, and those of any other language from the `connections.txt` that `yagram index` writes, where it is committed. Without that it draws the files and no arrows. Tests are left out.

In CI, run the check on every change and publish the build from the main branch:

```yaml
- run: npx yagram check
- run: npx yagram build # then upload docs/system-map/dist, to GitHub Pages for one
```

A step can show a piece of your code, and the page then holds it. A GitHub Pages site is usually public, also that of a private repository, so publish a private map where only your team can open it.

**Where yagram has a `package.json` of its own**, in `docs/system-map` of a repository that is not JavaScript or as a workspace of one that is, install and run it there: give each of these steps, and the install, `working-directory: docs/system-map`, and name `.` as the folder, as in `npx yagram check .`. The path of an upload still starts at the repository's root, such as `docs/system-map/map-changes`. Started from anywhere else, the command hands over to the version installed beside the map.

## Keep it true without a chore

`yagram check` compares names, takes seconds and uses no agent, so it runs on every change. It can't tell when a sentence is no longer true. Your agent checks the sentences about once a month:

1. `reviewed: "2026-12-31"` in the config is the day the map was last read against the code.
2. `yagram due` lists the files that changed since the commit that wrote that date, committed or not, and exits with 1 when there are any, or a sentence to read again, and the date is 30 days ago or more. It names each sentence [whose code changed](#tie-each-sentence-to-its-code), and says how many steps, boxes and facts name no code.
3. `/yagram update` has your agent read what changed, correct the map and set the date.

In GitHub Actions, a schedule runs the second one, apart from every pull request. GitHub mails whoever last changed the schedule when it fails, and in a public repository it stops schedules after 60 days without activity, until someone turns them on again:

```yaml
on:
  schedule:
    - cron: "0 7 * * 1" # each Monday. It passes until a month is over
jobs:
  due:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0 # git's history says what changed
      - uses: actions/setup-node@v7
        with:
          node-version: 24 # or newer
      - run: npm ci
      - run: npx yagram due
```

## Say what each thing is for

The map reads names and links from the code. What each thing is for is written in files of the map, so the code holds nothing for it, whatever its language:

```ts
// docs/system-map/descriptions/jobs.ts
import type { Descriptions } from "yagram";

export const JOBS: Descriptions = {
  "confirm-order": {
    text: "Tells the buyer that the order was taken. Tries again for a day.",
    when: "After each order",
  },
};
```

The check fails on a job without a description, and on a description of a job that is gone. A workspace is described by the `description` in its manifest.

## Tell the flows in the config

`map.config.ts` holds what spans several places. It is code, which every command runs, as a build tool's config is, so run yagram only in a repository you trust. Every field is documented in [its types](../src/config/map.types.ts). Where `tsc` checks the map's files too, set `skipLibCheck`, or install `@types/node`, which the types of Vite need. Where `tsc` builds your project and its `tsconfig.json` has no `include`, or one that takes in the map's folder, put the map's folder in the `exclude` of the config you build with: it would compile the map too, and write your build to other folders. In an `exclude` that is new, name your `outDir` as well, which TypeScript leaves out by itself only while there is none.

A file of the map imports another with a `.js` ending, though it is a `.ts` file: every setup of TypeScript reads that, also the one `next build` checks with.

```ts
import { defineMap } from "yagram";
import { namedCalls } from "yagram/sources/calls";
import { npmWorkspaces } from "yagram/sources/workspaces";
import { JOBS } from "./descriptions/jobs.js";

export default defineMap({
  title: "How the shop fits together",
  // Both as `yagram init` wrote them: where the skill is, and when the map was last read.
  skills: [".agents/skills", ".claude/skills"],
  reviewed: "2026-12-26",
  system: {
    label: "The shop sends letters through a mail service",
    nodes: {
      shop: {
        title: "Shop",
        summary: ["Jobs: {count:jobs}"],
        details: ["Takes orders."],
      },
      mail: {
        title: "Mail service",
        summary: ["another company's"],
        details: ["Sends the letters."],
      },
    },
    connections: [
      { signal: "letter", from: "shop", to: "mail", label: "letters" },
    ],
    flows: [
      {
        title: "Buying",
        flows: [
          {
            id: "order",
            title: "Someone orders",
            startedBy: "A buyer",
            tells: { jobs: ["confirm-order"] },
            steps: [
              { text: "The shop keeps the order.", boxes: ["shop"] },
              { text: "The buyer gets a letter.", signals: ["letter"] },
            ],
            cases: [
              {
                id: "mail-down",
                when: "The mail service is down",
                after: 1,
                steps: [
                  { text: "The shop tries again for a day.", boxes: ["shop"] },
                ],
              },
            ],
          },
        ],
      },
    ],
    sections: [
      {
        kind: "catalog",
        id: "jobs",
        noun: "job",
        title: "Jobs",
        source: namedCalls({ callee: "defineJob" }),
        isTold: true, // the check fails while a job is told by no flow
        descriptions: JOBS,
        fields: [{ name: "when", says: "when it runs" }],
        show: { as: "table", columns: ["Job", "When", "What it does"] },
      },
    ],
  },
  codebase: {
    sections: [
      // For a repository of several packages. Leave it out of one with a single package.
      { kind: "workspaces", title: "Workspaces", source: npmWorkspaces() },
    ],
  },
});
```

The package finds a place for every box and draws the arrows. To place them by hand, give every box a `box`, every arrow a `path`, and the system a `size`. Any flow can also be shown as a sequence, with a button on the page.

A step, a box or an arrow can name the `code` it was read from, by a line's text. The page shows the lines of a step and a box, and the check fails once any are gone.

### Tie each sentence to its code

A step, a box, an arrow or a fact can also have a `proof`: the code that makes its words true, which the page does not show.

```ts
{
  text: "It tries three times, and then gives up.",
  signals: ["send"],
  proof: [
    { file: "worker/mail.py", from: "def send_mail" }, // all of the function
    { file: "docs/rules.md", from: "## Retries" }, // all of the section
    { file: "deploy/queue.yml" }, // all of the file
  ],
}
```

`from` is text of the line it starts on, found once in the file. What starts there counts to its end, and one property of an object is a part of its own. A link in the middle of a chain of calls counts alone, unless it names a table, route or command that the links after it are of, as `.from(orders)`, `.route("/orders")` and Spring's `.requestMatchers("/orders")` do. Where the whole statement matters, name the line it or its function starts on. A query that stands in one string counts to its end too, as in a file of SQL. In a language without a grammar here, that is so between quotes, in a heredoc and in a block of YAML. yagram finds that end with the grammar of TypeScript, JavaScript, Python, Go, Rust, Java, C#, C, C++, PHP, Ruby and shell scripts, by the headings in Markdown, Quarto, AsciiDoc, reStructuredText, LaTeX, Org, Typst and the `readme.txt` of a WordPress plugin, by the closing tag in templates such as those of Jinja, Twig, Liquid, Blade, PHP, ERB, Handlebars and Helm, and in anything else by how the lines are indented and by the word that closes it, such as `End Sub`. A change of layout alone is none.

When that code changes and the sentence doesn't, `yagram due` and `yagram diff` name the sentence, its place and the file. That is so too when the code moved under another name, or went and its proof with it, and for a thing of a catalog that has another name since. Both name a flow too when something it `tells` changed and its words didn't. For `yagram due`, what was written since the map was last read counts from the commit that wrote it, also when that was on a branch that was merged later. A squash or a rebase loses what the review's branch had, also for a new map: then `yagram due` counts from the last commit of the review's day. It can name again what the review had read, lists the files but not the sentences that came with it, and takes for read what others had merged by then. So bring the main branch into yours before you read the map, and again before such a merge, and read what `yagram due` lists then. A merge commit needs none of that. What a catalog says of a thing is held to that thing's code in the same way, when its source gives the `text`, as `namedCalls`, `numberedItems` and `documents` do. The folders and packages of the others give none. The check fails when a proof is gone, but never because it changed: the sentence may still be right, and reading it settles that.

A map can have a `system`, a `codebase` or both. Each takes sections, which are pages of their own with a tab at the top:

| `kind`       | Shows                                                                                             |
| ------------ | ------------------------------------------------------------------------------------------------- |
| `catalog`    | What a source finds, each with its description, as linked buttons, a table or a diagram           |
| `diagram`    | A process, a life cycle, a data model or a sequence                                               |
| `workspaces` | The workspaces and their imports, arranged by hand with a `layout`, or without one by the package |
| `facts`      | Short facts under their values, such as limits                                                    |
| `places`     | Paths and what they hold. The check fails on one that is gone, or that git ignores                |

`told` holds the flows to things that are not on the page, such as the numbered behaviours of your specs.

## Diagrams

A diagram says what its parts are and what leads where. The package arranges it.

```ts
{
  kind: "diagram",
  id: "order-states",
  title: "Where an order can be",
  diagram: {
    kind: "graph",
    label: "An order waits to be paid, then is sent",
    direction: "right",
    matches: { file: "src/status.ts", list: "ORDER_STATUSES" },
    nodes: {
      ordered: { title: "Someone orders", shape: "start" },
      waiting: { title: "Waiting", shape: "round" },
      paid: { title: "Paid", shape: "round" },
    },
    arrows: [
      { from: "ordered", to: "waiting" },
      { from: "waiting", to: "paid", text: "the payment arrives" },
    ],
  },
}
```

**`matches` holds it to the code.** It names an array, an enum or a union of strings, or one of the map's catalogs. An object of TypeScript that cannot change counts as an enum (`{ Open: "open" } as const`, or `Object.freeze`), and so do the constants of a class of Python and of a type of Go, the choices of Django, with each value written out (`[("open", "Open")]`) and an `enum` of a Rails model, by its column (`status`, or `Order.status`). The ids are the strings of the enum where it gives its members one with `=` (`Open = "open"`), and else the names of its members. In Rust they are always the names as the enum writes them (`Open`), also where an attribute such as `#[serde(rename_all)]` says another. One that stands inside a class is named with it, as in `Order.Status`. The check fails when the code has a name the diagram lacks, or the other way round. A `start`, an `end` and a `decision` are the diagram's own, so a name of the list takes another shape. The list must spell its names out: one that is spread, built from another or changed further down in its file cannot be read whole, and the check says so. TypeScript, JavaScript, Python, Go, Rust, Java, C#, C, C++, PHP and Ruby are read by their grammar, and the scripts of `.vue`, `.svelte` and `.astro` files too. Kotlin, Swift, Dart, Scala, Elixir, Prisma, GraphQL, Protobuf, SQL and the like are read by their text, which refuses more. It says so too of an enum in a migration, of SQL or with SQL in its strings, that another migration beside it changes. A source of your own can read such a list for a catalog, and `matches: { catalog: "its id" }` holds the diagram to that.

| To show             | Write                                                                                          |
| ------------------- | ---------------------------------------------------------------------------------------------- |
| A process           | a `graph` with a `decision` for each question, and `group`s for who does what                  |
| A life cycle        | a `graph` of `round` states, with `matches`                                                    |
| A data model        | a catalog of tables with `show: { as: "diagram" }`, drawn from the code alone, columns and all |
| Who depends on what | the same, over any source whose things use each other                                          |
| A conversation      | a `sequence` of `actors` and `messages`                                                        |

The section of a `graph` can have `steps`, beside its `diagram`, which light it up one by one as a flow's do.

## The guided tour

A whole system at once is a lot for someone new to it. The tour starts with an empty drawing and adds a few boxes and arrows in each step, with the need they meet. **View all** goes straight to the finished drawing. Every map has one: without a `tour`, it adds a box at a time in the order the flows use them, with what each says of itself. A written one teaches better:

```ts
tour: [
  {
    title: "A shop is a site",
    text: "A buyer's browser asks the site for a page, and the site answers.",
    adds: ["buyer", "site"],
  },
  {
    title: "It has to remember",
    text: "What is in stock must outlive a restart, so the site keeps it in a database.",
    adds: ["store"],
    flow: "look", // where the reader can see it at work
  },
],
```

An arrow comes with the later of its two boxes. To hold one back for a later step, name it there in `signals`. The check fails when the tour leaves a box out.

**A map is for reading, so the check holds it short**: at most 8 steps and 8 cases to a flow, 200 letters to a step, 10 steps to the tour and 280 letters to one of those. When a flow needs more, split it in two, or leave out what nobody would ask about.

## The agent that answers

**While it works, the page shows what it does**, such as the file it reads, when the agent is Claude Code or Codex. yagram asks them for their events with `--output-format stream-json` and `--json`. Give `claude` an `--output-format` of your own to go without.

**Any agent will do** that reads a prompt from its input and prints a reply: `--agent "my-agent --quiet"`, or the variable `YAGRAM_AGENT`. Quote a part with spaces in it. It uses your agent's account, and the company behind the agent may receive the code it reads. yagram itself sends nothing anywhere. `claude` gets its tools for reading alone, and `codex` its read-only sandbox, without the commands your rules let out of it, also when you add options of your own, as in `--agent "claude --model opus"`. Only an option that is about just that takes its place: another sandbox for `codex`, such as `--sandbox`, or other tools for `claude`, such as `--tools`. The sandbox limits what `codex` runs on your computer, and not its web search, or the MCP servers and connectors you gave it. A command of your own has whatever rights it has. The bar works on your own computer alone, and a built page has none. Other programs on that computer can ask too, so don't run `yagram dev` on one you share with people you don't trust.

## Sources

A source finds the things of one kind in the repository, among the files that git tracks or would track. What is in a git submodule isn't among them: `yagram check` names each one it leaves out, and a submodule can have a map of its own. It also says what a sparse checkout leaves out, since the map can then differ from the one of the whole repository.

| Import from `yagram/sources/` | Finds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `workspaces`: `npmWorkspaces` | Every folder with a `package.json` but the root, and which others each imports, by its manifest or its code. A development dependency counts where a module or a stylesheet of the workspace imports it, and not for a config or a test, as a shared `tsconfig` is. One that is reached only by an alias of a bundler, and is in no manifest, is not seen                                                                                                                                                                                                                                                                                                                                                                                                  |
| `cargo`: `cargoWorkspaces`    | Every crate, and which others it depends on, by its `Cargo.toml`: also by a feature, for one system only, or as the workspace says. What only its tests need does not count                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `go`: `goModules`             | Every module, and which others its code imports. It is described by the comment above `module` in its `go.mod`, or by that of its package                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `go`: `goFolders`             | Things with a folder each in Go, such as the packages under `internal`, and which of the others each imports. Nothing has to be installed                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `calls`: `namedCalls`         | What a function defines from an object that opens with a literal name: jobs, events, commands. `key` says which property names it when that is not `name`: `namedCalls({ callee: "inngest.createFunction", key: "id" })`. Tests and stories are not read, nor folders called `test`, `tests`, `__tests__` or `e2e`; `isCode` says of each file whether it is, when that is not right                                                                                                                                                                                                                                                                                                                                                                       |
| `folders`: `codeFolders`      | Things with a folder each in JavaScript or TypeScript, such as components, and what each imports, through the name of a package of the repository or an alias of `tsconfig.json` or `package.json` too. An alias that only a bundler or a framework knows is given as `aliases`, or the check fails and says what to write. A component that a template of Vue uses with no import, as Nuxt allows, is found by its name, with the folders before it where the repository uses Nuxt, and with the `prefix` and `pathPrefix` that its config gives a folder. What else a framework imports by itself, such as a function of `composables`, is not seen. An import of the folder's own index names no thing. Tests and the stories of Storybook are not read |
| `indexed`: `indexedFolders`   | Things with a folder each in any language, and which of the others each uses, by the file that `yagram index` writes. In Rust, Python and others where a file is a module, those beside the folders count too                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `documents`: `numberedItems`  | The numbered items under a `##` heading of each Markdown file in a folder: `numberedItems({ folder: "docs/specs", heading: "Rules" })`. Items under another heading are a list of their own                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `documents`: `documents`      | The Markdown files of a folder, by the ending `.md`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

**`indexedFolders` reads any language that has an indexer of [SCIP](https://scip-code.org)**, such as Python, Rust, Java, Kotlin, Ruby, C#, C++, PHP, Dart or TypeScript. An indexer asks the language's own compiler or type checker what each name stands for, so nothing is guessed from the text. Tests are left out, which their names or folders tell. Where yours are called something else, or your own code is called so, say which files count with `isCode: (file) => boolean`.

| Language               | Its indexer, run at the repository's root                                      |
| ---------------------- | ------------------------------------------------------------------------------ |
| Rust                   | `rustup component add rust-analyzer`, then `rust-analyzer scip .`              |
| Python                 | `npx @sourcegraph/scip-python index . --project-name shop --project-version 1` |
| Go                     | None needed: `goFolders` reads the imports                                     |
| TypeScript, JavaScript | None needed: `codeFolders` reads the imports                                   |

In Python, install the project first and run the indexer in its environment, activated or by `uv run`. Imports of what isn't installed there, such as the other packages of a workspace, are left out without a word. With uv, that is `uv sync --all-packages`, then `uv run npx @sourcegraph/scip-python index .` with the same options. Then look whether an import you know is in `connections.txt`: a package that is installed in an unusual way can be left out too.

Each writes `index.scip`. Then:

```bash
npx yagram index --scip index.scip
```

```ts
source: indexedFolders({ folder: "shop" }),
```

Where several files of one other folder define what is used, as with a package, the file names that folder, with a slash at its end. Otherwise no index says which one is meant: `yagram index` leaves the use out and lists it, up to ten of them, so that you can add an arrow the map needs.

Tests are left out, also those that Rust keeps in the file they test. In Rust, take the crates from `cargoWorkspaces`, and use the index for the modules inside one: rust-analyzer says nothing of a feature that was off, nor of a crate that only passes others on.

Have git ignore `index.scip`, and commit `docs/system-map/connections.txt`: the check then needs no indexer, and a pull request shows which connections changed. Write it anew when the code's connections change. The check fails when the file names one that is gone, and does not see a new import by itself, so have CI run both commands and then `git diff --exit-code docs/system-map/connections.txt`. JavaScript, TypeScript and Go need none of this.

**None of them knows a framework or a library**, such as a router or an ORM. What reads yours is a few lines in the map's own folder, which your agent writes and you can change. Anything with a `find` function is a source, in any language of the code. [The Rust example](../examples/rust-service/docs/system-map/sources.ts) finds the addresses of an Axum router. [The Python example](../examples/python-service/docs/system-map/python-tasks.ts) reads decorated functions and their docstrings in under 30 lines. [The web shop](../examples/shop/docs/system-map/site-routes.ts) names its addresses from its folders.

## Your design system

The map should look like the product it describes. The skill has your agent find your design system, wherever it is, or the styles that prevail when there is none, and write them into two files:

- **`theme`** names a stylesheet that sets any of the `--map-` tokens in [`theme.css`](../src/page/theme.css) on `:root`.
- **`components`** names a module that exports `components`, with a React `Button`, `TextInput`, `TextArea` or `Surface` of yours in place of the package's. They run on the package's React 19. `Partial<MapComponents>`, a type of `yagram`, types them. Yours must draw what the package's does: a button is a link where it is given an `href` (`"href" in props` tells TypeScript which it is), is quieter with `appearance="secondary"`, looks pressed with `aria-pressed` or `aria-current` set to `true` and quiet with `aria-disabled`, a field shows its `label`, and a surface has a background, since it can lie over the drawing.

What those two need to be built goes under **`plugins`**, as Vite plugins. `yagram dev` takes them as it starts, so start it again after a change to them. With Tailwind 4, after `npm install --save-dev @tailwindcss/vite`:

```ts
import tailwindcss from "@tailwindcss/vite";
import { defineMap } from "yagram";

export default defineMap({
  theme: "theme.css",
  components: "components.tsx",
  plugins: [tailwindcss()],
  // …
});
```

```css
/* theme.css */
@import "../../src/styles/globals.css"; /* has @import "tailwindcss" and @theme */
@source "../../src/components"; /* where the classes of your components are */
@source "./components.tsx";

:root {
  --map-accent: var(--color-brand);
}
```

A dark colour cannot be read in the dark scheme, nor a light one in the light scheme, so give each its own: `light-dark(#0b1f4b, #9db8ff)`. `--map-on-accent` is what is written on it.

[The shop example](../examples/shop/docs/system-map) has a theme and components, without a plugin.

## The skill, and keeping it in step

[The skill](../skills/yagram/SKILL.md) is copied into your repository, with the files it names, so every agent finds it and you see its changes in review. With its folders under `skills` in the config, as `init` writes, the check fails while a copy is not the installed version's. Put what is particular to your repository in a skill of its own that points to it, since an update overwrites the copies.

pnpm finds the skill in the package by itself, and says that `yagram skills` await approval. You need not approve them: that would link the same skill a second time, under another name.

### Updating

Say `/yagram upgrade` to your agent. It installs the latest version, updates the skill, does what the changelog asks for and runs the check. By hand, that is:

```bash
npm install --save-dev --save-exact yagram@latest
npx yagram skill
npx yagram check
```

Name the map's folder in the last two when it is not `docs/system-map`. Then commit the skill with the new version, and look in the [changelog](../CHANGELOG.md) for what is new. If a config has to change, the check says where.

**When Renovate or Dependabot updates the package** and the skill has changed, the check fails on that pull request until somebody runs `npx yagram skill` on its branch and commits the result.

**Installing or updating the package never writes the skill.** Only `yagram init` and `yagram skill` do, and the check fails while a copy is old.

## In a page of your own

`yagram/vite` has the plugin the commands use, `yagram({ folder, compareWith, agent })`, which provides the map as `virtual:yagram`. `yagram/page` has the React component that draws it, `MapPage`, and `yagram/theme.css` its default look. A Vite dev server with that plugin can start your agent too, so keep it to your computer and out of other websites' frames, as `yagram dev` does. The page's source is TypeScript and CSS modules, so it needs a bundler that reads them, and `react`, `react-dom` and `vite` installed beside it. That is React 19.2 or newer, and Vite 8, or 6 or 7 with `@vitejs/plugin-react`. The `plugins` of the map's config are only for the commands: give the page's own Vite config the ones its styles need, such as Tailwind's. Start that server again after you remove a package that your components import. Vite goes on looking for it, and can leave the page empty. `yagram dev` does so by itself.

```tsx
import { map } from "virtual:yagram";
import { components } from "virtual:yagram/look"; // the config's own, if it has any
import { MapPage } from "yagram/page";
import "yagram/theme.css";

export const OurMap = () => <MapPage map={map} components={components} />;
```

**The map is drawn in the browser alone.** In a framework that also renders on the server, such as React Router or TanStack Start, that page would fail. So load the file above once the page is there:

```tsx
import { lazy, Suspense, useEffect, useState } from "react";

const OurMap = lazy(async () => ({
  default: (await import("./our-map")).OurMap,
}));

export default function MapRoute() {
  const [isInBrowser, setIsInBrowser] = useState(false);
  useEffect(() => setIsInBrowser(true), []);
  return <Suspense>{isInBrowser && <OurMap />}</Suspense>;
}
```

**Its look stays inside the map.** It is light or dark as the `color-scheme` on your `:root` says, and light when you set none. A build that has the plugin leaves every `light-dark()` as it is written, those of your own styles too. With what else the map uses, the page needs Chrome 123, Safari 17.5, Firefox 121 or newer. With Tailwind 4, put `@layer yagram;` before `@import "tailwindcss";`, so that the classes of your own components win in the map too. Below a header that stays at the top, give your page's `html` a `scroll-padding-top` of its height, and set `--map-top` to the same, for what stays in sight while one scrolls.

For its types, give the `tsconfig.json` of that page `"allowImportingTsExtensions": true` with `"noEmit": true` and `"moduleResolution": "bundler"`, a `target` of `ES2022` or newer, a `lib` of `ES2023` or newer beside `DOM` and `DOM.Iterable`, `"types": ["vite/client", "yagram/virtual"]` and `"skipLibCheck": true`, and install `@types/react` and `@types/react-dom`. It takes TypeScript 5.6 or newer. If one of your components is made for Next.js, such as one with its `Link`, also give your Vite config `define: { "process.env": "{}" }`.
