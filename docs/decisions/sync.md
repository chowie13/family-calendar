# Sync

Decisions come from **Greg**. If something isn't decided here, ask Greg before building it (see [README](README.md)).

## Decided

- **Every device syncs in one of two ways** (Greg, 2026-12-02):
  1. **Wi-Fi:** devices sync with each other over the home network, with no paid server.
  2. **A paid server subscription:** sync through an internet server. This comes **later**.
- **This replaces the earlier plan** (2026-11-28) to sync everything through Firebase. Firebase, or another server, now belongs to the paid subscription.

## Built

- Nothing yet. The app reads all data through one interface (`CalendarStore`), so either sync method can be plugged in without changing the screens.

## How Wi-Fi sync could work (Claude's notes, not decided)

- **Each device keeps its own copy** of the family's data, so the app works with no connection at all. Changes are exchanged whenever devices can reach each other.
- **The wall tablet as the hub:** it's always on and always at home, so phones sync with it when they're on the home Wi-Fi. Phones don't need to find each other.
- **Merging changes:** when two people edit while apart, the changes are merged when they meet. Each kind of data needs a rule, e.g. "last edit wins", or "a checked-off item stays checked".
- **The same local-copy design serves the paid server later:** the server becomes a hub that's reachable from anywhere.

## Limits of Wi-Fi-only to decide on

These come from how phones and browsers work, not from our design:

1. **Away from home, nothing syncs.** Adding to the grocery list at the store reaches the family only when you're back home. Calendar changes made at work wait too.
2. **iPhones on the web app (PWA) probably can't use Wi-Fi sync.** Browsers block a secure website from talking directly to a device on the home network, and can't search the network for the tablet. Realistic options:
   - iPhones need the paid server until a native iPhone app exists (which needs the $99/year Apple account).
   - Or a free server for iPhones only, which undercuts the paid plan.
3. **Notifications:**
   - Reminders for things already on your device (an appointment at 3 PM) can be scheduled on the device itself, with no server. This needs a native app; it works on Android now, and on iPhone once there's a native iPhone app.
   - "Someone just added something" alerts only arrive when your phone is on home Wi-Fi with the app syncing in the background. Android may limit this to save battery. Instant alerts anywhere need a server.
4. **Google and iCloud calendars:** with Wi-Fi only, the tablet itself would fetch them over the internet and share them with the phones. The family's Google sign-in and iCloud password would then be stored on the tablet.
5. **Backups:** with no server, the data lives only on the family's devices. If the tablet breaks, the other devices still have copies, but an export or backup option is wise.

## Open questions

- [ ] Wi-Fi sync: is the wall tablet the hub, or should any device sync with any other?
- [ ] iPhones until there's a native app: require the paid server, or something else (see limit 2)?
- [ ] Is it acceptable that nothing syncs away from home without the subscription (limit 1)?
- [ ] Paid subscription: what's included beyond syncing anywhere (instant notifications, backups, Google and iCloud sync done by the server)? Price is for later.
- [ ] Can a family switch between the two, keeping their data?
- [ ] When the same thing is edited on two devices, which kinds of data need a special merge rule?
