/**
 * What the page can do while `yagram dev` serves it: ask questions. That starts an agent, so it
 * answers this page alone: the request must name this computer as its host, come from it and from
 * the page itself, and carry the token the page was given.
 */
import { randomBytes, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { ViteDevServer } from "vite";
import { z } from "zod";
import type { Agent } from "../ask/agent.ts";
import { draftSchema } from "../ask/answer-schema.ts";
import { ask } from "../ask/ask.ts";

const LIVE_PATH = "/__yagram";

/** More than any question needs, with the answer it is about. */
const MOST_BYTES = 500_000;

/**
 * How often a waiting page hears that its question is still being answered. Firefox closes a
 * connection that is silent for five seconds after any change of the computer's network, such as a
 * container that starts.
 */
const BEAT_MILLISECONDS = 2000;

const requestSchema = z.strictObject({
  question: z
    .string()
    .trim()
    .min(1)
    .max(10_000, "A question can have 10,000 characters at most."),
  /** Where on the map the reader is. */
  at: z.string().startsWith("#").max(500),
  /** The answer they have there. */
  current: draftSchema.optional(),
  /** What was asked before that one, oldest first, where the question follows up on it. */
  thread: z
    .array(z.strictObject({ question: z.string(), conclusion: z.string() }))
    .optional(),
});

type LiveRequest = z.infer<typeof requestSchema>;

export function newToken(): string {
  return randomBytes(24).toString("base64url");
}

function isSame({ first, second }: { first: string; second: string }) {
  const [one, other] = [Buffer.from(first), Buffer.from(second)];
  return one.length === other.length && timingSafeEqual(one, other);
}

/** Whether a request comes from the page this server gave the token to, on this computer. */
export function isFromPage({
  sender = "",
  headers,
  token,
}: {
  /** The address it was sent from. Unlike a header, it cannot be made up. */
  sender: string | undefined;
  headers: IncomingMessage["headers"];
  token: string;
}): boolean {
  const { host = "", origin } = headers;
  const given = headers["x-yagram-token"];
  return (
    /^(?:127\.|::1$|::ffff:127\.)/.test(sender) &&
    /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host) &&
    origin === `http://${host}` &&
    typeof given === "string" &&
    isSame({ first: given, second: token })
  );
}

async function bodyOf(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const bytes = Buffer.from(chunk);
    size += bytes.length;
    if (size > MOST_BYTES) {
      throw new Error(
        "The question is too long, with the answers before it. Close the answer above and ask anew."
      );
    }
    chunks.push(bytes);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function messageOf(error: unknown): string {
  if (error instanceof z.ZodError) {
    return error.issues.map(({ message }) => message).join("\n");
  }
  return error instanceof Error ? error.message : String(error);
}

/** What the plugin asks of the page's requests. */
export type LiveServer = {
  /** Whether the page must stay as it is, since it would lose the question it waits on. */
  holdsPage: () => boolean;
};

/** Adds the page's questions to a server. */
export function serveLive({
  server,
  folder,
  agent,
  compareWith,
  token,
}: {
  server: ViteDevServer;
  /** The map's. */
  folder: string;
  agent: Agent | undefined;
  /** The branch or commit the page shows the changes since. */
  compareWith: string | undefined;
  token: string;
}): LiveServer {
  let isAsking = false;
  /** Whether something changed while the page was held. */
  let isStale = false;

  function holdsPage(): boolean {
    isStale ||= isAsking;
    return isAsking;
  }

  /** Answers with a line of JSON for each thing that happens, since an agent takes minutes. */
  async function handleAsk({
    request,
    response,
    agent,
  }: {
    request: LiveRequest;
    response: ServerResponse;
    agent: Agent;
  }) {
    function say(event: Record<string, unknown>) {
      response.write(`${JSON.stringify(event)}\n`);
    }
    const left = new AbortController();
    response.on("close", () => left.abort());
    response.setHeader("content-type", "application/x-ndjson");
    // An empty line, which the page passes over.
    const beat = setInterval(() => response.write("\n"), BEAT_MILLISECONDS);
    try {
      const answer = await ask({
        ...request,
        folder,
        agent,
        compareWith,
        signal: left.signal,
        onProgress: (text) => say({ progress: text }),
        onActivity: (text) => say({ activity: text }),
      });
      say({ answer, isStale });
    } catch (error) {
      say({ error: messageOf(error), isStale });
    } finally {
      clearInterval(beat);
      if (left.signal.aborted && isStale) {
        // Nobody waits for an answer any more, so the page can show what changed.
        server.ws.send({ type: "full-reload" });
      }
    }
  }

  async function handle({
    request,
    response,
  }: {
    request: IncomingMessage;
    response: ServerResponse;
  }) {
    if (
      request.method !== "POST" ||
      !isFromPage({
        sender: request.socket.remoteAddress,
        headers: request.headers,
        token,
      })
    ) {
      response.statusCode = 403;
      response.end("Only the page itself can ask for this.");
      return;
    }
    try {
      const asked = requestSchema.parse(JSON.parse(await bodyOf(request)));
      if (agent === undefined) {
        throw new Error("There is no agent to ask. Name one with --agent.");
      }
      if (isAsking) {
        throw new Error("Another question is being answered. Wait for it.");
      }
      isAsking = true;
      isStale = false;
      try {
        await handleAsk({ request: asked, response, agent });
      } finally {
        isAsking = false;
      }
      response.end();
    } catch (error) {
      response.statusCode = 400;
      response.end(messageOf(error));
    }
  }

  server.middlewares.use(LIVE_PATH, (request, response) => {
    void handle({ request, response });
  });
  return { holdsPage };
}
