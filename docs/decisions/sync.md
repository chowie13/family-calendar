# Sync

Decisions come from **Greg**. If something isn't decided here, ask Greg before building it (see [README](README.md)).

## Decided

- **Every device syncs in one of two ways** (Greg, 2026-12-02):
  1. **Wi-Fi:** devices sync with each other over the home network, with no paid server.
  2. **A paid server subscription:** sync through an internet server. This comes **later**.
- **Wi-Fi sync needs a sync device** (Greg, 2026-12-02): one device that stays at home on the Wi-Fi all the time, so everyone's devices can sync with it. It will usually be a **cheap tablet hung on the wall**, which is also the family's wall screen. For Greg's family it's the Lenovo Tab M10 FHD Plus, as long as it's fast enough (see "Can the Lenovo tablet be the sync device?" below).
- **It's called the sync device** (Greg, 2026-12-02; formerly "base device"). It's usually a Stationary device such as the wall tablet, but **it can be changed**, and **any device can be it**: a phone, even when the family has a Stationary device (the family chooses; Greg, 2026-12-11), and of course for a family with **no Stationary device**, like a couple with two phones. **Any parent** can change it (Greg, 2026-12-11). Device modes are in [family-devices.md](family-devices.md).
- **A Windows computer can be the sync device** (Greg, 2026-12-02). It gets the **full app, acting the same way as on phones and tablets** (Greg, 2026-12-21; this replaces the earlier plan of a small sync-device program first). **Every platform acts exactly the same** (Greg, 2026-12-22). A Mac version may come later; Linux isn't planned.
- **iPhones get the native app, and the web app is scrapped** (Greg, 2026-12-02). So iPhones can use Wi-Fi sync like Android phones. Greg will pay for the subscription when it's needed.
- **Free mode syncs at home only** (Greg, 2026-12-11). Changes made away from home stay on the phone and sync once it's back on the home Wi-Fi. Syncing from anywhere is what the subscription adds.
- **Syncing happens only on the family's sync Wi-Fi** (the home network where the sync device is), never on other networks (Greg, 2026-12-11).
- **When a device syncs** (Greg, 2026-12-11): when it **connects to the sync Wi-Fi**, and when the **app is opened** there.
- **At home, every change syncs right away** (Greg, 2026-12-11): it's saved on the device at once, sent to the sync device, and shown live on the wall and on any open app. Closed apps get it when they're opened or reconnect.
- **iPhones sync when the app is opened at home**, plus whenever iOS allows a background refresh (Greg, 2026-12-11). No location permission is used for this.
- **The paid subscription adds instant notifications anywhere**, on top of syncing from anywhere (Greg, 2026-12-11). Server backups, Google and iCloud fetched by the server, and photo storage on the server were offered and not chosen for now.
- **Privacy on any network** (Greg, 2026-12-11): sync data is **encrypted** between the family's approved devices only. Strangers on the same network can't read it, and no device joins without a parent's approval.
- **How a device knows it's home** (Greg, 2026-12-11):
  - A **Stationary** sync device never leaves home, so **finding it on the network** means you're home. No extra permission needed.
  - A **phone acting as the sync device** offers syncing **only on the home Wi-Fi a parent picked**, by its name. That needs location permission on that one phone.
  - Nothing is announced on public or friends' networks.
- **When the same thing is changed on two devices while apart** (Greg, 2026-12-11):
  - **Different details combine automatically.** One person's new time and another's new note both apply.
  - **The same detail changed two ways splits the item in two**, so both versions show. **Only parents** merge them or keep them separate.
  - **Ticking off** a list item or chore on two phones isn't a clash: it's ticked. Adding different items is never a clash.
- **Deleting** (Greg, 2026-12-12): whoever deletes an item chooses **"Just me"** or **"Everyone"**.
  - **Everyone:** the item is removed for the whole family, and everyone else gets a **notification** that it was deleted.
  - **If someone edited the item while another person deleted it "for everyone"**, both while apart, **the delete wins**. The person who edited is notified and can restore their version from the History page (Greg, 2026-12-12).
  - **Except items less than 10 minutes old:** these are removed quietly with no notification, since they're too new for anyone to miss. The 10 minutes count from when the item was **created** (Claude's choice, open to change).
  - **"Just me" hides the item from my own view only.** Everyone else still has it, and I can see my hidden items and unhide them (Claude's choice, open to change).
  - **Children** can delete "for everyone" only items they created themselves. For anything else, they get "Just me" (Claude's choice, open to change).
- **Every action is logged** with its date and time and shown on a History page (Greg, 2026-12-12). See [history.md](history.md).
- **One person with one phone** can use the app on their own: the phone is its own sync device, and others can join later (Greg, 2026-12-11).
- **Switching between free and paid keeps all data, both ways** (Greg, 2026-12-11). Subscribing uploads the family's data to the server; cancelling brings it back to a sync device.
- **This replaces the earlier plan** (2026-11-28) to sync everything through Firebase. Firebase, or another server, now belongs to the paid subscription.

## Built

The sync foundation is built and tested (2026-12-12), in plain TypeScript in `src/core/`, so the Windows program can reuse it. No screens use it yet except the calendar, which reads the local copy.

- **Local copy on every device:** SQLite on phones and the tablet (through expo-sqlite). Changes are saved at once, queued, and sent at the next sync. Screens load only what they show, e.g. one month of events.
- **The sync device as hub:** it numbers every change, applies the rules below, keeps the history log, and sends each device only what it may see. A paid server can later run the same code.
- **The rules from "Decided" above:** different details combine; the same detail changed two ways splits the item, and parents merge or keep both; ticking never clashes; adding never clashes; delete for everyone beats an edit made while apart, with the editor notified and able to restore; quiet deletes under 10 minutes; "Just me" hides; children delete for everyone only what they created.
- **Encrypted, approved-only syncing:** each device has its own key. Every connection starts with a signed key exchange, and every message is encrypted and checked, so it can't be read, changed or replayed. Only devices a parent approved can sync, and a device only trusts the sync device it joined.
- **Live updates:** the sync device tells open apps when something changes, so they sync at once.
- **Moving the sync role:** the new sync device fetches all the data from the old one.
- **Networking:** a TCP version for Node (the future Windows program) and an in-memory one for tests.

**Not built yet (next steps):**

- **Networking inside the phone and tablet app.** React Native can't open network connections between devices on its own: it needs a native module for local sockets (e.g. `react-native-tcp-socket`) and one for finding the sync device on the Wi-Fi (e.g. `react-native-zeroconf`). Both list Android and iOS support, still to be checked against this Expo version; they need a development build and testing on real devices. The interfaces they plug into are ready (`src/core/net/transport.ts`).
- **When to sync:** on joining the home Wi-Fi, on opening the app, and in the background (Android WorkManager, iOS background refresh). Needs the native part above.
- **The device's secret key** is kept in the app's database for now. Moving it to the phone's secure storage (expo-secure-store) is next.
- **Recovering when the sync device breaks** without handing over (rebuilding from the other devices' copies), and backups.
- **Notifications on screen:** the notifications are created and delivered to each person's devices, but not shown yet.

### Claude's choices (open to change)

- **People, family settings and PINs are never split** in two: if changed two ways, the change that reaches the sync device last wins. A person is one person.
- **Splitting:** the other details changed with the clashing one still combine into the original. The copy has everything, with the other version of the clashing detail.
- **A split private item** is merged by its owner, since parents can't see it.
- **Unticking while someone else ticked** leaves it ticked.
- **Two quick edits of one item while offline** reach the sync device as one change, so History shows one combined change.
- **"Your edit was lost" notifications** follow the 10-minute rule too: none for an item deleted within 10 minutes of being created. The edit is still in History.
- **The sync device stores private items** so it can serve their owner's other devices, but never shows them. See the open question below.
- **Times come from the device's clock** when the action was done, including for the 10-minute rule.
- **Delete markers** (the item's id, no details) are kept, so devices that were away learn of the delete. They're tiny.
- **Networking for Windows:** plain TCP with a length before each message, rather than WebSockets, so no extra library is needed.
- **Encryption:** Ed25519 signatures, X25519 key exchange, HKDF-SHA256 and XChaCha20-Poly1305, from the audited `@noble` libraries (pure JavaScript; run on Android, iOS and Windows).

## How Wi-Fi sync could work (Claude's notes, not decided)

- **Each device keeps its own copy** of the family's data, so the app works with no connection at all. Changes are exchanged whenever devices can reach each other.
- **The sync device is the hub** (decided above): phones sync with it when they're on the home Wi-Fi. Phones don't need to find each other.
- **Merging changes:** when two people edit while apart, the changes are merged when they meet. Each kind of data needs a rule, e.g. "last edit wins", or "a checked-off item stays checked".
- **The same local-copy design serves the paid server later:** the server becomes a hub that's reachable from anywhere.

## Can the Lenovo tablet be the sync device? (Claude's assessment, 2026-12-02)

**Yes.** Serving a family is a light job; the tablet's screen is the harder part.

- **Data is tiny.** A family's events, chores, lists, recipes and goals are text. Years of it fit in a few megabytes, and answering sync requests from 5 to 10 phones is a trivial amount of work, even for this chip.
- **Photos are the heaviest thing.** Recipe photos and a future photo screensaver need storage and resizing. Phones should shrink photos before sending them, and the tablet should keep only screen-sized copies.
- **What would make it too slow:** video, on-device AI (e.g. reading a photo of a flyer), thousands of full-size photos, or one tablet serving several families. If a feature heads that way, Claude says so before building it.

**Greg's tablet has 2 GB of RAM and Android 10** (checked 2026-12-02, with Lenovo's last update from September 2023). 2 GB is the smaller of the two versions. That's still enough, with care:

- Android 10 itself uses about half of the memory, so the app should stay at roughly **250 MB or less** (Claude's estimate, to check on the tablet).
- **Photos:** load them at screen size, never full size, and keep only a few in memory at once. A full-size phone photo takes about 50 MB of memory to display.
- **Data:** keep it in an on-device database and load only what a screen needs, e.g. the visible month, not every event ever.
- **One app:** the tablet runs only this app. Disable or uninstall unused apps and use a plain (not live) wallpaper.
- **Judge speed on a real build.** A development version, such as through Expo Go, is much slower than the installed app.

Practical needs for a sync device, whatever the model:

- **The app stays open full-screen** (kiosk mode), so Android doesn't close it to save battery. Turn off battery optimization for the app.
- **A fixed address on the network:** the router "reserves" the tablet's IP address, and phones also find it by name on the network, so a router restart doesn't break syncing.
- **Battery wear:** a tablet plugged in 24/7 for years can get a swollen battery. Use a battery protection setting that stops charging at about 60–80% if the tablet has one, or else a smart plug that charges it a few hours a day. Check the battery now and then.
  - Greg's Lenovo has **Battery protection mode** (Settings → Battery), which stops charging at 60%: keep it on. Its **Battery Manager** may also restrict apps it thinks drain the battery, so exempt this app once it's installed.
- **Old Android:** this tablet's Android 10 no longer gets security updates. The hub must only be reachable inside the home network: never open it to the internet (no "port forwarding" on the router).

## The Windows app and the computer as sync device

- **What it is:** the full app, the same screens and rules as on phones and tablets (Greg, 2026-12-21). As the sync device, it keeps syncing in the background with an icon by the clock when its window is closed (Claude's suggestion).
- **Shared code:** the sync logic is written once in plain TypeScript, without phone-only parts, and is used by both the phone app and the Windows program.
- **What the computer needs:**
  - **No sleeping:** set Windows so the computer never sleeps while plugged in. A sleeping computer can't sync.
  - **Start with Windows:** the program starts automatically when the computer turns on.
  - **Firewall:** Windows asks once whether to allow the program on the network. Allow it on **private** (home) networks only.
  - **Laptops** leave the house, so a desktop or a laptop that stays home is better.
- **Signing:** without a code-signing certificate, Windows shows a "Windows protected your PC" warning when installing. It's only a warning: **More info → Run anyway** installs it. Two exceptions:
  - Windows 11's **Smart App Control**, when it's turned on, blocks unsigned programs with no way to run them except turning it off. It's usually off on PCs that were upgraded rather than set up fresh.
  - Browsers and antivirus programs may also warn about the download.
  - That's fine for the family. A product needs signing, either a certificate (roughly $100–400 a year) or Microsoft's own signing service, which costs a few dollars a month where it's available.
- **Built with Electron** (Greg approved, 2026-12-22), showing the app's existing screens through the Expo web build, with the sync core running in Electron's built-in Node.js (its database, and the home-network connections). The same screens and the same rules, from the same code as the phones.
  - Downsides: a large download (about 100 MB) and more memory than a native program, which is fine on a PC.
  - Electron also makes a Mac version later from the same code.
  - **Built so far (2026-12-22):** the calendar screen in a window (`desktop/`), packaged for Windows as a zip with `Family Calendar.exe`. Its data is kept in memory and re-seeded with the sample family at each launch.
  - **Next for Windows:** saving to a database on the computer (Node's SQLite, already used by the sync core's tests), running the sync device's networking in Electron's Node part, the icon by the clock, starting with Windows, and a proper installer.
  - Not chosen: Microsoft's React Native for Windows (Expo's modules, such as the database, don't support it), or Tauri (small, but its back end isn't JavaScript, so the sync core couldn't run in it directly).

## Syncing on joining the Wi-Fi: what phones allow (Claude's notes, 2026-12-11)

- **Android:** the app can ask Android to run a sync "as soon as there's Wi-Fi". It usually runs within a minute or so of arriving home, but Android may delay it to save battery.
- **iPhone:** iOS doesn't wake an app when it joins a Wi-Fi network. Options:
  - sync when the app is opened, plus iOS's occasional "background refresh", whose timing iOS decides;
  - or wake the app on **arriving home** using location ("always allow" location permission), then sync. More reliable, but some people won't grant location access.
- **Knowing it's the sync Wi-Fi:** the simplest way is "the sync device can be found on this network". Reading the Wi-Fi's name instead needs location permission on both Android and iPhone.

## Limits of Wi-Fi-only to decide on

These come from how phones and browsers work, not from our design:

1. **Away from home, nothing syncs.** Adding to the grocery list at the store reaches the family only when you're back home. Calendar changes made at work wait too.
2. **Syncing in the background is limited, especially on iPhone.** iPhones let apps run in the background only briefly and when iOS chooses. Phones reliably sync when the app is opened on home Wi-Fi, and only sometimes in the background. iPhones also ask once for permission to use the local network. (The earlier web-app problem is gone: the web app was scrapped on 2026-12-02.)
3. **Notifications:**
   - Reminders for things already on your device (an appointment at 3 PM) can be scheduled on the device itself, with no server, on Android and iPhone.
   - "Someone just added something" alerts only arrive when your phone is on home Wi-Fi with the app syncing in the background. Android may limit this to save battery. Instant alerts anywhere need a server.
4. **Google and iCloud calendars:** Google is decided (Greg, 2026-12-23): **each device pulls from the Google accounts added on it**, one way, and the sync device tracks which account is on which device. See [calendar.md](calendar.md). For iCloud, the earlier idea still stands until decided: the tablet itself would fetch it over the internet and share it with the phones. The iCloud password would then be stored on the tablet. Each Google sign-in stays on its own device.
5. **Backups:** with no server, the data lives only on the family's devices. If the tablet breaks, the other devices still have copies, but an export or backup option is wise.
6. **A phone as the sync device can't serve others all the time.** Phones, iPhones especially, stop apps running in the background. A phone sync device mostly syncs while its app is open on the home Wi-Fi, so two phones sync reliably when both have the app open at home at the same time. An always-on Stationary device avoids this.

## Open questions

- [x] Wi-Fi sync: is the wall tablet the hub, or should any device sync with any other? The sync device, a wall tablet, is the hub (Greg, 2026-12-02).
- [x] iPhones until there's a native app: require the paid server, or something else? Neither: iPhones get the native app and the web app is scrapped (Greg, 2026-12-02).
- [x] Is it acceptable that nothing syncs away from home without the subscription? Yes, that's the free mode (Greg, 2026-12-11).
- [x] Paid subscription: what's included? Syncing anywhere plus instant notifications anywhere (Greg, 2026-12-11). Price is for later.
- [x] Can a family switch between the two, keeping their data? Yes, both ways (Greg, 2026-12-11).
- [x] When the same thing is edited on two devices? Keep both, split into two, and let people merge or keep separate (Greg, 2026-12-11).
- [x] Does any change to the same item clash? Only the same detail changed two ways; different details combine automatically (Greg, 2026-12-12).
- [x] Is ticking off on two phones a clash? No, it's just ticked (Greg, 2026-12-12).
- [x] Who merges split items? Parents only (Greg, 2026-12-12).
- [x] Deleting? Choose "Just me" or "Everyone"; "Everyone" notifies the others unless the item is under 10 minutes old (Greg, 2026-12-12).
- [x] Edited by one person while another deleted it "for everyone"? The delete wins; the person who edited is notified and can restore their version from the History page (Greg, 2026-12-12).
- [x] "Just me" on a shared item? Hides it from my view only, and I can unhide it (Claude's choice; Greg didn't answer, 2026-12-12).
- [x] Can children delete "for everyone"? Only items they created (Claude's choice; Greg didn't answer, 2026-12-12).
- [x] The 10-minute rule? Counted from when the item was created (Claude's choice; Greg didn't answer, 2026-12-12).
- [x] Is the sync device always a wall tablet? No: usually a Stationary device, but a phone can be the sync device, e.g. for a couple with two phones (Greg, 2026-12-02).
- [x] Does the app work for one person with one phone? Yes (Greg, 2026-12-11).
- [x] If the sync device breaks or is replaced? The sync device can be changed (Greg, 2026-12-02). How the data moves (from the other devices' copies, or a backup) is still to design.
- [x] With a phone as the sync device? Devices sync when they connect to the sync Wi-Fi and when the app is opened there (Greg, 2026-12-11).
- [x] iPhone on arriving home? Sync when opened plus iOS's background refresh; no location (Greg, 2026-12-11).
- [x] Recognize the sync Wi-Fi? Finding a Stationary sync device; a phone sync device uses the Wi-Fi name; all sync data encrypted (Greg, 2026-12-11).
- [x] While at home, does every change sync right away? Yes, with open apps updating live (Greg, 2026-12-11).
- [ ] Should parents be notified when an item is split in two, or just see it flagged?
- [ ] Private items on the sync device: is "stored but never shown" enough? The alternative is encrypting them so only their owner's devices can read them. It's safer, for example when one parent's phone is the sync device and holds the other parent's gift ideas, but it's more work and makes recovery harder.
- [ ] When someone unticks while another ticks: should it stay ticked (Claude's choice) or split like other clashes?
