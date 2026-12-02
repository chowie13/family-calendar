# Sync

Decisions come from **Greg**. If something isn't decided here, ask Greg before building it (see [README](README.md)).

## Decided

- **Every device syncs in one of two ways** (Greg, 2026-12-02):
  1. **Wi-Fi:** devices sync with each other over the home network, with no paid server.
  2. **A paid server subscription:** sync through an internet server. This comes **later**.
- **Wi-Fi sync needs a base device** (Greg, 2026-12-02): one device that stays at home on the Wi-Fi all the time, so everyone's devices can sync with it. It will usually be a **cheap tablet hung on the wall**, which is also the family's wall screen. For Greg's family it's the Lenovo Tab M10 FHD Plus, as long as it's fast enough (see "Can the Lenovo tablet be the base device?" below).
- **This replaces the earlier plan** (2026-11-28) to sync everything through Firebase. Firebase, or another server, now belongs to the paid subscription.

## Built

- Nothing yet. The app reads all data through one interface (`CalendarStore`), so either sync method can be plugged in without changing the screens.

## How Wi-Fi sync could work (Claude's notes, not decided)

- **Each device keeps its own copy** of the family's data, so the app works with no connection at all. Changes are exchanged whenever devices can reach each other.
- **The base device is the hub** (decided above): phones sync with it when they're on the home Wi-Fi. Phones don't need to find each other.
- **Merging changes:** when two people edit while apart, the changes are merged when they meet. Each kind of data needs a rule, e.g. "last edit wins", or "a checked-off item stays checked".
- **The same local-copy design serves the paid server later:** the server becomes a hub that's reachable from anywhere.

## Can the Lenovo tablet be the base device? (Claude's assessment, 2026-12-02)

**Yes.** Serving a family is a light job; the tablet's screen is the harder part.

- **Data is tiny.** A family's events, chores, lists, recipes and goals are text. Years of it fit in a few megabytes, and answering sync requests from 5 to 10 phones is a trivial amount of work, even for this chip.
- **Photos are the heaviest thing.** Recipe photos and a future photo screensaver need storage and resizing. Phones should shrink photos before sending them, and the tablet should keep only screen-sized copies.
- **What would make it too slow:** video, on-device AI (e.g. reading a photo of a flyer), thousands of full-size photos, or one tablet serving several families. If a feature heads that way, Claude says so before building it.

Practical needs for a base device, whatever the model:

- **The app stays open full-screen** (kiosk mode), so Android doesn't close it to save battery. Turn off battery optimization for the app.
- **A fixed address on the network:** the router "reserves" the tablet's IP address, and phones also find it by name on the network, so a router restart doesn't break syncing.
- **Battery wear:** a tablet plugged in 24/7 for years can get a swollen battery. Use a battery protection setting that stops charging at about 60–80% if the tablet has one, or else a smart plug that charges it a few hours a day. Check the battery now and then.
- **Old Android:** this tablet's Android 10 no longer gets security updates. The hub must only be reachable inside the home network: never open it to the internet (no "port forwarding" on the router).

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

- [x] Wi-Fi sync: is the wall tablet the hub, or should any device sync with any other? The base device, a wall tablet, is the hub (Greg, 2026-12-02).
- [ ] iPhones until there's a native app: require the paid server, or something else (see limit 2)?
- [ ] Is it acceptable that nothing syncs away from home without the subscription (limit 1)?
- [ ] Paid subscription: what's included beyond syncing anywhere (instant notifications, backups, Google and iCloud sync done by the server)? Price is for later.
- [ ] Can a family switch between the two, keeping their data?
- [ ] When the same thing is edited on two devices, which kinds of data need a special merge rule?
- [ ] Is the base device always a wall tablet, or can a family use something else (an old phone, a small computer)?
- [ ] Does the app work without a base device at all (one person, one phone)?
- [ ] If the base device breaks or is replaced, how is the data moved to the new one (from the other devices' copies, or from a backup)?
