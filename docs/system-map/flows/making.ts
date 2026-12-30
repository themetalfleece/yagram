import type { FlowGroup } from "yagram";

export const MAKING: FlowGroup = {
  title: "Making a map",
  flows: [
    {
      id: "first-map",
      title: "Your agent maps your repository for the first time",
      startedBy: "You type `/yagram`, or `$yagram` in Codex",
      steps: [
        {
          text: "Your agent opens the skill, which tells it how to make a map from start to end.",
          signals: ["instructions"],
          proof: [
            {
              file: "skills/yagram/SKILL.md",
              from: "## When asked for `/yagram`",
            },
          ],
        },
        {
          text: "It reads your documents and your code, to learn which parts the system has and what happens in it.",
          signals: ["study"],
          proof: [
            {
              file: "skills/yagram/starting.md",
              from: "1. **Read before you draw**",
            },
          ],
        },
        {
          text: "It writes the map's files: the drawing, the tour, the flows (what happens, step by step), and a look that matches your own app.",
          signals: ["write"],
          proof: [
            {
              file: "skills/yagram/starting.md",
              from: "2. **Draw the running system**",
            },
          ],
        },
        {
          text: "It runs the check, which compares what it wrote with your code.",
          signals: ["load", "words", "facts", "claims"],
          boxes: ["agent"],
          proof: [
            {
              file: "skills/yagram/starting.md",
              from: "7. **Write the flows**",
            },
            {
              file: "src/code/describe-map.ts",
              from: "export function describeMap(",
            },
          ],
        },
        {
          text: "The check lists what doesn't match, such as a job that doesn't exist. The agent corrects it and checks again, until everything does.",
          signals: ["verdict", "problems", "write"],
          proof: [
            {
              file: "skills/yagram/starting.md",
              from: "7. **Write the flows**",
            },
            { file: "src/code/catalog.ts", from: "function describeItems(" },
          ],
        },
        {
          text: "It tells you that the map is ready, and which parts it was unsure of, so you know what to read first.",
          boxes: ["agent", "you"],
          proof: [
            {
              file: "skills/yagram/SKILL.md",
              from: "4. **Tell the user** what the map covers",
            },
          ],
        },
      ],
      cases: [
        {
          id: "unknown",
          when: "The code doesn't say something, such as who runs the server",
          after: 2,
          steps: [
            {
              text: "The agent asks you, and writes your answer into the map.",
              boxes: ["agent", "you"],
              signals: ["write"],
              proof: [
                {
                  file: "skills/yagram/starting.md",
                  from: "1. **Read before you draw**",
                },
              ],
            },
          ],
        },
        {
          id: "disagree",
          when: "A document says one thing and the code does another",
          after: 2,
          steps: [
            {
              text: "The map shows what the code does. The agent tells you about the document, so you can correct it.",
              signals: ["write"],
              boxes: ["you"],
              proof: [
                {
                  file: "skills/yagram/SKILL.md",
                  from: "**Where the code and a document disagree",
                },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "install",
      title: "You add the skill to a repository",
      startedBy: "You",
      tells: { commands: ["skill"] },
      steps: [
        {
          text: "You run `npx yagram skill` in the repository.",
          signals: ["command"],
          proof: [{ file: "src/cli/cli.ts", from: "async function skill(" }],
        },
        {
          text: "yagram copies the skill into the folders where Claude Code, Codex and other agents look for one.",
          signals: ["install"],
          code: {
            file: "src/cli/skill.ts",
            from: "export function findSkillFolders",
            lines: 6,
          },
          proof: [
            {
              file: "src/cli/skill.ts",
              from: "export async function locateSkill(",
            },
            { file: "src/cli/skill.ts", from: "export function installSkill(" },
          ],
        },
        {
          text: "It tells you what to do next: type `/yagram` to your agent, or `$yagram` in Codex.",
          signals: ["result"],
          proof: [
            {
              file: "src/cli/cli.ts",
              from: "Ask your agent for /yagram, or $yagram in Codex",
            },
          ],
        },
      ],
      cases: [],
    },
    {
      id: "index",
      title: "You map code in Python, Rust or another language",
      startedBy: "You",
      tells: { commands: ["index"] },
      steps: [
        {
          text: "You run the indexer of your language, such as `scip-python`. It asks a compiler or type checker where each name is defined and used, so nothing is guessed. TypeScript, JavaScript and Go need none.",
          boxes: ["code"],
          proof: [
            {
              file: "skills/yagram/sources.md",
              from: "For the connections of a language other than",
            },
            {
              file: "src/sources/scip-index.ts",
              from: "export type IndexedFile",
            },
          ],
        },
        {
          text: "You run `yagram index`, and name the file the indexer wrote. It lists any use that it cannot place.",
          signals: ["command"],
          proof: [
            {
              file: "src/cli/write-index.ts",
              from: "export async function writeIndex(",
            },
          ],
        },
        {
          text: "yagram keeps only which file uses which, in a small text file beside the map. You commit it, so the check needs no indexer.",
          boxes: ["files"],
          code: {
            file: "src/sources/connections.ts",
            from: "export function connectionsIn",
            lines: 10,
          },
          proof: [
            {
              file: "src/cli/write-index.ts",
              from: "export async function writeIndex(",
            },
          ],
        },
      ],
      cases: [],
    },
    {
      id: "upgrade",
      title: "You get a newer version of yagram",
      startedBy: "You type `/yagram upgrade`",
      tells: { commands: ["skill"] },
      steps: [
        {
          text: "Your agent installs the latest yagram, as it would any other package. Your map stays as it is for now.",
          boxes: ["agent"],
          proof: [
            {
              file: "skills/yagram/SKILL.md",
              from: "1. Note the version that `yagram --version` prints",
            },
          ],
        },
        {
          text: "It runs `yagram skill`, which replaces the skill in your repository with the one of the new version.",
          signals: ["install"],
          proof: [
            {
              file: "skills/yagram/SKILL.md",
              from: "2. Run `yagram skill`, and read this file again",
            },
            { file: "src/cli/skill.ts", from: "export function installSkill(" },
          ],
        },
        {
          text: "It reads what changed between the two versions, and corrects the map where something has to change.",
          signals: ["instructions", "write"],
          proof: [
            {
              file: "skills/yagram/SKILL.md",
              from: "3. Read `CHANGELOG.md` in the installed package",
            },
          ],
        },
        {
          text: "It runs the check, then tells you what is new.",
          signals: ["verdict", "problems"],
          proof: [
            {
              file: "skills/yagram/SKILL.md",
              from: "4. Run `yagram check` and fix what it names.",
            },
          ],
        },
      ],
      cases: [
        {
          id: "bot",
          when: "A bot that updates packages, such as Renovate, brings the new version",
          after: 0,
          steps: [
            {
              text: "When the new version changes the skill, the check fails on the bot's pull request, because yours is still the old one. You run `yagram skill` on that branch and commit what it writes.",
              signals: ["result", "command", "install"],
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
      id: "by-hand",
      title: "You start a map without an agent",
      startedBy: "You",
      tells: { commands: ["init"] },
      steps: [
        {
          text: "You run `yagram init`.",
          signals: ["command"],
          proof: [{ file: "src/cli/cli.ts", from: "function init(" }],
        },
        {
          text: "yagram writes a small example map that already works. You change it, one part at a time, into a map of your system.",
          boxes: ["command", "files"],
          code: {
            file: "src/cli/init.ts",
            from: "export function startMap",
          },
        },
        {
          text: "It adds the skill too, in case an agent takes over later.",
          signals: ["install"],
          proof: [
            {
              file: "src/cli/init.ts",
              from: "...skills.map((skillFolder) => installSkill",
            },
          ],
        },
      ],
      cases: [
        {
          id: "untouched",
          when: "You check it while it is still the example",
          after: 2,
          steps: [
            {
              text: "The check fails and says that the map is still the example, so nobody takes it for a map of your system.",
              signals: ["result"],
              proof: [
                { file: "src/cli/init.ts", from: "export function isStarter(" },
              ],
            },
          ],
        },
        {
          id: "taken",
          when: "There is a map already",
          after: 1,
          steps: [
            {
              text: "yagram stops, and tells you that the folder has a map already. Your map stays as it was.",
              signals: ["result"],
              proof: [
                { file: "src/cli/init.ts", from: "if (hasConfig(folder)) {" },
              ],
            },
          ],
        },
      ],
    },
  ],
};
