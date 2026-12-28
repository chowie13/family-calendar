# Family Calendar

A family wall calendar: a Lenovo tablet on the wall plus phones, all kept in sync. See `CLAUDE.md` for the plan and the rules the code follows.

## Status

Test build 4: first setup of the real family, people, and the calendar with appointments, tasks and repeats. Each device keeps its own data; syncing between devices isn't built yet.

The calendar screen:

- **Week view:** seven day columns by the hour. Items are as tall as they are long; ones at the same time are indented.
- **Month view:** each day's items as bars; one lasting several days is a single bar.
- **Day view:** by the hour, with a column per family member plus Family on the tablet, and one column on phones.
- **All view:** overdue tasks, then everything from today on.
- **Adding and opening:** press a date or an empty time to add; press an item for its details, then Edit.
- **Header:** a live clock, Day/Week/Month/All, previous/next and Today, and member chips that filter the calendar.
- **Tablet screen:** stays on while the app is open.

- **Sync foundation** (`src/core/`, no screens yet): the local database, the family/people/devices data, the syncing rules, history, joining and encryption. See `src/core/README.md`.

Not built yet: syncing over the home Wi-Fi from phones (needs a native module), the joining and History screens, Google/iCloud, chores, recipes, grocery lists, gift lists, goals, showing notifications, kiosk mode. The plan for each area is in `docs/`.

## Run it

You need Node.js (v22 or newer).

```bash
npm install
npm run web          # opens it in your browser
npm start            # then scan the QR code with the Expo Go app on an Android device
```

The Windows app is in `desktop/` (see `desktop/README.md`). The Android APK is built with `npx expo prebuild --platform android` and `./gradlew assembleRelease` in `android/`.

Other commands:

```bash
npm test             # date logic and sync core tests
npm run typecheck    # TypeScript check
npm run export:web   # builds a browser preview into dist/ (for development only)
```

## Layout

```
App.tsx                 entry: providers, keep-screen-on, picks the data store
src/screens/            CalendarScreen, EventDetails, EventEditor, setup, people, settings
src/components/         Header, WeekView, MonthView, DayView, AllView, TimeGrid (the hours), ItemBar
src/data/               the CalendarStore interface, the local store, sample data, React hooks
src/core/               the sync core: plain TypeScript, no React Native (reused by the Windows program)
src/platform/           expo/ (phones, tablet) and node/ (Windows program, tests) parts of the core
src/lib/                date and event helpers (no React, unit-tested)
desktop/                the Windows app (Electron around the web build); see desktop/README.md
tests/                  Node test runner tests
```
