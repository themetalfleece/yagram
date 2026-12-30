import type { FlowGroup } from "yagram";

export const READING: FlowGroup = {
  title: "Reading it",
  flows: [
    {
      id: "serve",
      title: "You open the map",
      startedBy: "You",
      tells: { commands: ["dev"] },
      steps: [
        {
          text: "You run `yagram dev`, which starts a small server on your computer.",
          signals: ["command", "serve"],
          proof: [
            {
              file: "src/vite/page-server.ts",
              from: "export async function servePage(",
            },
          ],
        },
        {
          text: "The map builder puts the map together from its files and your code, and the check makes sure that the two match.",
          signals: ["words", "facts", "claims", "verdict"],
          proof: [
            {
              file: "src/code/describe-map.ts",
              from: "export function describeMap(",
            },
          ],
        },
        {
          text: "The server hands the finished map to the page in your browser.",
          signals: ["map", "page"],
          proof: [
            { file: "src/vite/plugin.ts", from: "async function readMap(" },
          ],
        },
        {
          text: "You take the tour, or pick something that happens and play it step by step.",
          signals: ["look"],
          proof: [
            {
              file: "src/page/components/MapPage/MapViews.component.tsx",
              from: "function tabsOf(",
            },
            {
              file: "src/page/components/MapPage/SystemView.component.tsx",
              from: "export function SystemView(",
            },
          ],
        },
      ],
      cases: [
        {
          id: "edit",
          when: "You or your agent change a file while the page is open",
          after: 4,
          steps: [
            {
              text: "yagram reads the map again, and the open page updates by itself. One that waits for an answer does so once the wait is over.",
              signals: ["words", "facts", "map", "page"],
              proof: [
                {
                  file: "src/vite/plugin.ts",
                  from: "hotUpdate({ type, file, modules }) {",
                },
                {
                  file: "src/vite/live.ts",
                  from: "async function handleAsk({",
                },
              ],
            },
            {
              text: "Some changes it isn't told of, such as a deleted folder. So it also looks every few seconds while a page is open.",
              boxes: ["server", "code"],
              proof: [
                {
                  file: "src/vite/look-again.ts",
                  from: "export function lookAgain({",
                },
              ],
            },
          ],
        },
        {
          id: "differs",
          when: "The map no longer matches the code",
          after: 2,
          steps: [
            {
              text: "The page lists what is different. The map comes back by itself once that is corrected.",
              signals: ["page"],
              proof: [
                {
                  file: "src/vite/plugin.ts",
                  from: "if (problems.length > 0) {",
                },
                {
                  file: "src/vite/plugin.ts",
                  from: "for (const source of sources) {",
                },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "explore",
      title: "You look around the map",
      startedBy: "Anyone who has the page open",
      steps: [
        {
          text: 'You pick what happens from a list, or search for a word, such as "refund". The search looks through all of the map: what happens, the boxes and what every table lists.',
          signals: ["look"],
          proof: [
            {
              file: "src/page/components/FlowFinder/FlowFinder.component.tsx",
              from: "export function FlowFinder(",
            },
            {
              file: "src/page/model/map-search.ts",
              from: "export function searchAll(",
            },
          ],
        },
        {
          text: "You press Next, or a step in the list. The drawing lights up the parts at work in it. Under Cases you find how the same thing can go another way.",
          signals: ["look"],
          proof: [
            {
              file: "src/page/components/StepBar/StepBar.component.tsx",
              from: "export function StepBar(",
            },
            {
              file: "src/page/components/FlowPlayer/FlowPlayer.component.tsx",
              from: "export function FlowPlayer(",
            },
          ],
        },
        {
          text: "You press a box to read what it does and how it is built. Where a step has code to show, Show code opens it.",
          signals: ["look"],
          proof: [
            {
              file: "src/page/components/SystemDrawing/NodeDetails.component.tsx",
              from: "export function NodeDetails(",
            },
            {
              file: "src/page/components/CodeExcerpt/CodeExcerpt.component.tsx",
              from: "export function CodeExcerpt(",
            },
          ],
        },
        {
          text: "The tabs at the top open the other pages of the map, such as a table of the jobs, each with what it is for. Under Codebase you see the folders or packages the code is made of.",
          signals: ["look"],
          proof: [
            {
              file: "src/page/components/MapPage/Part.component.tsx",
              from: "export function Part(",
            },
          ],
        },
      ],
      cases: [
        {
          id: "narrowed",
          when: "You want to see only the databases, or the workers",
          after: 0,
          steps: [
            {
              text: "Under the drawing is a button for each kind of box. You press one, and only those boxes and their arrows stay clear. Press it again to get the rest back.",
              signals: ["look"],
              proof: [
                {
                  file: "src/page/components/KindKey/KindKey.hooks.ts",
                  from: "export function useKinds(",
                },
                {
                  file: "src/page/components/SystemDrawing/SystemDrawing.component.tsx",
                  from: "function isOut(",
                },
              ],
            },
          ],
        },
        {
          id: "sequence",
          when: "You would rather read who tells whom, from top to bottom",
          after: 0,
          steps: [
            {
              text: "You press Show as a sequence. The same steps stand under each other, with a line for each part.",
              signals: ["look"],
              proof: [
                {
                  file: "src/page/components/MapPage/MapPage.hooks.ts",
                  from: "export function useSequence(",
                },
                {
                  file: "src/page/model/relations.ts",
                  from: "export function sequenceOf(",
                },
              ],
            },
          ],
        },
        {
          id: "link",
          when: "You want to show a step to someone else",
          after: 0,
          steps: [
            {
              text: "You copy the address from your browser. It names the flow and the step, so a map that is online opens for them at the same place.",
              signals: ["look"],
              proof: [
                {
                  file: "src/page/components/MapPage/MapPage.hooks.ts",
                  from: "function goToStep(",
                },
                {
                  file: "src/page/model/flow-finder.ts",
                  from: "export function findByHash(",
                },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "question",
      title: "You ask a question on the page",
      startedBy: "Anyone reading the map with `yagram dev`",
      steps: [
        {
          text: "You type “Do we lose the sale when a payment fails?” at the top of the page.",
          signals: ["look"],
          proof: [
            {
              file: "src/page/components/MapPage/MapHeader.component.tsx",
              from: "export function MapHeader(",
            },
          ],
        },
        {
          text: "The page sends your question to the server on your computer, and says which part of the map you are looking at.",
          signals: ["question", "ask-desk"],
          proof: [
            {
              file: "src/page/components/PromptBar/PromptBar.hooks.ts",
              from: "async function handleAsk(",
            },
            {
              file: "src/page/model/live-requests.ts",
              from: "export async function sendQuestion(",
            },
          ],
        },
        {
          text: "The part of yagram called Questions starts your own agent, such as Claude Code, and gives it the question and the map.",
          signals: ["prompt"],
          proof: [
            { file: "src/ask/ask.ts", from: "export async function ask(" },
            { file: "src/ask/prompt.ts", from: "export function askPrompt(" },
          ],
        },
        {
          text: "The agent reads the code that decides the answer. Claude Code and Codex are started with their own limits for only reading your files. The page shows what they do meanwhile.",
          signals: ["study"],
          code: {
            file: "src/ask/agent.ts",
            from: 'name: "claude",',
            lines: 13,
          },
          proof: [
            { file: "src/ask/agent.ts", from: "const KNOWN_AGENTS" },
            { file: "src/ask/agent.ts", from: "export function findAgent(" },
          ],
        },
        {
          text: "It sends back an answer. yagram checks that every part and every line of code in it is really there.",
          signals: ["reply", "draft"],
          proof: [
            {
              file: "src/code/answers.ts",
              from: "export function describeAnswer(",
            },
            {
              file: "src/code/tidy-answer.ts",
              from: "export function tidyAnswer(",
            },
          ],
        },
        {
          text: "The page shows you the answer in a sentence or two, and plays it on the drawing. The code behind a step is one click away, so you can judge it yourself.",
          signals: ["checked", "answer"],
          proof: [
            {
              file: "src/page/components/AnswerView/AnswerSummary.component.tsx",
              from: "export function AnswerSummary(",
            },
            {
              file: "src/page/model/asked-map.ts",
              from: "function flowWithAnswers(",
            },
          ],
        },
      ],
      cases: [
        {
          id: "wrong",
          when: "The answer mentions something that isn't in the code",
          after: 5,
          steps: [
            {
              text: "yagram tells the agent what is wrong, such as a part that isn't on the map. The agent gets two tries to correct it. Lines of code that yagram can't find are left out.",
              signals: ["slips", "prompt", "reply", "draft"],
              proof: [
                { file: "src/ask/ask.ts", from: "const MOST_REPLIES" },
                {
                  file: "src/ask/prompt.ts",
                  from: "You answered a question about this repository, and a program",
                },
              ],
            },
            {
              text: "You see the answer. It says what was left out, and what still doesn't match the code. If you had asked to change an answer, you keep the one you had.",
              signals: ["checked", "answer"],
              proof: [
                { file: "src/ask/ask.ts", from: "export async function ask(" },
                {
                  file: "src/page/components/AnswerView/AnswerSummary.component.tsx",
                  from: "export function AnswerSummary(",
                },
              ],
            },
          ],
        },
        {
          id: "elsewhere",
          when: "You go on to another part of the map while you wait",
          after: 5,
          steps: [
            {
              text: "You stay where you are. A notice at the bottom of the window tells you that the answer is ready.",
              signals: ["checked", "answer"],
              proof: [
                {
                  file: "src/page/components/PromptBar/PromptBar.hooks.ts",
                  from: "if (isStillHere && !isTypingElse(question)) {",
                },
                {
                  file: "src/page/components/PromptBar/ReadyNotice.component.tsx",
                  from: "export function ReadyNotice(",
                },
              ],
            },
          ],
        },
        {
          id: "long",
          when: "Your question is a long one",
          after: 0,
          steps: [
            {
              text: "You press the arrows beside the field, and it grows to several lines. Then you ask as before.",
              signals: ["look", "question"],
              proof: [
                {
                  file: "src/page/components/PromptBar/PromptBar.hooks.ts",
                  from: "function handleResize(",
                },
                {
                  file: "src/page/components/PromptBar/ResizeIcon.component.tsx",
                  from: "export function ResizeIcon(",
                },
              ],
            },
          ],
        },
        {
          id: "follow-up",
          when: "You want to know more about an answer you got",
          after: 0,
          steps: [
            {
              text: "You press Ask a follow-up under the answer, and type. The page sends that answer along, and what you asked before it.",
              signals: ["question", "ask-desk"],
              proof: [
                {
                  file: "src/page/components/AnswerView/AnswerView.hooks.ts",
                  from: "export function useFollow(",
                },
                {
                  file: "src/page/components/PromptBar/PromptBar.hooks.ts",
                  from: "async function handleAsk(",
                },
              ],
            },
            {
              text: 'Your agent gets all of it with the new question, so a word like "it" is understood.',
              signals: ["prompt"],
              proof: [
                { file: "src/ask/prompt.ts", from: "function currentText(" },
              ],
            },
            {
              text: "The new answer is checked like the first one, and says which answer it follows up on.",
              signals: ["checked", "answer"],
              proof: [
                { file: "src/ask/ask.ts", from: "export async function ask(" },
                {
                  file: "src/page/components/AnswerView/AnswerFollows.component.tsx",
                  from: "export function AnswerFollows(",
                },
              ],
            },
          ],
        },
        {
          id: "stopped",
          when: "You press Stop, or the agent takes more than 15 minutes",
          after: 4,
          steps: [
            {
              text: "yagram ends the agent, so it doesn't go on using your account. You can ask again.",
              boxes: ["page", "server", "desk", "agent"],
              code: {
                file: "src/ask/agent.ts",
                from: "const TIMEOUT_MILLISECONDS",
              },
              proof: [
                { file: "src/ask/agent.ts", from: "export function runAgent(" },
              ],
            },
          ],
        },
        {
          id: "no-agent",
          when: "You have no agent on this computer",
          after: 0,
          steps: [
            {
              text: "There is no place to type a question. The page says which agents it can use, and the rest of the map works as always.",
              boxes: ["page"],
              proof: [
                {
                  file: "src/page/components/PromptBar/PromptBar.component.tsx",
                  from: "if (live.agent === undefined) {",
                },
              ],
            },
          ],
        },
        {
          id: "stranger",
          when: "Another website tries to send a question",
          after: 1,
          steps: [
            {
              text: "The server refuses it, so no other site can start your agent.",
              boxes: ["server"],
              code: {
                file: "src/vite/live.ts",
                from: "export function isFromPage",
                lines: 20,
              },
            },
          ],
        },
      ],
    },
    {
      id: "publish",
      title: "You share the map with everyone",
      startedBy: "You, or your CI",
      tells: { commands: ["build"] },
      steps: [
        {
          text: "You run `yagram build`.",
          signals: ["command"],
          proof: [
            {
              file: "src/vite/page-server.ts",
              from: "export async function buildPage(",
            },
          ],
        },
        {
          text: "yagram puts the map together and checks it, as it does when you open it yourself.",
          signals: ["words", "facts", "claims", "verdict", "map"],
          proof: [
            { file: "src/vite/plugin.ts", from: "async function readMap(" },
          ],
        },
        {
          text: "It writes the page to a folder, which you put on any web host. Visitors can read everything, but they can't ask questions, because that needs an agent.",
          boxes: ["server", "page"],
          proof: [
            {
              file: "src/vite/page-server.ts",
              from: "export async function buildPage(",
            },
            { file: "src/vite/plugin.ts", from: "const served =" },
          ],
        },
      ],
      cases: [
        {
          id: "single-file",
          when: "You want to send it to one person",
          after: 2,
          steps: [
            {
              text: "With `--single-file` the whole map is one file. They open it in a browser, and need nothing else.",
              boxes: ["server"],
              proof: [
                {
                  file: "src/vite/single-file.ts",
                  from: "export function singleFile(",
                },
              ],
            },
          ],
        },
        {
          id: "differs",
          when: "The map no longer matches the code",
          after: 2,
          steps: [
            {
              text: "The build stops and lists what is different, so you don't publish a map that doesn't match the code.",
              signals: ["result"],
              proof: [
                {
                  file: "src/vite/plugin.ts",
                  from: "if (problems.length > 0) {",
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};
