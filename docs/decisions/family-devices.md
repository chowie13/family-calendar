# Family members, accounts and devices

Decisions come from **Greg**. If something isn't decided here, ask Greg before building it (see [README](README.md)).

## Decided

- **Everyone has their own device**, and the devices stay in sync (Greg, 2026-12-02).
- There's a **shared wall tablet** (the Lenovo Tab M10 FHD Plus) and **phones, both iPhone and Android** (Greg, 2026-11-27).
- The wall tablet is also the **base device** for Wi-Fi sync: it stays at home on the Wi-Fi all the time and everyone's devices sync with it (Greg, 2026-12-02). See [sync.md](sync.md).
- Pop-up **notifications** on each person's device (Greg, 2026-11-28).

### People (Greg, 2026-12-02)

- **Each person's profile stores:** name, **color**, **photo**, **birthday** and **role** (parent or child).
- **Color:** each person has their **own color**, and no two people share one. **Only parents can change** anyone's color.
- **Photo:** shown as a **circular icon in the person's color**. The **device's owner** changes their own photo. **Parents** change the photos of children who don't have a device.
- **Roles:** **parents and children** have different rights. Parents can do everything. Children see the family's things and their own, and can't change other people's things or see private items such as parents' gift ideas. What children can do in each area is decided area by area.
- **Children without a device still have a profile**, with their own color, chores, events and goals. Parents manage it, and the child uses the wall tablet. They can get a device later.

### Devices (Greg, 2026-12-02)

- **A personal device belongs to one person.** No switching between people on a phone.
- **A device can instead be a shared family device**, like the base device on the wall. It belongs to the family, not one person.
- **The wall tablet shows only family items.** Private items (gift lists, private events) never appear on it, only on their owner's device. Parent settings on the wall tablet need a **parent PIN** (part of the option Greg chose).
- **Joining:** a new device finds the base device on the home Wi-Fi and **asks to join**. **A parent approves** the request, and the device is set up as a person's device or a shared one.
- **Removing:** a **parent removes** a lost, sold or departing device. It can no longer sync, and its copy of the family's data is **erased the next time it opens the app**. The person's profile stays unless a parent deletes it.

## Built

- Family members exist only as sample data: a name and a color each.

## Open questions

- [x] What's stored for each person? Name, color, photo, birthday and role (Greg, 2026-12-02).
- [x] Roles? Parents and children (Greg, 2026-12-02).
- [x] Do children without a device have a profile? Yes (Greg, 2026-12-02).
- [x] How does a new device join? It asks, and a parent approves (Greg, 2026-12-02).
- [x] Can several people share one device? No: one person per personal device, but a device can be a shared family device like the wall tablet (Greg, 2026-12-02).
- [x] What does the wall tablet show? Family items only; private items stay on their owner's device (Greg, 2026-12-02).
- [x] What happens when a device is lost or someone leaves? A parent removes the device, and its copy is erased the next time it opens the app (Greg, 2026-12-02).
- [ ] Where does a parent approve a join request: on the wall tablet (with the parent PIN), on a parent's phone, or both?
- [ ] Can a family have shared devices besides the wall tablet (e.g. a kitchen iPad)? Would they show the same family items as the wall?
- [ ] Photo: taken with the camera, picked from the photo library, or also a set of drawn avatars to choose from?
- [ ] The parent PIN: one PIN for all parents, or each parent their own?
- [ ] Deleting a person: what happens to their events, chores and private items?
- [ ] How is the family first set up: the first parent creates it on the wall tablet?
