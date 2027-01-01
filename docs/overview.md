# Overview

## What it is

A family organizer: a wall tablet plus each family member's own phone or tablet, all kept in sync. Greg is the owner and designer, and defines what each part contains, one area at a time.

## Areas (Greg, 2026-12-02)

| Area | What it covers | Scope file |
| --- | --- | --- |
| Calendar | The family calendar, **appointments** and **scheduled tasks** | [calendar.md](decisions/calendar.md) |
| Chores | Chores for family members | [chores.md](decisions/chores.md) |
| Recipes | The family's recipes | [recipes-groceries.md](decisions/recipes-groceries.md) |
| Grocery lists | Shared shopping lists | [recipes-groceries.md](decisions/recipes-groceries.md) |
| Gift lists | **Private** gift lists for birthdays and Christmas | [gift-lists.md](decisions/gift-lists.md) |
| Goals | Goals | [goals.md](decisions/goals.md) |
| Family and devices | Family members, accounts, everyone's own device | [family-devices.md](decisions/family-devices.md) |
| Sync | How devices share data: **Wi-Fi**, or a **paid server subscription** (later) | [sync.md](decisions/sync.md) |
| History | A log of every action, with date and time, on a History page (Greg, 2026-12-12) | [history.md](decisions/history.md) |

## Devices

- **Everyone has their own device**, and they all sync (Greg, 2026-12-02).
- **The wall tablet** (the **sync device**): a Lenovo Tab M10 FHD Plus (2nd Gen), model TB-X606F, 2 GB of RAM, running Android 10. It stays on the home Wi-Fi all the time, and everyone's devices sync with it (Greg, 2026-12-02).
- **Windows computers** (Greg, 2026-12-21): get the full app and can be the sync device.
- **Every platform acts exactly the same, with all the same features:** Windows, Android and iPhone (Greg, 2026-12-22). A Mac version may come later.
- **Test devices:** the real devices the app is tested on are listed in [test-devices.md](test-devices.md).
- **Phones:** iPhone and Android, each with the **native app** (Greg, 2026-12-02). iPhones need the Apple Developer account ($99/year), bought when it's time to install. **No web app**: it was scrapped (Greg, 2026-12-02).

## What's built (as of 2026-12-28)

- **Test build 4** (Android APK and Windows app), with Greg's changes after trying build 3:
  - **First setup** of the real family.
  - **People:** add, change, archive, restore and delete for good.
  - **Calendar:** day, week, month and All views, a details screen, adding and changing appointments and tasks, repeats, private events, ticking tasks off, and the week start and clock settings.
  - **Saving:** data is kept on each device. Each device is on its own: they don't sync with each other yet.
- **The foundation for every area, tested but without screens yet:**
  - **Saving on the device**, in a small database on each phone and tablet.
  - **The data for the family, people and devices**, and a common format the other areas will use.
  - **Syncing rules** from [sync.md](decisions/sync.md): combining, splitting, ticking, deleting, "Just me", rights for parents and children.
  - **History** with undo and automatic cleanup.
  - **Joining and encryption:** devices join with a parent's approval and sync encrypted.
- **Windows app:** the same app in a window, from the same code, saving to a database on the computer.
- **Not built yet:** syncing between devices over the home Wi-Fi, reminders, Google and iCloud, joining and History screens, photos, and the other areas.

## Possibly a product later

The app may be sold later, so the code avoids anything copied from competitors (see "Original work only" in `CLAUDE.md`). It should also stay easy to extend to many families.
