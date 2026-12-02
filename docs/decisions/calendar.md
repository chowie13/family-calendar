# Calendar, appointments and scheduled tasks

Decisions come from **Greg**. If something isn't decided here, ask Greg before building it (see [README](README.md)).

## Decided

- The app has a **family calendar** (Greg, 2026-11-27).
- It includes **appointments** and **scheduled tasks** (Greg, 2026-12-02).
- **Day, week and month views**, with **a color per family member** (agreed 2026-11-27 as version 1).
- It should bring in the family's **Google** and **Apple iCloud** calendars (Greg, 2026-11-27). How this works depends on sync: see [sync.md](sync.md).

## Built

- The calendar screen, on **sample data**:
  - **Week view:** seven day columns on the tablet, a list of days on phones.
  - **Month view:** tap a day to open it.
  - **Day view:** a column per family member, plus a "Family" column.
  - **Header:** a live clock, previous/next and Today, and filtering by family member.
- These are Claude's choices, open to change: weeks start on Sunday, a 12-hour clock, and events with no members count as "Family".

## Open questions

- [ ] What's the difference between an **appointment** and a **scheduled task**? For example, is a task a to-do with a due date and a checkbox ("renew car registration by the 15th"), while an appointment has a time and place?
- [ ] What does an appointment store? Title, time, place and who it's for are shown today. What about notes, reminders, repeating, or travel time?
- [ ] Scheduled tasks: can they repeat (e.g. "change furnace filter every 3 months")? Can they be assigned to someone? What happens when one is overdue?
- [ ] How are scheduled tasks different from **chores**? See [chores.md](chores.md).
- [ ] Who can add or edit events: everyone, or only parents?
- [ ] Can someone have **private** events that others don't see?
- [ ] Google and iCloud events: shown read-only, or editable from the app (changes sent back to Google or iCloud)?
- [ ] Reminders: when and how is each person notified (see [sync.md](sync.md) for the limits of Wi-Fi-only)?
- [ ] Week start (Sunday or Monday) and 12- or 24-hour time: a family setting, or per person?
