![yagram, say "why-agram". Understand what your agent built: a question about lost emails, its answer in plain words, and the drawing with the parts at work lit up](docs/hero.webp)

# yagram

**Understand what your agent built. The system, and the business behind it.** 💡

Agents write code faster than anyone can read it. yagram turns your repository into a lesson: your coding agent draws the whole system, walks you through it one idea at a time, and answers whatever you ask from how your app really works.

One page for the engineer, the founder and the new hire, and a check that fails when its names, links or lists no longer match the code. [See yagram explain itself](https://themetalfleece.github.io/yagram/#tour).

## 🚀 Start in two lines

```bash
npx yagram skill
```

<sub>With pnpm, that is `pnpm dlx yagram skill`, and `pnpm exec yagram` wherever it says `npx yagram` below.</sub>

Then tell your agent:

```text
/yagram
```

<sub>In Codex, that is `$yagram`. An agent that was already open may have to be started again to see it.</sub>

Now go get a coffee. ☕ Your agent reads the code, on your own account with it, and writes the whole lesson: the guided tour, the drawing, everything that can happen, the descriptions and the diagrams. It stops only when the check passes.

**No config to write. No box to drag.** Any language, any repository, any agent that can run commands, such as Claude Code or Codex. It takes Node 24 and git, and the page opens in Chrome 123, Safari 17.5, Firefox 121 or newer.

## ✨ What you get

### 🎓 A teacher, not a pile of diagrams

![The teacher your codebase never had: a photo app grows in three stages, from a phone, an app and a database to a queue, a worker, a cache and more](docs/teacher.webp)

It starts with almost nothing on the page and brings in one part at a time, each with the reason it has to be there. By the last step, the big drawing is no longer scary: you watched it grow.

![Learn any codebase, one step at a time: a step of the guided tour says why a photo app has a queue and a worker, which light up on the drawing so far](docs/tour.webp)

Then press play on anything that happens in your app, and see it step by step, along with what goes wrong and what happens then. In a hurry? Skip to the whole picture.

### 💬 You ask <em>why</em>? You get a di<em>agram</em>.

![Ask it anything, tech or business: what an unpaid order costs a shop, answered in two sentences and a drawing](docs/answer.webp)

Ask at the top of any page. Your own agent looks up how your app really behaves in your real code, then **draws the answer**: played on the system, or as a diagram of its own.

| Who asks       | For instance                                              |
| -------------- | --------------------------------------------------------- |
| 👩‍💻 Engineering | "What happens when two workers take the same job?"        |
| 🎧 Support     | "What does a customer see when the mail service is down?" |
| ⚖️ Legal       | "What do we keep about people, and for how long?"         |
| 📈 Business    | "What would it take to sell subscriptions?"               |

Business questions get business words, with no file names. Whatever an answer points to on the map or in the code is checked before you see it, anything that still differs is marked, and it says what it could not find out.

<details>
<summary>Where do answers live, and who can ask?</summary>

<br>

The bar is there while `npx yagram dev` runs on your computer, for you alone, and it uses your agent's account. A published page has none. **Ask a follow-up** under any answer, and the next one knows what was said. An answer lasts as long as the browser tab and the server. Worth keeping? Ask your agent to add it to the map. [Using another agent](docs/reference.md#the-agent-that-answers) takes one flag.

</details>

### 🔀 See what a pull request really changes

![See what a pull request really changes: a drawing with a new part and a changed one marked](docs/changes.webp)

Your agent just changed forty files. What did it actually do? New parts, changed flows and what is gone, on the drawing instead of in a thousand lines of diff. Add this to your workflow for pull requests, or ask your agent to:

```yaml
- uses: actions/checkout@v7
  with:
    fetch-depth: 2 # the pull request's merge commit, and the branch it goes to
# after installing, and before `yagram check`, which stops the run when it fails
- run: npx yagram diff --compare HEAD^1 >> "$GITHUB_STEP_SUMMARY"
- run: npx yagram build --compare HEAD^1 --single-file --out map-changes
- uses: actions/upload-artifact@v7
  with:
    name: map-changes
    path: map-changes
```

The list lands in the run's summary, and the page is there to download. When the code has something new that the map doesn't tell yet, the list says so, and no page is made until it does. The list also names each sentence to read again, because its code changed and its words did not.

### 🎨 A page that feels like your own

Your agent finds your app's design system and builds the page with it: your colors, your fonts, your corners, even your own React buttons and inputs. It feels like a natural part of your product, in dark mode too when you have one. No design system? It follows the styles your app already has.

### 🔍 Your whole codebase, in one look

![Your whole codebase, in one look: four apps and nine packages, with everything around the payments package lit up](docs/workspaces.webp)

Every app and package, and who imports whom. Click one to trace everything it stands on, and everyone who would notice if it changed.

![About to change it? See what it touches: the components of a page, with those that one of them uses lit up](docs/codebase.webp)

It goes as deep as you like: tables, jobs, routes, components, or whatever else matters in your code. So you know what a change will reach before you make it.

### 🚨 A check that catches it going stale

![Diagrams go stale, this one fails CI first: the check names a new route and a new order state that the map lacks](docs/check.webp)

Someone adds a route, renames a job or drops a library, and the map forgets? The check fails, and says what to fix. Your agent then fixes it. No check can tell what a sentence means, so `yagram due` lists the ones whose code changed, for your agent to read again [once a month](docs/reference.md#keep-it-true-without-a-chore).

### 🧩 Diagrams that draw themselves

![Every diagram, drawn for you: the life of an order, and a decision with three questions](docs/diagrams.webp)

Life cycles, decisions, data models, conversations. Nobody places a thing, and they are held to the lists in your code.

## 🧭 Who does what

| 🤖 Your agent                          | 🙋 You                                   |
| -------------------------------------- | ---------------------------------------- |
| Reads the code and the documents       | Say `/yagram`                            |
| Draws the system and explains it       | Answer what no code can tell, if it asks |
| Keeps the map true as the code changes | Read the map, and show it to people      |
| Adds the check to the CI you have      | Enjoy documentation that is right        |

What it writes is **committed with your code**. So the map is the same for everyone, its changes show in review, and you can adjust any word of it. Curious what is in there? See the [reference](docs/reference.md).

## 🛠️ Day to day

| You want to               | Say or run                                     |
| ------------------------- | ---------------------------------------------- |
| 👀 Open the map           | `npx yagram dev`                               |
| 🔄 Catch up with the code | `/yagram`                                      |
| ❓ Ask your agent         | `/yagram what happens when a payment fails?`   |
| 🌿 Look over a branch     | `/yagram what does this branch change?`        |
| ✅ Check it               | `npx yagram check`                             |
| 🌍 Publish it             | `npx yagram build`, a static page for any host |
| ⬆️ Get a newer yagram     | `/yagram upgrade`                              |

[Updating by hand](docs/reference.md#updating) is three commands, and the check fails while the skill is an old one.

## 🎒 See some

| Map                                            | What is special                                               |
| ---------------------------------------------- | ------------------------------------------------------------- |
| ❓ [yagram](docs/system-map)                   | Itself, [live](https://themetalfleece.github.io/yagram/#tour) |
| 🛒 [A web shop](examples/shop)                 | Next.js, a worker, specs, and a look of its own               |
| 🦀 [A Rust service](examples/rust-service)     | Its crates, and addresses found by one short source           |
| 🐍 [A Python service](examples/python-service) | Tasks read from their decorators                              |

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/themetalfleece/yagram/main/docs/flow.webp">
  <img src="https://raw.githubusercontent.com/themetalfleece/yagram/main/docs/flow.gif" alt="A flow of six steps plays on the drawing of a system, which lights up the parts at work in each">
</picture>

<sub>☝️ That is yagram, [mapped by itself](docs/system-map): what happens when you ask a question.</sub>

## 📚 More

[Reference](docs/reference.md) for changing things by hand · [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [MIT](LICENSE)
