# Changelog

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
