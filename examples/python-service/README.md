# A Python service

The map reads any language. [`python-tasks.ts`](docs/system-map/python-tasks.ts) is a source of its own: it finds the functions under `@task` and describes each with its docstring, so the Python code holds nothing written for the map. This map has no codebase view and keeps the package's look.

```bash
pnpm install && pnpm build   # once, at the repository's root
cd examples/python-service
pnpm map:dev
```
