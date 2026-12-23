# Calendar, appointments and scheduled tasks

Decisions come from **Greg**. If something isn't decided here, ask Greg before building it (see [README](README.md)).

## Decided

- The app has a **family calendar** (Greg, 2026-11-27).
- It includes **appointments** and **scheduled tasks** (Greg, 2026-12-02).
- **Day, week and month views**, with **a color per family member** (agreed 2026-11-27 as version 1).
- It should bring in the family's **Google** and **Apple iCloud** calendars (Greg, 2026-11-27). How this works depends on sync: see [sync.md](sync.md).
- **Google Calendar is optional** (Greg, 2026-12-23): a user can add a Google account, and its events are **pulled one way into the family calendar**. Nothing is sent back to Google.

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
- [x] Google events: read-only or editable? One way only: pulled into the family calendar, never sent back (Greg, 2026-12-23). iCloud: not decided yet.
- [ ] Who can add a Google account: anyone, or parents only? Can children add one?
- [ ] Which calendars in the account come in: all of them, or the ones the person picks?
- [ ] Google events in the family calendar: are they for the person who added the account (their color), or for the whole family? Can someone change who they're for?
- [ ] Since they're pulled into the family calendar, everyone sees them, including on the wall. Should someone be able to keep a Google calendar private, or leave it out?
- [ ] Can a Google event be hidden "just for me" or deleted in the app? It would come back at the next pull unless the app remembers it.
- [ ] Should iCloud work the same way (optional, one way)?
- [ ] Reminders: when and how is each person notified (see [sync.md](sync.md) for the limits of Wi-Fi-only)?
- [ ] Week start (Sunday or Monday) and 12- or 24-hour time: a family setting, or per person?
