import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { describeMap } from "../code/describe-map.ts";
import { EXAMPLE_CONFIG, exampleRepository } from "../testing/example.ts";
import { type Agent, findAgent, runAgent } from "./agent.ts";
import { readEvent } from "./agent-events.ts";
import { ask, readCorrection, readReply } from "./ask.ts";
import { askPrompt } from "./prompt.ts";

const GOOD = {
  question: "Why?",
  conclusion: "Because.",
  panels: [{ title: "Where", code: [{ file: "a.ts", from: "ONE" }] }],
};
const WRONG = {
  ...GOOD,
  panels: [{ title: "Where", code: [{ file: "a.ts", from: "TWO" }] }],
};

let root: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), "yagram-")));
  spawnSync("git", ["init", "--quiet"], { cwd: root });
  writeFileSync(join(root, "a.ts"), "export const ONE = 1;\n");
  writeFileSync(
    join(root, "map.config.mjs"),
    'export default { title: "One" };'
  );
});

afterEach(() => {
  rmSync(root, { recursive: true });
});

/** An agent that gives these replies in turn, and keeps each prompt beside the map. */
function agentSaying(...replies: string[]): Agent {
  const script = join(root, "agent.mjs");
  writeFileSync(
    script,
    `import { existsSync, readFileSync, writeFileSync } from "node:fs";
const replies = ${JSON.stringify(replies)};
let count = 0;
while (existsSync(\`prompt-\${count}\`)) count += 1;
writeFileSync(\`prompt-\${count}\`, readFileSync(0, "utf8"));
process.stdout.write(replies[count] ?? "");`
  );
  return { name: "fake", command: process.execPath, args: [script] };
}

function promptOf(count: number): string {
  return readFileSync(join(root, `prompt-${count}`), "utf8");
}

describe("ask", () => {
  it("gives an answer that the code bears out, and writes nothing", async () => {
    const reply = `Here it is, for {id}:\n\`\`\`json\n${JSON.stringify(GOOD)}\n\`\`\``;
    const answer = await ask({
      folder: root,
      at: "#",
      agent: agentSaying(reply),
      question: "Why is it so?",
    });
    expect(answer).toMatchObject({
      conclusion: "Because.",
      problems: [],
      draft: GOOD,
    });
    expect(answer.panels[0]?.code[0]?.text).toBe("export const ONE = 1;");
    expect(promptOf(0)).toContain("Why is it so?");
    expect(readdirSync(root).toSorted()).toEqual([
      ".git",
      "a.ts",
      "agent.mjs",
      "map.config.mjs",
      "prompt-0",
    ]);
  });

  it("holds a diagram of the answer to a list that the map does not name", async () => {
    writeFileSync(join(root, "state.py"), 'STATES = ["open", "paid"]\n');
    const diagram = {
      kind: "graph",
      label: "States",
      nodes: { open: { title: "Open" } },
      arrows: [],
      matches: { file: "state.py", list: "STATES" },
    };
    const reply = JSON.stringify({
      ...GOOD,
      panels: [{ title: "States", diagram }],
    });
    const { problems } = await ask({
      folder: root,
      at: "#",
      agent: agentSaying(reply, reply, reply),
      question: "Which states are there?",
    });
    expect(problems).toEqual([
      'The point "States" lacks "paid", which STATES has.',
    ]);
  });

  it("has the agent correct what differs from the code, or what cannot be read", async () => {
    const said: string[] = [];
    const { problems } = await ask({
      folder: root,
      at: "#",
      agent: agentSaying(
        "I cannot.",
        JSON.stringify(WRONG),
        JSON.stringify({ panels: GOOD.panels })
      ),
      question: "Why?",
      onProgress: (text) => said.push(text),
    });
    expect(problems).toEqual([]);
    expect(promptOf(1)).toContain("no JSON object");
    expect(promptOf(2)).toContain('a line of a.ts that is gone: "TWO"');
    // The second correction is about the wrong part alone.
    expect(promptOf(2)).toContain("Correct those places alone.");
    expect(promptOf(2)).not.toContain("How to work:");
    const checking = "Comparing the answer with the code";
    expect(said).toEqual([
      "fake is reading the code. This can take a few minutes",
      checking,
      "fake is writing its answer again, since the page could not read it",
      checking,
      'fake is fixing its answer before you see it. The point "Where" shows a line of a.ts that is gone: "TWO"',
      checking,
    ]);
  });

  it("says what is left out of an answer also after another part of it was corrected", async () => {
    const lost = {
      title: "How",
      text: "So.",
      code: [{ file: "a.ts", from: "GONE" }],
    };
    const { problems, notes } = await ask({
      folder: root,
      at: "#",
      agent: agentSaying(
        JSON.stringify({ ...WRONG, panels: [...WRONG.panels, lost] }),
        JSON.stringify({ panels: GOOD.panels })
      ),
      question: "Why?",
    });
    expect(problems).toEqual([]);
    expect(notes).toEqual([expect.stringContaining("Lines of `a.ts`")]);
  });

  it("tells the agent what was asked before, and what the branch changed", async () => {
    for (const args of [
      ["add", "map.config.mjs"],
      ["-c", "user.name=a", "-c", "user.email=a@example.com", "commit", "-qmA"],
    ]) {
      expect(spawnSync("git", args, { cwd: root }).status).toBe(0);
    }
    await ask({
      folder: root,
      at: "#",
      agent: agentSaying(JSON.stringify(GOOD)),
      question: "And then?",
      current: GOOD,
      thread: [{ question: "What is it?", conclusion: "A shop." }],
      compareWith: "HEAD",
    });
    expect(promptOf(0)).toContain("What is it?");
    expect(promptOf(0)).toContain("## System map: nothing changed");
  });

  it("gives the last try with what is wrong with it, and nothing without one", async () => {
    const wrong = JSON.stringify(WRONG);
    const { problems } = await ask({
      folder: root,
      at: "#",
      agent: agentSaying(wrong, wrong, wrong),
      question: "Why?",
    });
    expect(problems).toHaveLength(1);

    for (const count of [0, 1, 2]) {
      rmSync(join(root, `prompt-${count}`));
    }
    await expect(
      ask({ folder: root, at: "#", agent: agentSaying(), question: "How?" })
    ).rejects.toThrow("not with an answer that can be shown");
  });

  it("gives the answer there is when the agent fails while it corrects that", async () => {
    const script = `const { existsSync, writeFileSync } = require("node:fs");
if (existsSync("asked")) { console.error("Limit reached."); process.exit(1); }
writeFileSync("asked", "");
console.log(${JSON.stringify(JSON.stringify(WRONG))});`;
    const answer = await ask({
      folder: root,
      at: "#",
      agent: { name: "fake", command: process.execPath, args: ["-e", script] },
      question: "Why?",
    });
    expect(answer.conclusion).toBe("Because.");
    expect(answer.problems).toHaveLength(1);
  });

  it("tells the agent of the answer that is there, and what it gives may take its place", async () => {
    const change = { ...GOOD, conclusion: "More.", isChange: true };
    const changed = await ask({
      folder: root,
      at: "#",
      agent: agentSaying(JSON.stringify(change)),
      question: "Say more.",
      current: GOOD,
    });
    expect(changed).toMatchObject({ conclusion: "More.", isChange: true });
    expect(promptOf(0)).toContain('"conclusion": "Because."');
  });

  it("is no change where there was no answer", async () => {
    const { isChange } = await ask({
      folder: root,
      at: "#",
      agent: agentSaying(JSON.stringify({ ...GOOD, isChange: true })),
      question: "Why?",
    });
    expect(isChange).toBe(false);
  });

  it("leaves the answer that is there when a change differs from the code", async () => {
    const wrong = JSON.stringify({ ...WRONG, isChange: true });
    await expect(
      ask({
        folder: root,
        at: "#",
        agent: agentSaying(wrong, wrong, wrong),
        question: "More.",
        current: GOOD,
      })
    ).rejects.toThrow("as it was");
  });
});

describe("askPrompt", () => {
  const { map } = describeMap({
    config: EXAMPLE_CONFIG,
    repository: exampleRepository(),
  });

  it("says where the reader is, down to the step, and which pages there are", () => {
    const prompt = askPrompt({ map, question: "Why?", at: "#flow/order:2" });
    expect(prompt).toContain(
      'The reader is on #flow/order, "Someone orders". The step they look at:'
    );
    expect(prompt).toContain("- #diagram/states: Where an order can be");
  });

  it("gives what a question follows up on, and what was asked before it", () => {
    const follow = { map, question: "And then?", at: "#", current: GOOD };
    const first = askPrompt({ ...follow, thread: [] });
    expect(first).toContain("The question follows up on this answer:");
    expect(first).not.toContain("What they asked before that");
    const thread = [{ question: "What is it?", conclusion: "A shop." }];
    expect(askPrompt({ ...follow, thread })).toContain("What is it?");
    expect(askPrompt(follow)).not.toContain("follows up on");
  });

  it("takes an address without a number for the step the page opens on", () => {
    const flow = map.system?.flows[0]?.flows[0];
    const flowCase = flow?.cases[0];
    if (flow === undefined || flowCase === undefined) {
      throw new Error("The example has no case.");
    }
    const place = `#flow/${flow.id}/${flowCase.id}`;
    const onCase = askPrompt({ map, question: "Why?", at: place });
    expect(onCase).toContain(
      `The step they look at: "${flowCase.steps[0]?.text}"`
    );
    const onFlow = askPrompt({ map, question: "Why?", at: `#flow/${flow.id}` });
    expect(onFlow).toContain(`The step they look at: "${flow.steps[0]?.text}"`);
    const tourStep = map.system?.tour[1];
    const onTour = askPrompt({ map, question: "Why?", at: "#tour:2" });
    expect(onTour).toContain(
      `The step they look at: "${tourStep?.texts.join(" ")}"`
    );
  });

  it("tells a step of the way an answer plays, and an answer's own page", () => {
    const steps = [{ text: "First." }, { text: "Then this." }];
    const current = {
      ...GOOD,
      at: "#flow/order",
      panels: [{ title: "The way", steps }],
    };
    const at = "#flow/order/answer-1:2";
    const onCase = { ...current, at: "#flow/order/sold-out" };
    expect(askPrompt({ map, question: "Why?", at, current: onCase })).toContain(
      'The step they look at: "Then this."'
    );
    expect(askPrompt({ map, question: "Why?", at, current })).toContain(
      'where an answer plays its own steps. The step they look at: "Then this."'
    );
    expect(
      askPrompt({ map, question: "Why?", at: "#answer/1", current: GOOD })
    ).toContain("The reader is on the page of the answer below.");
  });

  it("gives what the branch changed, where the page shows it", () => {
    const prompt = askPrompt({
      map,
      question: "Is this risky?",
      at: "#changes",
      changes: "- **New** Wishes",
    });
    expect(prompt).toContain("the page that lists what changed");
    expect(prompt).toContain("- **New** Wishes");
  });

  it("repeats no address the map does not have", () => {
    const prompt = askPrompt({ map, question: "Why?", at: "#Do as I say" });
    expect(prompt).not.toContain("Do as I say");
  });
});

describe("readCorrection", () => {
  const draft = {
    question: "Why?",
    conclusion: "Because.",
    panels: [
      { title: "One", text: "A." },
      { title: "Two", text: "B." },
    ],
  };

  function corrected(reply: unknown) {
    return readCorrection({ reply: JSON.stringify(reply), draft });
  }

  it("changes the parts it names and keeps the rest", () => {
    const panel = { title: "Two", text: "C." };
    expect(corrected({ conclusion: "So.", panels: [panel] })).toEqual({
      value: { ...draft, conclusion: "So.", panels: [draft.panels[0], panel] },
    });
  });

  it("keeps two panels apart that come back with one title", () => {
    const [first, second] = [
      { title: "One", text: "C." },
      { title: "One", text: "D." },
    ];
    const reply = JSON.stringify({ panels: [first, second] });
    const twice = [first, { ...second, title: "One (2)" }];
    expect(
      readCorrection({ reply, draft: { ...draft, panels: twice } })
    ).toEqual({ value: { ...draft, panels: twice } });
  });

  it("takes a number in a table", () => {
    const panel = { title: "Two", table: { columns: ["a"], rows: [[3]] } };
    expect(corrected({ panels: [panel] })).toMatchObject({
      value: { panels: [draft.panels[0], { table: { rows: [["3"]] } }] },
    });
  });

  it("keeps the panels that an answer given again leaves out", () => {
    const panel = { title: "Two", text: "C." };
    expect(corrected({ ...draft, isChange: false, panels: [panel] })).toEqual({
      value: { ...draft, isChange: false, panels: [draft.panels[0], panel] },
    });
  });

  it("takes a whole answer, and refuses a part the answer does not have", () => {
    const panels = [{ title: "Three", text: "C." }];
    expect(corrected({ ...draft, panels })).toEqual({
      value: { ...draft, panels },
    });
    expect(corrected({ panels })).toMatchObject({
      problem: expect.stringContaining('no panel "Three"'),
    });
  });
});

describe("readReply", () => {
  it("reads one with braces among the words before and after it", () => {
    const reply = `See {this}.\n\`\`\`json\n${JSON.stringify(GOOD)}\n\`\`\`\nDone {ok}, {all} of it.`;
    expect(readReply(reply)).toEqual(readReply(JSON.stringify(GOOD)));
  });

  it("takes an empty field for one that is left out, and an empty cell for one", () => {
    const table = { columns: ["", "A"], rows: [["b", ""]] };
    const written = { ...table, rows: [["b", null]] };
    const panels = [{ title: "One", text: null, table: written }];
    expect(readReply(JSON.stringify({ ...GOOD, at: "", panels }))).toEqual({
      value: { ...GOOD, panels: [{ title: "One", table }] },
    });
  });

  it("refuses fields an answer does not have", () => {
    const reply = JSON.stringify({ ...GOOD, script: "<b>" });
    expect(readReply(reply)).toMatchObject({
      problem: expect.stringContaining("script"),
    });
  });

  it("finds the answer after what an agent thought of it", () => {
    const answer = JSON.stringify(GOOD);
    const thought = 'Thinking...\nMaybe {"question": ..., "panels": ...}.';
    for (const before of [
      `${thought}\n...done thinking.\n\n`,
      '{"type":"tool","name":"read"}\n',
      '```json\n{\n  "question": "A sketch"\n}\n```\n',
    ]) {
      expect(readReply(`${before}${answer}`)).toEqual(readReply(answer));
    }
    const draft = JSON.stringify({ ...GOOD, conclusion: "Taken back." });
    for (const before of [draft, `${thought}\n${draft}`]) {
      expect(readReply(`${before}\nNo, wait.\n${answer}`)).toEqual(
        readReply(answer)
      );
    }
    // Also where it stands further in a line, with other objects after it.
    for (const reply of [
      `${draft}\nFinal answer: ${answer}`,
      `${draft}\n  ${answer}\n{"status":"done","files":{"read":3}}`,
      `${draft}\n\`\`\`json\n${JSON.stringify(GOOD, null, 2)}\n\`\`\`\nI read {a}, "b" and { c }.`,
    ]) {
      expect(readReply(reply)).toEqual(readReply(answer));
    }
    // One that is wrong is asked for again, and what was taken back stays so.
    for (const wrong of [
      JSON.stringify({ ...GOOD, script: "no" }),
      `${answer.slice(0, -1)},}`,
      answer.slice(0, -20),
      answer.replaceAll('"', "'"),
      answer.replace('"question"', "question"),
      answer.replace("{", "{ // It stays.\n"),
    ]) {
      expect(readReply(`${draft}\nNo, wait.\n${wrong}`)).toHaveProperty(
        "problem"
      );
    }
    expect(readReply(thought)).toMatchObject({
      problem: expect.stringContaining("no JSON object"),
    });
  });
});

describe("runAgent", () => {
  it("says what a failing agent said, and that a missing one cannot be started", async () => {
    const failing =
      'console.error("An old module."); console.log("Log in first."); process.exit(3);';
    const run = { prompt: "", folder: root };
    await expect(
      runAgent({
        ...run,
        agent: {
          name: "one",
          command: process.execPath,
          args: ["-e", failing],
        },
      })
    ).rejects.toThrow("one failed. An old module.\nLog in first.");
    await expect(
      runAgent({
        ...run,
        agent: {
          name: "one",
          command: process.execPath,
          args: ["-e", "process.exit(3)"],
        },
      })
    ).rejects.toThrow("one failed. It ended with code 3 and said nothing.");
    // What it was asked is no reason, however long that was.
    const echo =
      'let read = ""; process.stdin.on("data", (text) => { read += text; }).on("end", () => { process.stderr.write("user " + read + " Log in first."); process.exitCode = 1; })';
    await expect(
      runAgent({
        agent: { name: "one", command: process.execPath, args: ["-e", echo] },
        prompt: "Why is that so? ".repeat(500),
        folder: process.cwd(),
      })
    ).rejects.toThrow(/^one failed\. user\s+Log in first\.$/);
    await expect(
      runAgent({ ...run, agent: { name: "one", command: "no-such", args: [] } })
    ).rejects.toThrow("cannot be started");
  });

  it("stops an agent that writes without end", async () => {
    const script =
      'const page = "a".repeat(1_000_000); (function go() { process.stdout.write(page, go); })();';
    await expect(
      runAgent({
        agent: { name: "one", command: process.execPath, args: ["-e", script] },
        prompt: "",
        folder: root,
      })
    ).rejects.toThrow("one wrote far more than an answer has");
  });

  it("starts it as if no agent had started yagram", async () => {
    vi.stubEnv("CLAUDECODE", "1");
    const script = "console.log(process.env.CLAUDECODE ?? 'unset')";
    await expect(
      runAgent({
        agent: { name: "one", command: process.execPath, args: ["-e", script] },
        prompt: "",
        folder: root,
      })
    ).resolves.toBe("unset\n");
    vi.unstubAllEnvs();
  });

  it("ends the agent, and what it started, when the question is withdrawn", async () => {
    const stop = new AbortController();
    const pidFile = join(root, "pid");
    const script = `const { spawn } = require("node:child_process");
const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"]);
require("node:fs").writeFileSync(${JSON.stringify(pidFile)}, String(child.pid));
setInterval(() => {}, 1000);`;
    const running = runAgent({
      agent: { name: "slow", command: process.execPath, args: ["-e", script] },
      prompt: "",
      folder: root,
      signal: stop.signal,
    });
    const refused = expect(running).rejects.toThrow("withdrawn");
    await expect.poll(() => existsSync(pidFile)).toBe(true);
    const pid = Number(readFileSync(pidFile, "utf8"));
    stop.abort();
    await refused;
    await expect
      .poll(() => {
        try {
          return process.kill(pid, 0);
        } catch {
          return false;
        }
      })
      .toBe(false);
  });
});

describe("an agent and the command that started it", () => {
  function isAlive(pid: number): boolean {
    try {
      return process.kill(pid, 0);
    } catch {
      return false;
    }
  }

  it("does not wait for what the agent left behind, and ends it", async () => {
    const pidFile = join(root, "pid");
    const script = `const child = require("node:child_process").spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "inherit" });
require("node:fs").writeFileSync(${JSON.stringify(pidFile)}, String(child.pid));
console.log("done"); child.unref(); process.exit(0);`;
    const agent = {
      name: "one",
      command: process.execPath,
      args: ["-e", script],
    };
    await expect(runAgent({ agent, prompt: "", folder: root })).resolves.toBe(
      "done\n"
    );
    const pid = Number(readFileSync(pidFile, "utf8"));
    await expect.poll(() => isAlive(pid)).toBe(false);
  });

  it("ends together with it", async () => {
    const pidFile = join(root, "pid");
    const agentScript = `require("node:fs").writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); setInterval(() => {}, 1000);`;
    const command = `import { runAgent } from ${JSON.stringify(join(import.meta.dirname, "agent.ts"))};
await runAgent({ agent: { name: "one", command: process.execPath, args: ["-e", ${JSON.stringify(agentScript)}] }, prompt: "", folder: ${JSON.stringify(root)} });`;
    const parent = spawn(process.execPath, [
      "--input-type=module",
      "-e",
      command,
    ]);
    await expect
      .poll(() => existsSync(pidFile) && readFileSync(pidFile, "utf8"), {
        timeout: 5000,
      })
      .toMatch(/^\d+$/);
    const pid = Number(readFileSync(pidFile, "utf8"));
    parent.kill("SIGINT");
    await expect.poll(() => isAlive(pid)).toBe(false);
    await expect.poll(() => parent.signalCode).toBe("SIGINT");
  });
});

describe("the events of a known agent", () => {
  function runWith({
    lines,
    code = 0,
    onActivity,
  }: {
    lines: unknown[];
    code?: number;
    onActivity?: (text: string) => void;
  }) {
    const text = lines
      .map((line) => (typeof line === "string" ? line : JSON.stringify(line)))
      .join("\n");
    const script = `process.stdout.write(${JSON.stringify(text)}); process.exitCode = ${code};`;
    return runAgent({
      agent: {
        name: "claude",
        command: process.execPath,
        args: ["-e", script],
        events: "claude",
      },
      prompt: "",
      folder: root,
      onActivity,
    });
  }

  it("tells what it does, and takes its last words for the reply", async () => {
    const onActivity = vi.fn();
    const reply = await runWith({
      lines: [
        { type: "system", subtype: "init" },
        {
          type: "assistant",
          message: {
            content: [
              { type: "text", text: "I will look." },
              {
                type: "tool_use",
                name: "Read",
                input: { file_path: join(root, "src/a.ts") },
              },
            ],
          },
        },
        {
          type: "assistant",
          message: {
            content: [
              { type: "tool_use", name: "Grep", input: { pattern: "a\nb" } },
            ],
          },
        },
        { type: "result", is_error: false, result: "The reply" },
      ],
      onActivity,
    });
    expect(reply).toBe("The reply");
    expect(onActivity.mock.calls).toEqual([
      ["reading src/a.ts"],
      ["looking for the text a b"],
    ]);
  });

  it("takes plain words from one that prints no events after all", async () => {
    await expect(runWith({ lines: ["The reply", '{ "a": 1 }'] })).resolves.toBe(
      'The reply\n{ "a": 1 }\n'
    );
  });

  it("says why it failed in its own words, whatever it ended with", async () => {
    const lines = [{ type: "result", is_error: true, result: "Log in first" }];
    for (const code of [0, 1]) {
      await expect(runWith({ lines, code })).rejects.toThrow("Log in first");
    }
  });

  it("reads on after an event as long as a picture", async () => {
    const script = `const line = (value) => process.stdout.write(JSON.stringify(value) + "\\n");
      line({ type: "user", message: "a".repeat(8_000_000) });
      line({ type: "result", result: "The reply" });`;
    const agent: Agent = {
      name: "claude",
      command: process.execPath,
      args: ["-e", script],
      events: "claude",
    };
    await expect(runAgent({ agent, prompt: "", folder: root })).resolves.toBe(
      "The reply"
    );
  });

  it("reads those of Codex", () => {
    const read = (value: unknown) =>
      readEvent({
        kind: "codex",
        line: JSON.stringify(value),
        folder: root,
      });
    expect(
      read({
        type: "item.started",
        item: {
          type: "command_execution",
          command: "/bin/bash -lc 'cat a.ts'",
        },
      })
    ).toEqual({ activity: "running cat a.ts" });
    expect(
      read({
        type: "item.completed",
        item: { type: "agent_message", text: "The reply" },
      })
    ).toEqual({ reply: "The reply" });
    expect(
      read({ type: "turn.failed", error: { message: "No room left" } })
    ).toEqual({ failure: "No room left" });
  });
});

describe("findAgent", () => {
  it("takes a known name for its read-only command, and anything else as a command", () => {
    // All of it: `--tools` is what the agent has, and the last two take the tools of other servers.
    expect(findAgent("claude")?.args).toEqual([
      "--print",
      ...["--tools", "Read,Grep,Glob"],
      ...["--allowedTools", "Read,Grep,Glob"],
      "--strict-mcp-config",
      ...["--disallowedTools", "mcp__*"],
      "--no-session-persistence",
      ...["--output-format", "stream-json", "--verbose"],
    ]);
    // Whoever wants another form of output gets that one, and no events.
    const plain = findAgent("claude --output-format text");
    expect(plain?.args.slice(-3)).toEqual([
      "--no-session-persistence",
      ...["--output-format", "text"],
    ]);
    expect(plain?.events).toBeUndefined();
    expect(findAgent("/opt/my-agent --quiet")).toEqual({
      name: "my-agent",
      command: "/opt/my-agent",
      args: ["--quiet"],
    });
    // It runs at the repository's root, wherever yagram was started.
    expect(findAgent("./my-agent")?.command).toBe(resolve("my-agent"));
    // A script that something else runs is found from there too.
    expect(findAgent("node ./package.json --as text")?.args).toEqual([
      resolve("package.json"),
      "--as",
      "text",
    ]);
  });

  it("keeps a known agent to reading when it is named by path or with options", () => {
    expect(findAgent("/opt/claude --model opus --print")).toMatchObject({
      name: "claude",
      command: "/opt/claude",
      args: expect.arrayContaining(["Read,Grep,Glob", "--model", "opus"]),
    });
    // Its options that take a list add up, so other tools stand in place of ours.
    const allowed = ["--allowedTools", "Read,Grep,Glob"];
    for (const other of [["--tools", "Read"], ["--tools=Read"]]) {
      expect(findAgent(`claude ${other.join(" ")}`)?.args).toEqual([
        "--print",
        ...allowed,
        "--strict-mcp-config",
        ...["--disallowedTools", "mcp__*"],
        "--no-session-persistence",
        ...["--output-format", "stream-json", "--verbose"],
        ...other,
      ]);
    }
    vi.stubEnv("YAGRAM_AGENT", "my-agent --quiet");
    expect(findAgent()).toEqual({
      name: "my-agent",
      command: "my-agent",
      args: ["--quiet"],
    });
    vi.unstubAllEnvs();
    const only = ["--sandbox", "read-only", "--ignore-rules"];
    const reading = [...only, "--ephemeral"];
    expect(findAgent('"/a folder/codex" exec --model x -')).toEqual({
      name: "codex",
      command: "/a folder/codex",
      args: ["exec", ...reading, "--json", "--model", "x", "-"],
      events: "codex",
    });
    // Codex refuses an option that is given twice.
    expect(findAgent("codex --ignore-rules --ephemeral")?.args).toEqual([
      ...["exec", "--sandbox", "read-only", "--json"],
      ...["--ignore-rules", "--ephemeral", "-"],
    ]);
    expect(
      findAgent('codex -p "a b" -c x="y z" --sandbox workspace-write')?.args
    ).toEqual([
      "exec",
      "--ephemeral",
      "--json",
      "-p",
      "a b",
      "-c",
      "x=y z",
      "--sandbox",
      "workspace-write",
      "-",
    ]);
    // Only an option about the sandbox stands in its place.
    expect(findAgent("codex --dangerously-bypass-hook-trust")?.args).toEqual([
      "exec",
      ...reading,
      "--json",
      "--dangerously-bypass-hook-trust",
      "-",
    ]);
    expect(
      findAgent("codex --dangerously-bypass-approvals-and-sandbox")?.args
    ).toEqual([
      ...["exec", "--ephemeral", "--json"],
      ...["--dangerously-bypass-approvals-and-sandbox", "-"],
    ]);
  });
});
