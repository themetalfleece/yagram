# Changelog

## Unreleased

- **A pull request can carry the map of what it changes**, as a page that opens from a comment, with no download. The skill has the workflow for GitHub in `pull-requests.md`, and your agent can add it.
- `yagram diff --compare` and the page show what a branch did to the structure of the code: the files and folders that are new, moved or gone, and the imports between them. It reads JavaScript, TypeScript and Go by itself, and other languages with `yagram index`.
- Your agent can tell which workflows are different, before and after. `yagram story` holds each to the code of its own version, and prints them for the pull request's description. `diff`, `dev` and `build` show them with `--story`.
- `yagram diff --brief` prints a few lines for a comment, with a link to the page.

## 0.2.0

- **The check may name something new in a map that passed.** It fails when the code uses an outside service that the running system never names, such as Stripe, OpenAI, Turnstile or Sentry. It knows some thirty, by the package in a manifest of npm, Python, Ruby, PHP, Go, Rust or .NET, or by the address of the API. Draw it, or name it in a box's `technical`. One that is no part of the system goes in the system's new `outside`, with the reason.
- The search looks through the whole map: boxes, diagrams, tables, packages and components beside flows and cases. It stands on the view of the codebase too.
- A thing in a table, a catalog or among the workspaces has an address, such as `#part/jobs:clean-up`. Picking one puts it in the browser's address, to be copied.
- While your agent answers a question, the page shows what it does, such as the file it reads. For that Claude Code and Codex are asked to print their events. A command of your own, or `claude` with an `--output-format`, works as before.
- `yagram check` fails on a map that is still the one `yagram init` writes. `dev` and `build` still show it.
- The skill is five files. The main one is a third shorter, and names the others where they are due: starting a map, diagrams, sources and the look. `yagram skill` installs them all.
- Imports in pages of MDX are read, both paths of `import(isDark ? "./dark" : "./light")`, and those of a file that holds a string of many megabytes.
- `yagram index` lists the uses it leaves out because several files define what is used. Where those are all in one other folder, the use is drawn.
- A module of Go that a `replace` puts in the place of another is connected also when it calls itself otherwise. Imports that are indented or follow a semicolon are read, and a file with a string of many megabytes no longer fails the check.
- Crates of Rust with the older `[project]` or `[build_dependencies]` are read.
- Imports of names in quotes are read, and the file of a Vue component's `<script src>`.
- `yagram due` and `yagram diff` follow a map whose folder was moved. Before, `due` no longer listed the sentences to read again.
- A diagram with far too many arrows to arrange is a problem that says so. Before, it took minutes, or ran out of memory.
- `yagram build --out` says so when it is given a file.
- What a flow cites keeps a document's name whole when that has a space, and links to one with a `#` or a `?` in it.
- The check of a large repository is faster: about twice for the imports of 20,000 files, and the disk is asked about each file once and not for every source.

## 0.1.0

The first version.

- A page with the running system, its flows and their cases, and the codebase. The steps stand beside the drawing in one window, each table and diagram has a tab, code shows when asked for, and a pressed box tells of itself beside it. The key of the icons narrows a drawing to the databases, the workers or any other kind.
- A guided tour, which builds the drawing up a few parts at a time and says why each is there. It can be skipped to the whole system, and the check fails when it leaves a box out.
- Shown code in colour, in most languages.
- The packages of a monorepo in rows by what they import, each row in an order in which few arrows cross.
- Descriptions in files of the map, held to what the code has. The code itself needs no comment.
- Diagrams of processes, life cycles, data models and sequences, arranged by the package and held to the lists in the code, which are read by the grammar of TypeScript, JavaScript, Python, Go, Rust, Java, C#, C, C++, PHP and Ruby, and by the text of other languages. Shell scripts, also those inside YAML, are read by their grammar too when a proof stands in one.
- A bar for questions at the top of every page of `yagram dev`. The reader's own agent answers from the code, and the answer joins the page it is about or gets one of its own, with steps, diagrams, tables and code. A follow-up is answered under the answer it is about. Business questions are answered in the words of the business.
- Flows and tours short enough to follow: the check fails on one that is too long, and the skill shows an agent how to write for someone who has not seen the code.
- Technical details of a box for an engineer, such as what it is built with and where its code is, under what it says to everyone.
- An icon on each box for what it is, such as a database, a queue or an outside service, with a key under the drawing.
- `yagram due`, which lists what changed since the map was last read against the code and fails after a month, so that nobody has to reread it for every change.
- Sentences tied to the code that makes them true, in any language. When that code changes and the words do not, `yagram due` and `yagram diff` name the sentence.
- A config that is not as expected is refused with the place in it that is wrong.
- What a branch changes in the map, on the drawing and as Markdown, with the sentences to read again.
- The look of your own product: its colours and fonts in a stylesheet, its button and fields in place of the package's, and the Vite plugins they need, such as Tailwind's.
- A link to yagram, with its logo, at the foot of every page.
- Any flow as a sequence, and an address for every flow, case, step and diagram.
- `yagram index`, which takes who uses whom from the indexers of SCIP, in any language that has one, such as Python and Rust, into a small file that is committed with the map.
- Sources for npm workspaces, Cargo's crates, Go's modules and packages, named calls, folders, indexed folders of any language and Markdown documents, and custom ones of a few lines for any framework and any language.
- The commands `init`, `check`, `due`, `dev`, `build`, `diff`, `index` and `skill`. A build can be one HTML file.
- A skill for coding agents, `/yagram`, which sets a map up, keeps it true and answers questions from it. The check keeps it at the installed version, and `/yagram upgrade` gets a newer one.
