# A web shop

A monorepo with a Next.js site, a worker and two packages. Its map shows:

- **descriptions in files**, one for [each kind of thing](docs/system-map/descriptions) in the map;
- **every kind of section**: workspaces the package arranges by itself, tables of jobs and addresses, limits and places;
- **flows held to the specs**: remove a `tells` in [`flows.ts`](docs/system-map/flows.ts), or add a fifth behaviour to [`orders.md`](docs/specs/orders.md), and the check fails;
- **diagrams**, in [`diagrams.ts`](docs/system-map/diagrams.ts): add a state to [`status.ts`](packages/orders/src/status.ts) and the check fails until it is drawn;
- **a look of its own**, through [`theme.css`](docs/system-map/theme.css) and [`components.tsx`](docs/system-map/components.tsx).

```bash
pnpm install && pnpm build   # once, at the repository's root
cd examples/shop
pnpm map:dev
```
