# Recreo: web app and native app
Objective: turn the prototype into a real product: web app, native app, and a sync server.
Branch: `feat/product-apps` (local). Delivery: ask-on-risk. Tests: `pnpm test` (Vitest).

## Specs
- S1. "Construye esto en la version app nativa y en la version web." Both apps cover what the prototype does: schools map and classroom in 3D, attendance, marks, courses/schools/students management, list loading, calendar with reminders, reports, first run from empty.
- S2. "Hazlo de la mejor forma posible para el escalado". Assumption: per-teacher accounts, offline first, sync through a stateless API over Postgres; every query is scoped to one account and served by an index.
- S3. "con la mejor performance". Assumption: 3D is loaded after the page is usable, draws only when something changes, and typing a mark re-renders one cell.
- S4. "Se profesional". Tests on the domain, the sync engine and the API; real sign-in; no simulated features presented as real.
- S5. From the prototype sessions: fewest taps; Spanish (Argentina) copy; looks are random by id, never inferred from the name; green meadow, sun and soft horizon.

## Architecture
- `packages/core`: domain, store, sync engine, queries, commands, demo data. No DOM, no React.
- `packages/world`: Three.js scenes. Receives plain data and a renderer, returns screen anchors for labels.
- `apps/server`: Hono + Postgres. Auth (better-auth) and one sync endpoint.
- `apps/web`: React + Vite. `apps/mobile`: Expo / React Native.
- Every entity is a row `{c, id, d, at}`. Last write wins per row, so two devices editing different marks never collide. Rows are the unit of storage, undo and sync.

## Tasks
- [ ] T1 core package (S1, S2, S4), inline
- [ ] T2 server and sync (S2, S4), inline, high risk item 2 (auth)
- [ ] T3 world package (S1, S3, S5), inline
- [ ] T4 web app (S1, S3, S5), inline
- [ ] T5 native app (S1, S3, S5), inline
- [ ] T6 performance measurements and end-to-end check (S2, S3), inline

## Log
- L1 (2026-12-26) User: "Construye esto en la version app nativa y en la version web. Hazlo de la mejor forma posible para el escalado y con la mejor performance. Se profesional"
