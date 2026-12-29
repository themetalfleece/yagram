import type { Live } from "#config/page-map.types.ts";

/** Where `vite/live.ts` answers. */
const LIVE_PATH = "/__yagram";

/** Sends the server that serves this page a question. Throws with what it says when it refuses. */
export async function sendQuestion({
  live,
  request,
  signal,
}: {
  live: Live;
  request: Record<string, unknown>;
  signal: AbortSignal;
}): Promise<Response> {
  const response = await fetch(LIVE_PATH, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-yagram-token": live.token,
    },
    body: JSON.stringify(request),
    signal,
  });
  if (!response.ok) {
    throw new Error(await response.text());
  }
  return response;
}

/** The lines of a response, as they arrive. */
export async function* linesOf(response: Response): AsyncGenerator<string> {
  if (response.body === null) {
    return;
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let waiting = "";
  for (;;) {
    const { value, done } = await reader.read();
    const lines = (waiting + (value ?? "")).split("\n");
    waiting = done ? "" : (lines.pop() ?? "");
    yield* lines.filter((line) => line !== "");
    if (done) {
      return;
    }
  }
}
