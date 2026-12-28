# Family Calendar

A family wall calendar: a Lenovo tablet on the wall plus phones, all kept in sync.

**Before building anything about what a screen shows or stores, check the area's file in `docs/decisions/`. If it isn't decided there, ask Greg (the owner). Don't assume.**

Project context (loaded automatically):

@docs/overview.md
@docs/decisions/README.md
@docs/decisions/calendar.md
@docs/decisions/chores.md
@docs/decisions/recipes-groceries.md
@docs/decisions/gift-lists.md
@docs/decisions/goals.md
@docs/decisions/family-devices.md
@docs/decisions/sync.md
@docs/decisions/history.md

## Devices

- **Wall tablet:** Lenovo Tab M10 FHD Plus (2nd Gen), model TB-X606F, 10.3" 1920x1200, MediaTek Helio P22T, **2 GB of RAM** (Greg checked, 2026-12-02), Android 10 at most. The chip is slow and memory is tight, so keep the app light (see the memory budget in `docs/decisions/sync.md`): avoid heavy animations and large libraries. Runs in kiosk mode (Android lock task), starts at boot, keeps the screen on.
  - It is also the **sync device** for Wi-Fi sync (Greg, 2026-12-02): always on the home Wi-Fi, and everyone's devices sync with it. The sync-device code must run on Android and iPhone, since a phone can be the sync device (Greg, 2026-12-02).
  - **Performance rule (Greg's instruction):** Greg wants to use this tablet. If a feature or design would be too heavy for it (video, on-device AI, lots of full-size photos, big libraries, heavy animations), tell Greg before building it, and say what it would need instead.
- **Android phones:** the native app, installed from the APK (no Play Store for now).
- **Windows computers** (Greg, 2026-12-21): get the **full app, acting the same way as on phones and tablets**, and can be the sync device. This replaces the earlier plan (2026-12-02) of a small sync-device program first. **Every platform acts exactly the same, with all the same features** (Greg, 2026-12-22). A Mac version may come later; Linux isn't planned.
- **iPhones:** the **native app** (Greg, 2026-12-02), which needs the Apple Developer account ($99/year) once it's installed on iPhones. **The web app (PWA) is scrapped** (Greg, 2026-12-02).

## iPhone compatibility rule (owner's instruction)

**The app runs natively on Android and iPhone** (Greg, 2026-11-28; web app dropped 2026-12-02). All code must work on both:

- Use only libraries that support both Android and iOS in Expo. Check each new dependency before adding it.
- Keep Android-only features (kiosk / lock task, start at boot) behind a platform check or in an Expo config plugin, so the iOS build still compiles and runs.
- Put notifications behind one module, so callers don't depend on the platform.
- Don't use Android-only APIs (for example, reading the device calendar) for core features. Calendar data comes from the sync device or the server.
- **The web build is what the Windows app runs** (in Electron), so it must keep working, with the same features as the phones. It isn't published as a website (the web app was scrapped).

## Original work only (owner's instruction)

The app may become a product, so it must not copy other companies:

- Never use a competitor's name, logo, branded feature names (for example "Magic Import" or "Skylight Plus") or anything that sounds similar: not in the app, its name, store listings, keywords, marketing or public docs.
- Never copy their code, icons, illustrations, wording, screenshots or onboarding text. Don't trace or recreate their screens; design our own look (colors, fonts, layout details).
- Don't reverse-engineer, call or claim compatibility with a competitor's app, servers or devices.
- Generic calendar features and standard layouts (week columns, month grid, color per person, chores, lists) are fine.
- Before launching as a product: a trademark search on the app's name and a patent "freedom to operate" check with an attorney, especially for AI features such as turning photos or emails into events.

## Stack

| Part | Choice |
| --- | --- |
| Apps | React Native with Expo (TypeScript): one codebase for the tablet, Android phones, iPhones and Windows. Windows runs the same screens in **Electron** (`desktop/`; Greg approved, 2026-12-22), which can also make a Mac version later |
| Data and sync | Two ways (Greg, 2026-12-02): **Wi-Fi sync** between the family's devices, and later a **paid server subscription**. Each device keeps its own copy of the data. Details and open questions in `docs/decisions/sync.md`. (Replaces the earlier all-Firebase plan.) |
| Notifications | Reminders scheduled on the device; instant alerts anywhere need the paid server. See `docs/decisions/sync.md` |
| Calendars | **Google Calendar and Apple iCloud: optional, one way (pulled in, never sent back)**, each device pulls the accounts added on it, and the sync device tracks which account is on which device (Greg, 2026-12-23/24). Details in `docs/decisions/calendar.md`. iCloud signs in through CalDAV with an app-specific password |
| Server and hosting | For the paid subscription, later: Firebase or another service, not chosen yet |

## How the code is organized

- Screens read data only through the `CalendarStore` interface (`src/data/store.ts`). Today it's `localStore.ts`, reading the device's local copy. Wi-Fi sync and the paid server fill that copy, so screens don't change.
- **`src/core/`** is the sync core: data model, hub (the sync device's rules), replica (every other device), history, rights, storage, encryption and networking. See `src/core/README.md`. Platform parts live in `src/platform/expo/` (app) and `src/platform/node/` (Windows program and tests).
- Files in `src/core/` import each other with the `.ts` extension and use `import type` for types, so Node runs them directly in tests.
- **`desktop/`** is the Windows app: Electron showing the Expo web build (`desktop/main.cjs`), with SQLite on the computer through `desktop/preload.cjs`. Anything the screens use must work in the web build too, since that's what Windows runs. See `desktop/README.md`.
- **App startup** (`src/data/session.ts`): opens the device's database, runs first setup if there's no family yet, and makes this device its own sync device. `src/data/AppContext.tsx` knows who is acting (the device's owner, or a parent who entered their PIN on a Stationary device). Screens are in `src/screens/`; there's no router yet, `App.tsx` switches between them.
- Screens at least `TABLET_MIN_WIDTH` (900 dp) wide get the wall-tablet layout, and narrower ones get the phone layout. The same components handle both.
- **Sync logic must be plain TypeScript** with no React Native or Expo imports, so the Windows app can reuse it. Platform parts (storage, networking) go behind small interfaces.
- Date logic lives in `src/lib/dates.ts`, uses no imports, and is tested with Node's built-in test runner (`npm test`). The sync core is tested the same way (`tests/`).
- Before finishing a change, run `npm test` and `npm run typecheck`. `npm run export:web` builds the development preview.
- Expo's online version check is blocked in cloud sessions. Install packages with `EXPO_OFFLINE=1 npx expo install <package>`.

## Areas

Calendar (appointments, scheduled tasks), chores, recipes, grocery lists, private gift lists, goals, family and devices, sync, and history. One scope file each in `docs/decisions/`; the list and status are in `docs/overview.md`.

When Greg decides something, update the area's file in the same change and tick off its open question.
