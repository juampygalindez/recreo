# Recreo: web app and native app
Objective: turn the prototype into a real product: web app, native app, and a sync server.
Branch: `feat/product-apps` (local). Delivery: ask-on-risk. Tests: `pnpm test` (Vitest).

## Specs
- S1. "Construye esto en la version app nativa y en la version web." Both apps cover what the prototype does: schools map and classroom drawn as in S6, attendance, marks, courses/schools/students management, list loading, calendar with reminders, reports, first run from empty.
- S2. "Hazlo de la mejor forma posible para el escalado". Assumption: per-teacher accounts, offline first, sync through a stateless API over Postgres; every query is scoped to one account and served by an index.
- S3. "con la mejor performance". Assumption: a touch redraws only the person it changed, and typing a mark re-renders one cell.
- S4. "Se profesional". Tests on the domain, the sync engine and the API; real sign-in; no simulated features presented as real.
- S5. From the prototype sessions: fewest taps; Spanish (Argentina) copy; looks are random by id, never inferred from the name; green meadow, sun and soft horizon.
- S6. "Le saquemos el 3D, que sean svg hermosos estilo revista argentina de historietas". No 3D left in either app. Same drawings on both, original characters. Accessible names and gestures do not change.

## Architecture
- `packages/core`: domain, store, sync engine, queries, commands, demo data. No DOM, no React.
- `packages/drawings`: comic-style schools, classrooms and people as plain SVG paths, and where each one goes. No DOM, no React.
- `apps/server`: Hono + Postgres. Auth (better-auth) and one sync endpoint.
- `apps/web`: React + Vite. `apps/mobile`: Expo / React Native.
- Every entity is a row `{c, id, d, at}`. Last write wins per row, so two devices editing different marks never collide. Rows are the unit of storage, undo and sync.

## Tasks
- [x] T1 core package (S1, S2, S4), inline. bab2531, courses without commas in a248c12
- [x] T2 server and sync (S2, S4), inline, high risk item 2 (auth). 0bd0b0e, limits in 5d7475e
- [x] T3 world package, inline. 0582125. Replaced by T7
- [x] T4 web app (S1, S3, S5), inline. 674956c
- [x] T5 native app (S1, S3, S5), inline. a248c12, release build in 5d7475e. Android only: iOS cannot be built on Windows
- [x] T6 performance measurements and end-to-end check (S2, S3), inline. Independent verifier on accounts and data isolation: one blocker, fixed in 4350e22
- [x] T7 comic drawings instead of 3D, on both apps (S6), inline. The commit that adds this line

## Log
- L1 (2026-12-26) User: "Construye esto en la version app nativa y en la version web. Hazlo de la mejor forma posible para el escalado y con la mejor performance. Se profesional"
- L2 (2026-12-26) User: "para probar en la app antiva utiliza mi celular, intalala mediante metro". Installed on a Xiaomi 2412DPC0AG, Android 17.
- L3 (2026-12-26) User: "sino mueve el proyecto a C;/projects/". Not needed: the long paths came from the ninja in CMake 3.22; 3.31 builds. See `apps/mobile/scripts/android.mjs`.
- L4 (2026-12-26) React 19.3.0 across the repository because Expo 58 pins it.
- L5 (2026-12-26) Android destroys the 3D surface of a covered screen, so `Stage.tsx` builds the world again each time a surface arrives.
- L6 (2026-12-26) Release only: the optimizer removed the classes that expo-gl's C++ looks up by name. Kept with a rule in `app.config.ts`. Always try the release build on a phone.
- L7 (2026-12-26) Checks. `pnpm test` 51/51, `pnpm e2e` 6/6, typecheck clean, production bundle starts and answers. On the phone: first day, list by hand, demo, marks, documents (PDF and Excel opened and read), account, sync both ways, change made without a server kept through a force stop and uploaded later.
- L8 (2026-12-26) Measured on that phone, release build, 120 Hz: first frame 400 to 427 ms cold; scrolling with the 3D on screen 0.25% late frames (p95 13 ms); entering a classroom 5.8% (p99 21 ms); 15 marks in a row 0.31%. APK 33 MB (arm64), memory 271 MB. Sync load test on a desktop: 615 syncs/s, poll p95 101 ms, push p95 251 ms.
- L9 (2026-12-26) Not checked: iOS, notices arriving on the phone, picking an Excel file on the phone, reading a photo (no key), real mail, the container image (Docker was off), screen readers.
- L10 (2026-12-26) Verifier: with an expired session, someone else signing in on the same device could mix two accounts. Every sync request now names its account and the server answers 409 when it is not the signed-in one.
- L11 (2026-12-26) User: "Le saquemos el 3D, que sean svg hermosos estilo revista argentina de historietas". L5, L6 and the 3D figures in L8 no longer apply.
- L12 (2026-12-26) Checks. `pnpm test` 54/54, `pnpm e2e` 8/8, typecheck clean. On the phone, release build, 120 Hz: first frame 408 to 449 ms cold, scrolling the schools 0.07% late frames, memory 262 MB, APK 30.5 MB (arm64). Attendance and a reminder with its date saved.
- L13 (2026-12-26) Found on the phone: choosing a date closed the app. The Material calendar needs a Material theme for the whole app, so the system's own calendar and clock are used. On a phone in dark mode their numbers could not be read: the whole app now has a light theme (`app.config.ts`).
- L14 (2026-12-26) Not checked: the list in L9 still stands.
- L15 (2026-12-26) User: "por ahora olvidate de la version web, nos enfoquemos en la version mobile pero sabiendo que a futuro vamos con la version web". Until then, new work goes to `apps/mobile`. Domain, sync and drawings stay in `packages/` so the web app can catch up; `apps/web` stays in the repository and in typecheck.
- L16 (2026-12-27) User, after trying the first run on the phone: "1. Estaria bueno la posibilidad de definir si doy una materia o varias [...] 2. [...] deberia poner la palabra año [...] 3. En el modal de Cargar lista no diferencia la division del curso [...] 4. El modal no se distingue de la pantalla principal 5. Ocurrio un bug al cargar estudiantes del curso 1A, estos mismos se cargaron en el curso del 1B 6. No permite elegir mas de un horario para el dia de la semana [...] 7. Una buena opcion es cargar los horarios por modulos, no por inicio y fin."
- L17 (2026-12-27) 3 and 5 had one cause: "1A: Matemática" was read as course "1°" with subject "A: Matemática", so both divisions were the same course and shared its students. Courses are still stored as "1° A" and shown as "1° año A" (`groupName`). A slot is still stored as start and end; the module length belongs to the school and is optional, 40 minutes by default.
- L18 (2026-12-27) Known gap: the web form edits slots by day and must follow before the web app is used again.
- L19 (2026-12-27) User: "no probes en el emulador, proba en mi celular que ya esta conectado". Checked there, release build: one subject, courses with a colon, lists kept apart, two classes on a Monday, module length from 40 to 45, dimmed sheets. `pnpm test` 58/58, typecheck clean. Not checked: `pnpm e2e` (web).
- L20 (2026-12-27) User, asked whether to separate attendance by class: "Sí, separala". Rolls and attendance carry an optional `turn`, the place of the class in its day; the first one goes without it, so rows saved before stay valid. Absences are still counted in days, and the topic is still one per day. Checked on the phone with the demo. `pnpm test` 61/61, typecheck clean.
