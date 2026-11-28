# Family Calendar

A family wall calendar in the style of Skylight: a Lenovo tablet on the wall plus phones, all kept in sync.

## Devices

- **Wall tablet:** Lenovo Tab M10 FHD Plus (2nd Gen), model TB-X606F, 10.3" 1920x1200, MediaTek Helio P22T, Android 10 at most. The chip is slow, so keep the app light: avoid heavy animations and large libraries. Runs in kiosk mode (Android lock task), starts at boot, keeps the screen on.
- **Android phones:** the native app, installed from the APK (no Play Store for now).
- **iPhones:** for now, the same code exported as a **web app (PWA)**, added to the Home Screen, with web push notifications (needs iOS 16.4+). This avoids the $99/year Apple Developer fee.

## iPhone compatibility rule (owner's instruction)

**It will eventually be a native iPhone app** once the Apple Developer account is bought. All code must stay compatible with iOS:

- Use only libraries that support Android, iOS **and** web in Expo. Check each new dependency before adding it.
- Keep Android-only features (kiosk / lock task, start at boot) behind a platform check or in an Expo config plugin, so the iOS and web builds still compile and run.
- Put notifications behind one module that can use web push (PWA) now and native push (Expo / FCM / APNs) later without changing the callers.
- Don't use Android-only APIs (for example, reading the device calendar) for core features. Calendar data comes from the server.

## Stack

| Part | Choice |
| --- | --- |
| Apps | React Native with Expo (TypeScript): one codebase for the tablet, Android phones, the web/PWA, and iOS later |
| Data and sync | Firebase Firestore (live sync, offline) |
| Notifications | Firebase Cloud Messaging: web push for iPhones now, native push on Android |
| Calendars | Google Calendar and Apple iCloud, synced on the server (Firebase Functions); iCloud through CalDAV with an app-specific password |
| Hosting | Firebase Hosting for the PWA |

## Version 1 features

- Family calendar: day, week and month views, a color per family member, merged Google and iCloud calendars
- Chore charts per person
- Shared lists (grocery, to-do)
- Pop-up notifications on every device

Later: meal planner, photo screensaver, rewards, and a native iPhone app.
