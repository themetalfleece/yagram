import { setTimeout } from "node:timers/promises";
import { createServer } from "vite";
import { expect, it, vi } from "vitest";
import { lookAgain } from "./look-again.ts";

it("stops when Vite restarts, which starts another", async () => {
  const server = await createServer({
    configFile: false,
    logLevel: "silent",
    server: { middlewareMode: true, ws: false },
  });
  const lastReading = vi.fn(() => undefined);
  try {
    lookAgain({
      server,
      lastReading,
      hasMoved: () => false,
      isQuiet: () => true,
      read: () => Promise.reject(new Error("Nothing asks for it.")),
      onRead: vi.fn(),
      lookAfterFailed: () => Promise.resolve(),
    });
    await vi.waitFor(() => expect(lastReading).toHaveBeenCalled(), 5000);
    await server.restart();
    lastReading.mockClear();
    await setTimeout(4000);
    expect(lastReading).not.toHaveBeenCalled();
  } finally {
    await server.close();
  }
}, 15_000);

it("does not rest for long after a single slow look", async () => {
  const server = await createServer({
    configFile: false,
    logLevel: "silent",
    server: { middlewareMode: true, ws: false },
  });
  const lastReading = vi.fn(() => undefined);
  lastReading.mockImplementationOnce(() => {
    const until = performance.now() + 800;
    while (performance.now() < until) {
      // The computer has something else to do.
    }
  });
  try {
    lookAgain({
      server,
      lastReading,
      hasMoved: () => false,
      isQuiet: () => true,
      read: () => Promise.reject(new Error("Nothing asks for it.")),
      onRead: vi.fn(),
      lookAfterFailed: () => Promise.resolve(),
    });
    await vi.waitFor(() => expect(lastReading).toHaveBeenCalledTimes(2), 8000);
  } finally {
    await server.close();
  }
}, 15_000);
