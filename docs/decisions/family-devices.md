# Family members, accounts and devices

Decisions come from **Greg**. If something isn't decided here, ask Greg before building it (see [README](README.md)).

## Decided

- **Everyone has their own device**, and the devices stay in sync (Greg, 2026-12-02).
- There's a **shared wall tablet** (the Lenovo Tab M10 FHD Plus) and **phones, both iPhone and Android** (Greg, 2026-11-27).
- The wall tablet is also the **sync device** for Wi-Fi sync: it stays at home on the Wi-Fi all the time and everyone's devices sync with it (Greg, 2026-12-02). See [sync.md](sync.md).
- Pop-up **notifications** on each person's device (Greg, 2026-11-28).

### People (Greg, 2026-12-02)

- **Each person's profile stores:** name, **color**, **photo**, **birthday** and **role** (parent or child).
- **Color:** each person has their **own color**, and no two people share one. **Only parents can change** anyone's color.
- **Photo:** shown as a **circular icon in the person's color**. It's **taken with the camera** or **picked from the photo library**, then cropped to the circle and shrunk. Without a photo, the circle shows the person's **initial**. The **device's owner** changes their own photo. **Parents** change the photos of children who don't have a device.
- **Roles:** **parents and children** have different rights. Parents can do everything. Children see the family's things and their own, and can't change other people's things or see private items such as parents' gift ideas. What children can do in each area is decided area by area.
- **Children without a device still have a profile**, with their own color, chores, events and goals. Parents manage it, and the child uses the wall tablet. They can get a device later.

### Devices (Greg, 2026-12-02)

- **Two device modes:**
  - **Mobile:** a person's own phone or tablet. It shows the family's items and that person's private items.
  - **Stationary:** a shared family device that stays at home, like the wall tablet or a kitchen iPad. It shows family items only. A family can have **several**.
- **A Windows computer** can join the family too, and can be the sync device (Greg, 2026-12-02). It gets the **full app, acting the same way as on phones and tablets** (Greg, 2026-12-21), so it can be **Mobile or Stationary** like any device (Greg, 2026-12-22). See [sync.md](sync.md).
- **The sync device** (formerly called the "base device") is the device everyone syncs with. It's usually a Stationary device, like the wall tablet. **The sync device can be changed** to another device.
- **A family doesn't need a Stationary device:** a couple with just two phones can use the app, with one phone as the sync device. See [sync.md](sync.md) for what that means for syncing.

- **A Mobile device belongs to one person.** No switching between people on it.
- **Primary account** (Greg, 2026-12-27):
  - **Every device gets a primary account at first setup:** on a Mobile device it's the **person's own app account** (their profile), and on a **Stationary** device it's a **family account**. No device is without one.
  - **A device has only one primary account**, but **several devices can share one**, e.g. a person's phone and tablet.
  - **Personal settings follow the primary account, not the device**, e.g. week start, clock and reminder defaults.
  - **The only device settings** are whether it's the **sync device** and whether it's **Mobile or Stationary**.
  - **The family account's settings** (on Stationary devices) are changed by **parents, with their PIN** (Greg, 2026-12-28).
  - Google and iCloud accounts are separate and optional: they only bring in calendars (see [calendar.md](calendar.md)).
- **Stationary devices show only family items.** Private items (gift lists, private events) never appear on them, only on their owner's Mobile device.
- **Each parent has their own PIN**, used for parent settings and approvals on Stationary devices. The app knows which parent did what.
- **Joining:** a new device finds the sync device on the home Wi-Fi and **asks to join**. **A parent approves** it, either on a Stationary device (with their PIN) or on their own phone. The device is set up as Mobile (whose it is) or Stationary.
- **First setup:** on the **sync device**. Install the app, choose it as the sync device, and create the family and the first parent (name, color, PIN). Everyone else's device then asks to join.
- **Removing:** a **parent removes** a lost, sold or departing device. It can no longer sync, and its copy of the family's data is **erased the next time it opens the app**. The person's profile stays unless a parent removes the person.
- **Removing a person archives them.** They're hidden, with their history kept. Their **private items stay hidden** from everyone, and everything comes back if a parent restores them.
- **Deleting for good:** a parent can permanently delete an archived person, after a clear "this can't be undone" warning. Their profile, history and private items are erased. Shared events and chores stay, without that person (Greg, 2026-12-11).
- **Changing the sync device:** **any parent** can move the sync role to another device (Greg, 2026-12-11).
- **Any device can be the sync device**, even a phone when the family has a Stationary device: the family chooses. The app warns that a phone syncs less reliably (Greg, 2026-12-11; the warning is Claude's suggestion from the option Greg picked).
- **Switching modes:** a parent can switch a device between Mobile and Stationary after it joined, e.g. an old phone retired to the kitchen. Switching to Stationary removes its owner's private items from that device; switching to Mobile asks whose it is (Greg, 2026-12-11).

## Built

The foundation is built and tested (2026-12-12), and test build 2 (2026-12-27) adds the first screens:

- **First setup:** family name, your name, color, optional birthday and parent PIN, and whether this device is Mine (Mobile) or Shared (Stationary). This device becomes the sync device.
- **People screen:** parents add and change people (name, color, birthday, role, a parent's PIN), archive and restore them, and delete an archived person for good after a warning. Taken colors can't be picked.
- **Parent PIN on Stationary devices:** a parent enters their PIN to act as themselves; it locks again after 5 minutes.

- **People:** name, color, photo, birthday, role, archive and restore, and permanent delete after archiving. Colors are unique and only parents change them. A child can change their own photo.
- **Devices:** Mobile (one owner) or Stationary, and which one is the sync device. Approving a join, removing a device, switching its mode and moving the sync role are all parent-only.
- **Joining:** a device asks to join, a parent approves it as Mobile (choosing whose it is) or Stationary, and only then can it sync. A removed device gets a notice signed by the sync device and erases its copy.
- **Switching a phone to Stationary** removes its owner's private items from it at its next sync.
- **Parent PINs:** stored as salted checks, only on Stationary devices.
- **Not built:** join approval, photos (camera and cropping), and joining over the real home Wi-Fi from a phone (see [sync.md](sync.md)).

### Claude's choices (open to change)

- **Children change only things they created**, plus their own private items, following "children can't change other people's things". Each area can loosen this later, e.g. a child ticking off their own chore.
- **Only the photo** is changeable by a child on their own profile; parents change everything else.
- **Archived people keep their color**, so nobody else takes it and restoring them never clashes.
- **An archived person can't make changes**: anything their phone sends is refused until a parent restores them.
- **The family always keeps one active parent**: the last parent can't be archived or made a child.
- **Someone at a Stationary device without a PIN** has a child's rights, and the log shows the action as done "at" that device.
- **A six-digit code** shows on the joining device and on the approving screen. If they match, the parent knows the request came from the device in their hand.
- **A denied device can ask again.** Requests don't expire.
- **A parent can set the first PIN for another parent** who doesn't have one yet; after that, only its owner changes it.
- **A parent PIN on a Stationary device stays unlocked for 5 minutes.**
- **Each parent's PIN has to be different**, or the app couldn't tell which parent did what.
- **Android doesn't copy the family's data to Google's phone backup.** That would put it, and the device's sync key, outside the home. So uninstalling the app erases that device's copy.
- **Permanently deleting a person also removes their devices.** The log keeps only "someone was permanently deleted", with no name.

## Open questions

- [x] What's stored for each person? Name, color, photo, birthday and role (Greg, 2026-12-02).
- [x] Roles? Parents and children (Greg, 2026-12-02).
- [x] Do children without a device have a profile? Yes (Greg, 2026-12-02).
- [x] How does a new device join? It asks, and a parent approves (Greg, 2026-12-02).
- [x] Can several people share one device? No: one person per personal device, but a device can be a shared family device like the wall tablet (Greg, 2026-12-02).
- [x] What does the wall tablet show? Family items only; private items stay on their owner's device (Greg, 2026-12-02).
- [x] What happens when a device is lost or someone leaves? A parent removes the device, and its copy is erased the next time it opens the app (Greg, 2026-12-02).
- [x] Where does a parent approve a join request? On a Stationary device with their PIN, or on their own phone (Greg, 2026-12-02).
- [x] Shared devices besides the wall tablet? Yes, any number of Stationary devices, showing family items only (Greg, 2026-12-02).
- [x] Photo? Camera or photo library; initials when there's no photo. No drawn avatars (Greg, 2026-12-02).
- [x] Parent PIN? Each parent has their own (Greg, 2026-12-02).
- [x] Deleting a person? They're archived instead, and restorable; private items stay hidden (Greg, 2026-12-02).
- [x] First setup? On the sync device, which can be changed later (Greg, 2026-12-02).
- [x] Can an archived person be deleted for good? Yes, by a parent, after a warning (Greg, 2026-12-11).
- [x] Who changes the sync device? Any parent. A phone can be the sync device even when there's a Stationary device; the family chooses (Greg, 2026-12-11).
- [x] Can a device switch between Mobile and Stationary? Yes, a parent can switch it (Greg, 2026-12-11).
- [ ] Should the six-digit code show on both screens when approving a join? It's built; Claude recommends keeping it.
- [ ] Does archiving a person also remove their devices? Today their devices stay but can't make changes.
- [ ] Can a child change anything on their own profile besides the photo, e.g. their name or birthday?
- [ ] What can someone do at the wall tablet without entering a PIN? Today: what a child can do.
- [ ] Should join requests expire, e.g. after a day?
- [x] Can a Windows computer be Mobile or only Stationary? Either: every device acts exactly the same (Greg, 2026-12-22).
- [x] Can one person have several devices? Yes: several devices can share one primary account (Greg, 2026-12-27).
- [x] Who changes the family account's settings? Parents, with their PIN (Greg, 2026-12-28).
