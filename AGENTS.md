# yagram

A system map for any repository: the reader of the code, the check, the page, the commands and the skill. The README says what it does, and `docs/system-map`, this repository's own map, how it works: `pnpm map:dev` opens it.

| Folder        | Holds                                                                                                               |
| ------------- | ------------------------------------------------------------------------------------------------------------------- |
| `src/config`  | The types of a config and of the map the page draws, and the config's loader                                        |
| `src/sources` | What finds things in a repository, a module for each kind                                                           |
| `src/code`    | Reads the repository, and joins it with the config                                                                  |
| `src/ask`     | Has the reader's agent answer a question, and holds the answer to the code                                          |
| `src/changes` | Compares two versions of a map                                                                                      |
| `src/check`   | What is wrong with the drawings and the flows, and when the map is to be read again                                 |
| `src/page`    | The React page                                                                                                      |
| `src/vite`    | The plugin, and the server and build the commands run                                                               |
| `src/cli`     | The commands                                                                                                        |
| `src/testing` | The made-up shop the tests share. Not published                                                                     |
| `skills`      | The skill, as it is installed                                                                                       |
| `template`    | The map that `init` starts                                                                                          |
| `scripts`     | The checks of a real browser and of the packed package, and the release's                                           |
| `examples`    | Three repositories with a map, each a workspace of its own                                                          |
| `docs`        | The logo, the README's pictures, `reference.md` on the files of a map, and `system-map`, the map of this repository |

## Rules

- **Nothing here is about one repository.** What only one needs goes in its config, its theme or a source of its own.
- **The commands run from `dist`, the page from `src`.** Vite builds the page out of `src/page` in the reader's repository, so that folder is not compiled, and imports through `#page/*` and `#config/*`. The rest imports by relative path with a `.ts` ending, which `tsc` rewrites.
- **`src/page` takes its data from props**, a `PageMap`, and its building blocks from `useComponents`. It styles with `--map-` tokens alone, and a new one gets a default in `theme.css`. Fonts are in `rem`, but in a drawing, whose units scale with it. Other lengths are in `px`, except one that must clear text, such as a scroll margin, and media queries in `em`, so the layout follows a larger font.
- **A problem is a sentence that says what to do**, returned and not thrown. A source throws when it cannot read something, so the map never drops a thing in silence.
- **What the page can start is in `src/vite/live.ts`**, for `dev` alone, behind a check of host, origin and token. A build has none of it, and nothing the page does writes a file.
- **An answer comes from an agent, so it is parsed**: `src/ask/answer-schema.ts` says what it may hold, and follows `AnswerDraft`. `src/page/model/asked-map.ts` puts it in its place on the map. What is wrong in its form alone is put right in `src/code/tidy-answer.ts`: a correction costs the reader a wait, so ask for one only when the answer itself is wrong.
- **The types are the reference.** A new field gets its TSDoc in `map.types.ts`, and its use in the skill or `docs/reference.md`. The README stays short and sells: what the agent does by itself, and no config. A change readers will notice gets a line in `CHANGELOG.md`, under `## Unreleased` once a version is out.
- **No `any` and no `as`** but `as const`. Parse what comes from outside with Zod.
- **Prose has no em dashes**, and a comment says what and why, never what changed.
- **A change fixes what `pnpm map` names** in `docs/system-map`, and a flow it makes untrue. The rest is read about once a month, as `skills/yagram/SKILL.md` says.
- **A pull request tells its workflows.** Before you open one, or push a change to what somebody sees or what yagram does, do what `skills/yagram/pull-requests.md` says under "Telling the workflows".
- **A commit is by the person who asked for it.** The maintainer's are by Jason Athanasoglou, `jathanasoglou@outlook.com`. No commit, pull request, comment or file credits an agent: no `Co-Authored-By`, no "Generated with".
- **An `id`, a `data-` attribute or an address the page has is relied on** by tests and links. Class names are not.

## Before you finish

`pnpm validate`, and `pnpm look` for a change to the page or a map: it opens every page of every map in Chrome, and `pnpm try` for a change to the package or the commands: it installs the packed package in an empty repository, and beside older versions of React and TypeScript. `react` and `react-dom` stay at one exact version, the same for both: with a range, a package manager can pair one of them with the repository's own of another version, and the page is empty. For a change to the page, also open the examples with `map:dev`, at a desktop's width and a phone's, in light and dark.
