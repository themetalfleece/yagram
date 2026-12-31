import type { FlowGroup } from "yagram";

export const KEEPING: FlowGroup = {
  title: "Keeping it true",
  flows: [
    {
      id: "check",
      title: "The map is checked against the code",
      startedBy: "Your CI, or you",
      tells: { commands: ["check"] },
      steps: [
        {
          text: "Your CI runs `yagram check`, as it runs your tests.",
          signals: ["command", "load"],
          proof: [
            { file: "skills/yagram/starting.md", from: "10. **Wire it in**" },
            { file: "src/cli/cli.ts", from: "async function check(" },
          ],
        },
        {
          text: "yagram reads the map's files, then finds in the code what they talk about, such as every job and every page.",
          signals: ["words", "facts"],
          proof: [
            {
              file: "src/config/load-map.ts",
              from: "export async function loadMap(",
            },
            {
              file: "src/code/describe-map.ts",
              from: "export function describeMap(",
            },
          ],
        },
        {
          text: "It compares the two. Does every job on the map still exist? Is a new one missing? Are the lines of code it shows still there?",
          signals: ["claims", "verdict"],
          proof: [
            { file: "src/code/catalog.ts", from: "function describeItems(" },
            {
              file: "src/code/excerpts.ts",
              from: "export function findLines(",
            },
          ],
        },
        {
          text: "Everything matches, so the check passes.",
          signals: ["problems", "result"],
          proof: [{ file: "src/cli/cli.ts", from: "async function check(" }],
        },
      ],
      cases: [
        {
          id: "differs",
          when: "Something is missing, or gone",
          after: 3,
          steps: [
            {
              text: "The check fails, so the pull request does too. It prints a sentence for each difference that says what to change.",
              signals: ["problems", "result"],
              code: {
                file: "src/cli/cli.ts",
                from: "The map and the code differ. See",
                lines: 3,
              },
              proof: [
                { file: "src/cli/cli.ts", from: "async function check(" },
              ],
            },
          ],
        },
        {
          id: "service",
          when: "The code uses an outside service that the map doesn't have",
          after: 3,
          steps: [
            {
              text: "The check knows some thirty services, such as Stripe, by the package that speaks to them. It fails and names the one that is missing.",
              signals: ["problems", "result"],
              proof: [
                {
                  file: "src/check/outside-services.ts",
                  from: "export function checkOutsideServices(",
                },
              ],
            },
          ],
        },
        {
          id: "meaning",
          when: "A sentence on the map is wrong, but every name in it is right",
          after: 3,
          steps: [
            {
              text: "The check passes, because it compares names and doesn't understand sentences. When the code behind the sentence changes, yagram names it, and your agent reads the two again.",
              signals: ["problems", "result"],
              boxes: ["agent"],
              proof: [
                {
                  file: "skills/yagram/SKILL.md",
                  from: "It cannot read meaning, nor tell",
                },
                {
                  file: "src/changes/claims-to-reread.ts",
                  from: "export function claimsToReread(",
                },
              ],
            },
          ],
        },
        {
          id: "old-skill",
          when: "yagram was updated, but the skill in your repository wasn't",
          after: 3,
          steps: [
            {
              text: "The check fails and tells you to run `yagram skill`. Otherwise your agent would go on following old instructions.",
              boxes: ["skill"],
              signals: ["result"],
              proof: [
                {
                  file: "src/cli/skill.ts",
                  from: "export function checkSkill(",
                },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "sentence",
      title: "A sentence stops being true",
      startedBy: "Somebody, who changes the code",
      tells: { commands: ["diff"] },
      steps: [
        {
          text: "The map says “Orders expire after a week”. Beside that sentence, your agent noted which function decides it. Now somebody changes the function, and a week becomes a day.",
          boxes: ["files", "code"],
          proof: [
            { file: "src/config/map.types.ts", from: "export type Proof" },
            {
              file: "skills/yagram/SKILL.md",
              from: "- **`proof` ties a sentence to the code",
            },
          ],
        },
        {
          text: "On their branch, `yagram diff --compare main` reads that function twice: as it was where the branch started, and as it is now.",
          signals: ["command", "compare", "history"],
          proof: [
            {
              file: "src/changes/load-changes.ts",
              from: "async function versionAt(",
            },
            {
              file: "src/code/definitions.ts",
              from: "export function partAt(",
            },
          ],
        },
        {
          text: "The function changed and the sentence didn't, so yagram names the sentence. Moving the function, or a new layout, doesn't count.",
          signals: ["changes", "result"],
          proof: [
            {
              file: "src/changes/claims-to-reread.ts",
              from: "export function claimsToReread(",
            },
            { file: "src/code/claims.ts", from: "function plain(" },
          ],
        },
        {
          text: "Your agent reads the two side by side. “After a week” becomes “after a day”. Had the sentence still been right, it would have stayed.",
          signals: ["study", "write"],
          proof: [
            {
              file: "skills/yagram/SKILL.md",
              from: '- **"Read these again"**',
            },
          ],
        },
      ],
      cases: [
        {
          id: "no-code",
          when: "The sentence names no code",
          after: 1,
          steps: [
            {
              text: "Nothing notices. That is why `yagram due` lists the sentences that name no code, for your agent to add it.",
              signals: ["command", "result"],
              proof: [
                { file: "src/cli/cli.ts", from: "function printUnproven(" },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "due",
      title: "You are reminded to have the map read again",
      startedBy: "A schedule in your CI, or you",
      tells: { commands: ["due"] },
      steps: [
        {
          text: "The check compares names on every change, but it can't tell when a sentence is no longer true. So your CI also runs `yagram due` each week.",
          signals: ["command"],
          proof: [
            { file: "skills/yagram/starting.md", from: "10. **Wire it in**" },
            { file: ".github/workflows/map-due.yml" },
          ],
        },
        {
          text: "yagram asks git which files changed since the map was last read against the code. The date of that reading is in the map's files.",
          boxes: ["command", "code", "files"],
          proof: [
            {
              file: "src/check/review.ts",
              from: "export function reviewSince(",
            },
          ],
        },
        {
          text: "It also names each sentence whose code changed while its words stayed, such as “Orders expire after a week”, when the code now says a day.",
          signals: ["compare", "history", "changes"],
          proof: [
            {
              file: "src/changes/load-changes.ts",
              from: "export async function rereadSince(",
            },
            {
              file: "src/changes/claims-to-reread.ts",
              from: "export function claimsToReread(",
            },
          ],
        },
        {
          text: "That was over a month ago, so the run fails, which is your reminder. It holds up no pull request.",
          signals: ["result"],
          code: {
            file: "src/cli/cli.ts",
            from: "That is over a month ago.",
          },
          proof: [
            { file: "src/check/review.ts", from: "const REVIEW_DAYS" },
            { file: "src/cli/cli.ts", from: "if (isOld && hasChanged) {" },
          ],
        },
        {
          text: "You type `/yagram update`. Your agent reads those sentences against their code first, then what else changed, and corrects the map.",
          signals: ["study", "write"],
          proof: [
            {
              file: "skills/yagram/SKILL.md",
              from: "2. On a branch, take in the main branch first",
            },
          ],
        },
        {
          text: "It writes down today's date, so the next reading starts from here.",
          signals: ["write"],
          proof: [
            {
              file: "skills/yagram/SKILL.md",
              from: "4. Set `reviewed` to today",
            },
            { file: "src/check/review.ts", from: "function reviewCommit(" },
          ],
        },
      ],
      cases: [
        {
          id: "quiet",
          when: "Nothing changed, or the last reading is recent",
          after: 2,
          steps: [
            {
              text: "The run passes, and nothing has to be read yet.",
              signals: ["result"],
              proof: [
                {
                  file: "src/check/review.ts",
                  from: "isOld: days > REVIEW_DAYS",
                },
                { file: "src/cli/cli.ts", from: "async function due(" },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "pull-request",
      title: "You look at what a pull request changes",
      startedBy: "You, or your CI",
      tells: { commands: ["diff"] },
      steps: [
        {
          text: "A pull request is a change that waits for somebody to accept it. Its code is on a branch, beside the main version, `main`. On that branch you run `yagram diff --compare main`.",
          signals: ["command", "compare"],
          proof: [{ file: "src/cli/cli.ts", from: "async function diff(" }],
        },
        {
          text: "yagram finds the commit where the branch started, so that what others added to `main` later isn't counted as yours.",
          signals: ["history"],
          code: {
            file: "src/changes/snapshot.ts",
            from: 'args: ["merge-base"',
          },
          proof: [
            {
              file: "src/changes/snapshot.ts",
              from: "export function forkPoint(",
            },
          ],
        },
        {
          text: "It reads the map as it was at that commit, from a temporary copy. The files you are working on are not touched.",
          signals: ["earlier"],
          proof: [
            {
              file: "src/changes/snapshot.ts",
              from: "export async function withSnapshot<Result>(",
            },
          ],
        },
        {
          text: "It compares that map with the one on your branch, and lists the parts and flows that are new, changed or gone.",
          signals: ["words", "facts", "changes"],
          proof: [
            {
              file: "src/changes/compare-maps.ts",
              from: "export function compareMaps(",
            },
          ],
        },
        {
          text: "It also reads the code files that the branch changed, in both versions. So it can draw which files are new, moved or gone, and which imports are.",
          signals: ["history"],
          proof: [
            {
              file: "src/changes/structure.ts",
              from: "export function structureChanges(",
            },
            {
              file: "src/changes/earlier-files.ts",
              from: "export function changedFiles(",
            },
          ],
        },
        {
          text: "You get the list as text to paste into the pull request. It also names the sentences and flows whose code changed while their words stayed, so you can read those again.",
          signals: ["result"],
          proof: [
            {
              file: "src/changes/to-markdown.ts",
              from: "export function changesToMarkdown(",
            },
            {
              file: "src/changes/claims-to-reread.ts",
              from: "export function claimsToReread(",
            },
          ],
        },
      ],
      cases: [
        {
          id: "drawn",
          when: "You would rather see it on the drawing",
          after: 0,
          steps: [
            {
              text: "You run `yagram dev --compare main` instead.",
              signals: ["command", "serve"],
              proof: [
                { file: "src/cli/cli.ts", from: 'if (command === "dev") {' },
              ],
            },
            {
              text: "The page opens on the list of changes, and the drawing marks each part that is new or different.",
              signals: ["page"],
              boxes: ["comparison"],
              proof: [
                {
                  file: "src/vite/plugin.ts",
                  from: "return mapModule({ ...map, changes",
                },
                {
                  file: "src/page/components/ChangesView/ChangesView.component.tsx",
                  from: "export function ChangesView(",
                },
              ],
            },
          ],
        },
        {
          id: "story",
          when: "Your agent also tells which workflows are different",
          after: 3,
          tells: { commands: ["story"] },
          steps: [
            {
              text: "Your agent writes how each workflow went before and how it goes now, and runs `yagram story`.",
              signals: ["command", "compare"],
              proof: [
                { file: "src/cli/cli.ts", from: "async function story(" },
              ],
            },
            {
              text: "yagram looks up the code of each step, the earlier ones in the earlier version. A workflow whose code isn't there is left out, and it says why.",
              signals: ["history", "changes"],
              proof: [
                {
                  file: "src/changes/story.ts",
                  from: "export async function describeStory(",
                },
              ],
            },
            {
              text: "It prints the workflows as a comment that nobody sees in the pull request's description. Your CI reads them from there, checks them again and puts them on the page.",
              signals: ["result"],
              proof: [
                {
                  file: "src/changes/story.ts",
                  from: "export function storyComment(",
                },
              ],
            },
          ],
        },
        {
          id: "shallow",
          when: "Your CI downloaded only the newest commit",
          after: 1,
          steps: [
            {
              text: "yagram can't find where the branch started. It says so, and tells you to fetch more of the history.",
              signals: ["history", "changes", "result"],
              proof: [
                {
                  file: "src/changes/snapshot.ts",
                  from: "export function forkPoint(",
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};
