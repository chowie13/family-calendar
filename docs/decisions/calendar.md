# Calendar, appointments and scheduled tasks

Decisions come from **Greg**. If something isn't decided here, ask Greg before building it (see [README](README.md)).

## Decided

- The app has a **family calendar** (Greg, 2026-11-27).
- It includes **appointments** and **scheduled tasks** (Greg, 2026-12-02).
- **Day, week and month views**, with **a color per family member** (agreed 2026-11-27 as version 1).
- It should bring in the family's **Google** and **Apple iCloud** calendars (Greg, 2026-11-27). How this works depends on sync: see [sync.md](sync.md).
- **Google Calendar is optional and two-way** (Greg, 2026-12-23):
  - **Anyone** can add a Google account to the app.
  - Its events come into the **family calendar**, and changes made in the app are **sent back to Google**.
  - **Each device syncs the Google accounts added on it.** The Google sign-in stays on that device.
  - **The sync device keeps track of which accounts are on which device**, to avoid conflicts.

## Built

- The calendar screen, on **sample data**:
  - **Week view:** seven day columns on the tablet, a list of days on phones.
  - **Month view:** tap a day to open it.
  - **Day view:** a column per family member, plus a "Family" column.
  - **Header:** a live clock, previous/next and Today, and filtering by family member.
- These are Claude's choices, open to change: weeks start on Sunday, a 12-hour clock, and events with no members count as "Family".

## Google Calendar notes (Claude's, not decided)

- **Setup:** the app needs a project in Google Cloud, created with Greg's Google account, so it may read and change calendars. For the family, it can stay in Google's "testing" mode: up to 100 named Google accounts, no review.
- **Before selling it:** reading and changing calendars counts as a "sensitive" permission for Google, so the app needs Google's review (a privacy policy, a demo video, and checks), which takes weeks.
- **What it adds to the app:** Google's sign-in screen, and calls to Google's calendar service. These are small, fine for the 2 GB tablet.
- **Away from home:** a device can talk to Google from anywhere, but its changes reach the rest of the family only at home (free mode).

## Open questions

- [ ] What's the difference between an **appointment** and a **scheduled task**? For example, is a task a to-do with a due date and a checkbox ("renew car registration by the 15th"), while an appointment has a time and place?
- [ ] What does an appointment store? Title, time, place and who it's for are shown today. What about notes, reminders, repeating, or travel time?
- [ ] Scheduled tasks: can they repeat (e.g. "change furnace filter every 3 months")? Can they be assigned to someone? What happens when one is overdue?
- [ ] How are scheduled tasks different from **chores**? See [chores.md](chores.md).
- [ ] Who can add or edit events: everyone, or only parents?
- [ ] Can someone have **private** events that others don't see?
- [x] Google events: read-only or editable? Two-way: changes in the app go back to Google (Greg, 2026-12-23; first said one way, then changed the same day). iCloud: not decided yet.
- [x] Who can add a Google account? Anyone (Greg, 2026-12-23).
- [x] Which device talks to Google? The device the account was added on, and the sync device tracks which accounts are where (Greg, 2026-12-23).
- [ ] The same Google account added on a second device: refuse it ("already connected on Dad's phone"), or move it to the new device? Claude suggests offering to move it, so only one device ever syncs an account.
- [ ] A Google event changed in the app on another device (e.g. Mom edits an event from Dad's Google on the wall): the change goes to Google only when Dad's device next syncs at home. Is that delay OK?
- [ ] The same event changed in Google and in the app while apart: split it in two like other clashes, or let one side win?
- [ ] Deleting a Google event "for everyone": delete it in Google too? And "Just me" only hides it in the app?
- [ ] Who may edit Google events in the app: anyone who can see them, or follow the usual rule (children change only what they created)?
- [ ] Which calendars in the account come in: all of them, or the ones the person picks?
- [ ] Google events in the family calendar: are they for the person who added the account (their color), or for the whole family? Can someone change who they're for?
- [ ] Since they're pulled into the family calendar, everyone sees them, including on the wall. Should someone be able to keep a Google calendar private, or leave it out?
- [ ] Should iCloud work the same way (optional, two-way, each device syncing its own)?
- [ ] Reminders: when and how is each person notified (see [sync.md](sync.md) for the limits of Wi-Fi-only)?
- [ ] Week start (Sunday or Monday) and 12- or 24-hour time: a family setting, or per person?
