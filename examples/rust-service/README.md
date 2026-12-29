# A Rust service

The server of a library's lending desk: a Cargo workspace with an Axum router. Its Rust files hold nothing for the map, and only as much code as the map needs, so they don't compile.

- `docs/system-map/sources.ts` finds the addresses, with one short source of its own. The crates come from `yagram/sources/cargo`.
- `docs/system-map/descriptions/routes.ts` says what each address is for. Add a `.route(...)` to `main.rs`, and the check asks for its description and its flow.

```bash
pnpm install && pnpm build   # once, at the repository's root
cd examples/rust-service
pnpm map:dev
```

`pnpm map:check` compares the map with the code. In a repository of your own, `package.json` can live in `docs/system-map`, out of Cargo's way.
