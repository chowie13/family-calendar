# Family Calendar

A family wall calendar: a Lenovo tablet on the wall plus phones, all kept in sync. See `CLAUDE.md` for the plan and the rules the code follows.

## Status

The calendar screen is built, running on **sample data**:

- **Week view:** seven day columns on the tablet, a scrolling list of days on phones.
- **Month view:** event titles in each day on the tablet, colored dots on phones. Tap a day to open it.
- **Day view:** a column per family member, plus a Family column, on the tablet. One list on phones.
- **Header:** a live clock, Day/Week/Month, previous/next and Today, and member chips that filter the calendar.
- **Tablet screen:** stays on while the app is open.

Not built yet: saving and sync, Google/iCloud, adding events, chores, recipes, grocery lists, gift lists, goals, notifications, kiosk mode. The plan for each area is in `docs/`.

## Run it

You need Node.js (v22 or newer).

```bash
npm install
npm run web          # opens it in your browser
npm start            # then scan the QR code with the Expo Go app on an Android device
```

Other commands:

```bash
npm test             # date logic tests
npm run typecheck    # TypeScript check
npm run export:web   # builds a browser preview into dist/ (for development only)
```

## Layout

```
App.tsx                 entry: providers, keep-screen-on, picks the data store
src/screens/            CalendarScreen (view switching, date navigation, filters)
src/components/         Header, WeekView, MonthView, DayView, EventCard
src/data/               the CalendarStore interface, sample data, React hooks
src/lib/                date and event helpers (no React, unit-tested)
tests/                  Node test runner tests
```
