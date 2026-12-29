#!/usr/bin/env node
// Apart from what it starts, so an install made before the build still links the command.
const OLDEST_NODE = 24;

if (Number.parseInt(process.versions.node, 10) < OLDEST_NODE) {
  process.stderr.write(
    `yagram needs Node ${OLDEST_NODE} or newer, and this is ${process.versions.node}.\n`
  );
  process.exitCode = 1;
} else {
  await import("../dist/cli/cli.js");
}
