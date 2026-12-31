# The map on a pull request

A part of the yagram skill, installed with [SKILL.md](SKILL.md) and overwritten with it.

A reviewer opens one page from a comment on the pull request. It shows the system with its changes marked, the workflows that go otherwise, and the structure of the code. yagram reads the first and the last by itself. **The workflows are yours to tell**, and it holds them to the code.

## Telling the workflows

Do it once the code is done and the map is right, so `yagram check` passes.

1. Read the branch's diff. Ask of each part: who does something, and what happens otherwise now? A rename, a refactoring or a new version of a package changes no workflow. **When none changed, leave `flows` empty**, `"flows": []`, and let the `summary` say what the branch is for. The comment then doesn't ask for workflows.
2. Write a JSON file outside the repository, or where git ignores it:

```json
{
  "summary": "Orders that nobody pays are released after a day instead of a week.",
  "flows": [
    {
      "id": "unpaid-order",
      "title": "Somebody never pays for an order",
      "text": "The items are back in the shop six days sooner.",
      "before": {
        "steps": [
          {
            "text": "The nightly job releases orders that are older than a week.",
            "signals": ["release"],
            "code": { "file": "src/jobs/release.ts", "from": "const DAYS = 7" }
          }
        ]
      },
      "after": {
        "steps": [
          {
            "text": "The nightly job releases orders that are older than a day.",
            "signals": ["release"],
            "code": { "file": "src/jobs/release.ts", "from": "const DAYS = 1" }
          }
        ]
      }
    }
  ]
}
```

3. Run `git fetch`, then `yagram story --compare origin/main --story <file>`, with the branch that the pull request goes to. A `main` of your own can be older, and the code of `before` is then looked for in the wrong version. It prints a sentence for each thing the code does not bear out. Correct what you wrote, not the code, until it prints a comment that starts with `<!-- yagram-story`.
4. Put that comment at the end of the pull request's description, exactly as printed. Nobody sees it there. When you write the description anew later, keep it. Write the rest of the description as you would without it, but draw no diagram or folder tree of the change: the page has them.
5. After a later push that changes one of these workflows, do it again and replace the comment.

To look at it first, run `yagram dev --compare origin/main --story <file>`.

### What a story may hold

- **`before` is how it went where the branch began, and its `code` is found in that version.** `after` is now. Leave out `before` for something new, and `after` for something gone.
- **Each side names `code` at least once**, and better on each step. `from` is text of one line, found once in that file.
- **`steps` play on the system's drawing**, by its `signals`, and `boxes` for one that no arrow reaches. Where the change is inside one box, or the map had no system then, give the side a `diagram` instead, as [diagrams.md](diagrams.md) says. One that is a graph can have `steps` too.
- **Keep the words of a step that stayed the same**, letter for letter, on both sides. The page marks the others as new or removed.
- At most 5 workflows, 8 steps on a side, 200 letters in a step, 300 in a title, text or summary, 15 parts in a graph and 12 messages in a sequence. Two or three workflows are mostly enough.
- Write for somebody who does not know the code: what happens and to whom, in plain words.

## The workflow for GitHub

Add it when the user asks for the map on their pull requests. Save it as `.github/workflows/map-changes.yml`, and fit the installing to the repository: its package manager, its version of Node, and the folder with the map when that is not `docs/system-map`. Pin the actions by their commit where the repository does so.

```yaml
name: What a pull request changes

on:
  pull_request:
    # The workflows are in the description, so an edit of it counts too.
    types: [opened, synchronize, reopened, edited]

permissions: {}

concurrency:
  group: map-${{ github.event.pull_request.number }}
  cancel-in-progress: true

jobs:
  map:
    name: Build the map
    runs-on: ubuntu-latest
    timeout-minutes: 10
    # It runs the pull request's code, so it can only read.
    permissions:
      contents: read
    outputs:
      comment: ${{ steps.brief.outputs.comment }}

    steps:
      - name: Checkout
        uses: actions/checkout@v7
        with:
          # The pull request's merge commit, and the branch it goes to.
          fetch-depth: 2
          persist-credentials: false

      - uses: actions/setup-node@v7
        with:
          node-version: 24

      - run: npm ci

      - name: Save the description
        env:
          DESCRIPTION: ${{ github.event.pull_request.body }}
        run: printf '%s\n' "$DESCRIPTION" > "$RUNNER_TEMP/description.md"

      # There is no page while the map lacks something. The comment says what.
      - name: Build the page
        id: page
        continue-on-error: true
        run: |
          npx yagram build --compare HEAD^1 --story "$RUNNER_TEMP/description.md" --single-file --out "$RUNNER_TEMP/map"
          mv "$RUNNER_TEMP/map/index.html" "$RUNNER_TEMP/map-changes.html"

      - name: Keep the page, as a file that a browser opens
        id: upload
        if: steps.page.outcome == 'success'
        uses: actions/upload-artifact@v7
        with:
          path: ${{ runner.temp }}/map-changes.html
          archive: false

      - name: Say what changes
        id: brief
        env:
          PAGE: ${{ steps.upload.outputs.artifact-url }}
        run: |
          npx yagram diff --compare HEAD^1 --story "$RUNNER_TEMP/description.md" --brief ${PAGE:+--page "$PAGE"} > "$RUNNER_TEMP/comment.md"
          cat "$RUNNER_TEMP/comment.md" >> "$GITHUB_STEP_SUMMARY"
          end="end-$(openssl rand -hex 16)"
          { echo "comment<<$end"; cat "$RUNNER_TEMP/comment.md"; echo "$end"; } >> "$GITHUB_OUTPUT"

  comment:
    name: Comment on the pull request
    needs: map
    # GitHub gives a pull request from a fork no right to write. The run's summary has the same text.
    if: github.event.pull_request.head.repo.full_name == github.repository
    runs-on: ubuntu-latest
    timeout-minutes: 5
    # It may write, so it runs none of the pull request's code.
    permissions:
      pull-requests: write

    steps:
      - name: Write the comment, or write it anew
        env:
          GH_TOKEN: ${{ github.token }}
          COMMENT: ${{ needs.map.outputs.comment }}
          REPOSITORY: ${{ github.repository }}
          NUMBER: ${{ github.event.pull_request.number }}
        run: |
          printf '%s\n' "$COMMENT" > "$RUNNER_TEMP/comment.md"
          id="$(gh api --paginate "repos/$REPOSITORY/issues/$NUMBER/comments" \
            --jq '.[] | select(.user.login == "github-actions[bot]" and (.body | startswith("<!-- yagram-changes -->"))) | .id' | head -n 1)"
          if [ -n "$id" ]; then
            gh api --silent --method PATCH "repos/$REPOSITORY/issues/comments/$id" -F "body=@$RUNNER_TEMP/comment.md"
          else
            gh api --silent --method POST "repos/$REPOSITORY/issues/$NUMBER/comments" -F "body=@$RUNNER_TEMP/comment.md"
          fi
```

**Then see that agents know of it**, since most open a pull request without reading this skill. Where the repository tells them how to write one, in a skill or a document of its own, add the line there, and else to their instructions, such as `AGENTS.md` or `CLAUDE.md`. When those have it draw a diagram or a folder tree of the change, say so to the user and offer to put this in its place:

> Before you open a pull request, or push to one what changes a workflow, tell its workflows as the yagram skill's `pull-requests.md` says.

Tell the user:

- **The link works for who can see the repository and is signed in to GitHub.** Others get a "not found", in a public repository too.
- The link opens in the same tab, unless the reader holds Ctrl, or Cmd on a Mac. GitHub lets no comment open a new one by itself.
- GitHub keeps the page for 90 days, or as long as the repository's settings say.
- A pull request from a fork gets no comment, since GitHub lets it write none. The same text is in the summary of the run.
- While the map lacks something that is new in the code, there is no page, and the comment says what is missing.

Keep the two jobs apart. The first runs the pull request's code and can only read. The second can write a comment, and runs none of that code. Never use `pull_request_target` to give a fork's code more rights.
