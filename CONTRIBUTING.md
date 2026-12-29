# Contributing

It needs the Node release in `.nvmrc` and the pnpm version that `package.json` names.

```bash
pnpm install
pnpm build
pnpm validate                                    # lint, styles, types, build, tests, every map
pnpm look                                        # opens every page of every map in Chrome
pnpm try                                         # installs the package in new and older projects, and opens the map there in Chrome
pnpm map:dev                                     # the map of this repository: how it all works
pnpm --filter example-shop map:dev --port 4180   # an example, served from your build
```

After a change in `src`, outside `src/page`, run `pnpm build` again: the commands run from `dist`. `src/page` needs no build.

[AGENTS.md](AGENTS.md) holds the rules of the code, for people and agents alike.

CI runs `validate`, `look` and `try` on every pull request, and shows there what it changes in yagram's own map. `try` runs on macOS too, each Monday and when you start the [Package](.github/workflows/package.yml) workflow by hand, such as before a release.

## Releasing

On GitHub, open Actions, [Release](.github/workflows/release.yml), "Run workflow", and pick what to raise: `patch`, `minor` or `major`. Until 1.0, a change that breaks a config raises the minor version. The workflow then:

1. Raises the version in `package.json`, and names the changelog's `## Unreleased` after it.
2. Checks everything again, and installs the packed file in empty repositories.
3. Pushes the commit and its tag to `main`.
4. Publishes the packed file to npm, with its provenance.
5. Makes a GitHub release of the tag. Its text is the version's section of the changelog, then the commits since the last one, so a commit's first line is written for those who read releases.

A change that people who use yagram will notice goes under `## Unreleased` in `CHANGELOG.md`. Add that title above the last version when it is not there. When somebody has to change something in their map, say what.

Two things hold to it. A pull request that changes the code, the skill or the starter map, and not the changelog, fails the [Changelog](.github/workflows/changelog.yml) check. If nobody will notice the change, say so in the pull request: a maintainer gives it the label `no changelog`. And the release refuses a version the changelog says nothing of, or a line that a late pull request added to a version already released: move it to `## Unreleased`.

When a step fails, "Re-run failed jobs" goes on from it ("Re-run all jobs" does not, once the version is tagged). When `main` has moved on before step 3, nothing has been published: run the workflow anew.

The workflow pushes to `main` itself, so a rule there that asks for a pull request or a passed check refuses it. Rules against force pushes and deletion are fine.

### Once, for the repository

- Make it public. A private one lacks some of the settings below, and the README's pictures on npm come from here.
- Under Pages, take GitHub Actions as the source. Until then the [Map](.github/workflows/map.yml) workflow fails, and the README's live map is not there.
- Under Advanced Security, turn on private vulnerability reporting, which `SECURITY.md` points to. Turn on the dependency graph there too: without it, the check "New dependencies" fails on every pull request.
- Make a label `no changelog`, for pull requests that change nothing a user notices.
- Make an environment `npm`, and allow only the branch `main` to use it.

### Once, for the first versions

npm trusts a workflow only for a package it has, so the first version goes out by hand:

1. Wait until CI is green on `main`, since npm takes a version only once. Log in with `npm login`, and run `pnpm publish`. npm asks for your second factor.
2. Before anything else is merged, run the workflow with `none`. It tags that version and makes its GitHub release, and sees that npm has it already.

The workflow publishes from the second version on. **Do this on the day you release that one**, since a trusted publisher that has published nothing within two days expires:

1. In the package's settings on npm, add GitHub Actions as its trusted publisher: this repository, the workflow `release.yml`, the environment `npm`. Allow it to run `npm publish`. No token is stored anywhere.
2. Run the workflow with `patch`, `minor` or `major`.

If npm refuses in the job "Publish to npm", look there first: delete a trusted publisher that has expired, add it again, and choose "Re-run failed jobs". Once it has published a version, it stays.
