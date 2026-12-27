# Recreo

A smart panel for secondary-school teachers in Argentina: class topics, marks, tests, assignments, reminders and reports for all their schools, with the fewest taps or by voice. Attendance is optional in each course. A web app and a native phone app share one account and keep working without internet.

| Folder | What it is |
| --- | --- |
| `packages/core` | Domain, on-device store, undo and the sync engine. No DOM, no React |
| `packages/drawings` | The illustrated schools, classrooms and people, as plain SVG paths |
| `apps/web` | React and Vite. Installable, works offline |
| `apps/mobile` | Expo and React Native. SQLite on the phone, native notices |
| `apps/server` | Hono and Postgres. Accounts and one sync endpoint |
| `prototype` | The first static prototype |

## Run it

Needs Node 22 and pnpm 11. Development needs a local Postgres installation; `pnpm db` makes a separate one in `.data/`, on port 5439.

```sh
pnpm install
pnpm db            # pnpm db stop to turn it off
pnpm dev:server    # http://localhost:8787, prints the mails it would send
pnpm dev:web       # http://localhost:5173
```

### On an Android phone

Needs Android Studio (SDK and, on Windows, CMake 3.31 or newer) and a phone with USB debugging. Xiaomi phones also need "Install via USB".

```sh
cd apps/mobile
node scripts/android.mjs debug <serial from "adb devices">
adb reverse tcp:8787 tcp:8787
pnpm start
```

`node scripts/android.mjs release <serial>` makes the fast version, which needs neither Metro nor the computer. Set `EXPO_PUBLIC_API_URL` to your server first; without it the app works only on that phone. For a server on `http://localhost`, also set `RECREO_LOCAL=1`. Release builds are signed with the debug key until you add your own: the Play Store needs that.

### Voice

The microphone uses the phone's own speech recognizer through `expo-speech-recognition`, so what is said may go through that recognizer's service (Google's on most phones). The app keeps only the text the teacher saves. After changing `app.config.ts`, run `npx expo prebuild --clean -p android` before building.

## Check it

```sh
pnpm typecheck
pnpm test          # domain, sync, on-device storage and the API against a real Postgres
pnpm e2e           # the built web app in Chrome, with the server and database running
node --import tsx scripts/load-sync.mjs   # load on the sync endpoint
```

## Put it on the internet

`docker build -t recreo .` makes one image with the API and the web app. It needs the variables in [.env.example](.env.example), an https address and a Postgres database; it creates its tables on start. The server keeps no state, so several copies can run behind a balancer. Multiply `PG_POOL` by the copies when you size the database.

## How the data moves

Every school, course, student and mark is a row `{c, id, d, at}`. The device writes it locally first and uploads it when it can; the newest write of each row wins, so two devices marking different students never collide. The server gives each change a growing number per account and a device asks only for what came after its last one. Details in [odd/tasks/product-apps.md](odd/tasks/product-apps.md).
