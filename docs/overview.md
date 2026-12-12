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
- **Windows computers** (Greg, 2026-12-02): can be the sync device, with a small sync-device program first. The full app on computers comes later.
- **Phones:** iPhone and Android, each with the **native app** (Greg, 2026-12-02). iPhones need the Apple Developer account ($99/year), bought when it's time to install. **No web app**: it was scrapped (Greg, 2026-12-02).

## What's built (as of 2026-12-02)

- **Calendar screen** on sample data: day, week and month views, a tablet layout and a phone layout, a live clock, and filtering by family member.
- **Nothing else yet.** No saving, no sync, and none of the other areas.

## Possibly a product later

The app may be sold later, so the code avoids anything copied from competitors (see "Original work only" in `CLAUDE.md`). It should also stay easy to extend to many families.
