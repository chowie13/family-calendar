# Family Calendar for Windows

The same app as on phones and tablets, in an Electron window. Electron shows the app's Expo web build
(`web/`, built from the main project) through a private `app://` address. The page has no access to
Node.js or the computer's files, except its own SQLite database (`family.db` in the app-data folder,
e.g. `%APPDATA%\Family Calendar`), through `preload.cjs` and Node's built-in SQLite.

## Build

```bash
npm install            # in desktop/
npm run web            # builds the app's screens into desktop/web
npm start              # opens it (on Linux as root, add -- --no-sandbox)
npm run package:win    # makes out/Family Calendar-win32-x64 (zip it to share)
```

`npm run package:win` works from Linux too; no Windows machine is needed to build.

## Testing

- `test/smoke.cjs` opens the app with Playwright, takes screenshots at a wide and a narrow size, and
  reports page errors: `xvfb-run -a node test/smoke.cjs <folder for screenshots>`.
- `test/flow.cjs` checks a shared device: repeats, a child ticking a task without a PIN, and parent PINs.
  Set `FAMILY_CALENDAR_APP` to a packaged app to test that instead of the source.
- `test/persist.cjs` runs first setup as a shared device, adds an event, unlocks with the parent PIN,
  adds a person, then reopens the app and checks everything was kept:
  `xvfb-run -a node test/persist.cjs <folder>` (it uses its own database file there).

## Not built yet

- Syncing over the home network, the icon by the clock, starting with Windows, and an installer.
- Code signing: Windows shows "Windows protected your PC" (More info → Run anyway).
