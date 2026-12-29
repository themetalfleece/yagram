/** Finds and runs whatever answers questions: a command that reads a prompt and prints a reply. */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { basename, delimiter, join, resolve } from "node:path";

/** A command and its arguments. It gets the prompt on its standard input. */
export type Agent = { name: string; command: string; args: string[] };

const IS_WINDOWS = process.platform === "win32";

/** Codex runs a command that its reader once allowed for good outside any sandbox, unless it leaves that out. */
const ONLY_READS = ["--sandbox", "read-only", "--ignore-rules"];
/** Without it Codex would keep each question among its own sessions. */
const KEEPS_NOTHING = "--ephemeral";

/** The agents that are found by themselves. Each may read the repository and change nothing. */
const KNOWN_AGENTS: Agent[] = [
  {
    name: "claude",
    command: "claude",
    args: [
      "--print",
      "--tools",
      "Read,Grep,Glob",
      "--allowedTools",
      "Read,Grep,Glob",
      // Both: a server of its own is loaded even so, and `--tools` leaves the tools of servers alone.
      "--strict-mcp-config",
      "--disallowedTools",
      "mcp__*",
      "--no-session-persistence",
    ],
  },
  {
    name: "codex",
    command: "codex",
    args: ["exec", ...ONLY_READS, KEEPS_NOTHING, "-"],
  },
];

/** The longest a reply can be. Past it an agent is not answering any more. */
const MOST_LETTERS = 5_000_000;
/** What an agent may take for one reply. */
const TIMEOUT_MILLISECONDS = 15 * 60_000;

function isInstalled(command: string): boolean {
  const names = IS_WINDOWS ? [`${command}.cmd`, `${command}.exe`] : [command];
  return (process.env.PATH ?? "")
    .split(delimiter)
    .some((folder) => names.some((name) => existsSync(join(folder, name))));
}

/** What the commands above say already, for a reader who names it again. */
const SAID_ANYWAY = new Map([
  ["claude", ["--print", "-p"]],
  ["codex", ["exec", "-"]],
]);
/** Codex takes its sandbox once, so one the reader names stands in place of ours. */
const SANDBOX =
  /^(?:--sandbox(?:=.*)?|-s.*|--full-auto|--yolo|--dangerously-bypass-approvals-and-sandbox)$/;

/** The words of a command. One with spaces in it stands in quotes, as after `--option=`. */
function wordsOf(command: string): string[] {
  return (command.match(/(?:"[^"]*"|'[^']*'|[^\s"'])+/g) ?? []).map((word) =>
    word.replace(/"([^"]*)"|'([^']*)'/g, "$1$2")
  );
}

/** A word of a command, where one that is a file from where the reader stands holds from anywhere. */
function fromAnywhere(word: string): string {
  const isFile = statSync(word, { throwIfNoEntry: false })?.isFile() === true;
  return isFile ? resolve(word) : word;
}

/**
 * The agent to ask: the command that is named, by the option or by `YAGRAM_AGENT`, or the first
 * known one that is installed. A known one keeps to reading, unless the options it is given say otherwise.
 */
export function findAgent(
  named: string | undefined = process.env.YAGRAM_AGENT
): Agent | undefined {
  if (named === undefined || named.trim() === "") {
    return KNOWN_AGENTS.find(({ command }) => isInstalled(command));
  }
  const [first = "", ...args] = wordsOf(named);
  // It runs at the repository's root, and a path is from where the reader stands.
  const command = /[\\/]/.test(first) ? resolve(first) : first;
  const name = basename(command).replace(/\.(?:cmd|exe)$/, "");
  const known = KNOWN_AGENTS.find((agent) => agent.name === name);
  if (known === undefined) {
    return { name, command, args: args.map(fromAnywhere) };
  }
  const said = SAID_ANYWAY.get(name) ?? [];
  const own = args.filter((word) => !said.includes(word));
  if (name === "claude") {
    const hasTools = own.some((word) => /^--tools(?:=|$)/.test(word));
    const tools = known.args.indexOf("--tools");
    const kept = known.args.filter(
      (_, index) => !hasTools || index < tools || index > tools + 1
    );
    return { name, command, args: [...kept, ...own] };
  }
  const sandbox = own.some((word) => SANDBOX.test(word))
    ? []
    : ONLY_READS.filter((word) => !own.includes(word));
  // It refuses an option that is given twice.
  const session = own.includes(KEEPS_NOTHING) ? [] : [KEEPS_NOTHING];
  // Codex reads its prompt where the `-` is, which ends its arguments.
  return { name, command, args: ["exec", ...sandbox, ...session, ...own, "-"] };
}

/** What an agent that is told to end gets before it is made to. */
const GRACE_MILLISECONDS = 2000;
/** What an agent's own children may still print once it ended. */
const LAST_WORDS_MILLISECONDS = 1000;

const SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const;

/** Ends each agent that runs, at once. */
const running = new Set<() => void>();

function endAll() {
  for (const end of running) {
    end();
  }
}

/** Ends the agents with this process, which they are in no group with, then lets it end as told. */
function handleSignal(signal: NodeJS.Signals) {
  endAll();
  stopWatching();
  process.kill(process.pid, signal);
}

function startWatching() {
  process.on("exit", endAll);
  for (const signal of SIGNALS) {
    process.on(signal, handleSignal);
  }
}

function stopWatching() {
  process.off("exit", endAll);
  for (const signal of SIGNALS) {
    process.off(signal, handleSignal);
  }
}

/** One word as it is started. The shell of Windows would split one with a space in it. */
function asWord(word: string): string {
  return IS_WINDOWS && /\s/.test(word) ? `"${word}"` : word;
}

/** Gives an agent a prompt in a folder, and returns what it prints. */
export function runAgent({
  agent: { name, command, args },
  prompt,
  folder,
  signal,
}: {
  agent: Agent;
  prompt: string;
  folder: string;
  signal?: AbortSignal | undefined;
}): Promise<string> {
  const timeout = AbortSignal.timeout(TIMEOUT_MILLISECONDS);
  const stop =
    signal === undefined ? timeout : AbortSignal.any([signal, timeout]);

  return new Promise((resolve, reject) => {
    if (stop.aborted) {
      reject(new Error("The question was withdrawn."));
      return;
    }
    // In a group of its own, so what the agent started ends with it.
    const [program = command, ...words] = [command, ...args].map(asWord);
    const child = spawn(program, words, {
      cwd: folder,
      detached: !IS_WINDOWS,
      // Set where an agent started yagram. Claude Code takes it for a session inside its own, and
      // may refuse to start.
      env: { ...process.env, CLAUDECODE: undefined },
      // Windows starts a `.cmd` only through a shell. The prompt is not among the arguments.
      shell: IS_WINDOWS,
    });
    let printed = "";
    let complaint = "";
    let isSettled = false;

    /** Also when the agent itself has ended, since what it started may not have. */
    function send(kind: "SIGTERM" | "SIGKILL") {
      if (child.pid === undefined) {
        return;
      }
      try {
        if (IS_WINDOWS) {
          // The child is the shell, and ending that alone would leave the agent.
          spawnSync("taskkill", ["/pid", `${child.pid}`, "/T", "/F"]);
        } else {
          process.kill(-child.pid, kind);
        }
      } catch {
        // Nothing of it runs any more.
      }
    }

    function kill() {
      send("SIGKILL");
    }

    function forget() {
      running.delete(kill);
      if (running.size === 0) {
        stopWatching();
      }
    }

    function handleStop() {
      send("SIGTERM");
      setTimeout(() => {
        kill();
        forget();
      }, GRACE_MILLISECONDS).unref();
      reject(
        new Error(
          timeout.aborted
            ? `${name} took more than 15 minutes, and was stopped.`
            : "The question was withdrawn."
        )
      );
    }

    function settle(code: number | null) {
      if (isSettled || stop.aborted) {
        return;
      }
      isSettled = true;
      stop.removeEventListener("abort", handleStop);
      kill();
      forget();
      if (code === 0) {
        resolve(printed);
      } else {
        // Either can hold the reason, such as a login that is needed, and the other only a warning.
        const said =
          [complaint, printed]
            // Codex prints what it was asked, too.
            .map((text) => text.replaceAll(prompt.trim(), "").trim())
            .map((text) => text.slice(-1000))
            .filter((text) => text !== "")
            .join("\n") ||
          `It ended with ${code === null ? "a signal" : `code ${code}`} and said nothing.`;
        reject(new Error(`${name} failed. ${said}`));
      }
    }

    if (running.size === 0) {
      startWatching();
    }
    running.add(kill);
    stop.addEventListener("abort", handleStop, { once: true });
    child.stdout.setEncoding("utf8").on("data", (text: string) => {
      printed += text;
      if (printed.length > MOST_LETTERS && !isSettled && !stop.aborted) {
        isSettled = true;
        stop.removeEventListener("abort", handleStop);
        kill();
        forget();
        reject(
          new Error(
            `${name} wrote far more than an answer has, and was stopped.`
          )
        );
      }
    });
    child.stderr.setEncoding("utf8").on("data", (text: string) => {
      complaint = (complaint + text).slice(-2000 - prompt.length);
    });
    // An agent that ends before it read everything closes this first.
    child.stdin.on("error", () => undefined);
    child.on("error", (error) => {
      stop.removeEventListener("abort", handleStop);
      forget();
      reject(new Error(`${name} cannot be started. ${error.message}`));
    });
    child.on("close", settle);
    child.on("exit", (code) => {
      setTimeout(settle, LAST_WORDS_MILLISECONDS, code).unref();
    });
    child.stdin.end(prompt);
  });
}
