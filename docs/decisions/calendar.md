# Calendar, appointments and scheduled tasks

Decisions come from **Greg**. If something isn't decided here, ask Greg before building it (see [README](README.md)).

## Decided

- The app has a **family calendar** (Greg, 2026-11-27).
- It includes **appointments** and **scheduled tasks** (Greg, 2026-12-02).
- **Day, week and month views**, with **a color per family member** (agreed 2026-11-27 as version 1).
- It should bring in the family's **Google** and **Apple iCloud** calendars (Greg, 2026-11-27). How this works depends on sync: see [sync.md](sync.md).
- **Google Calendar is optional and one way** (Greg, 2026-12-23):
  - **Anyone** can add a Google account to the app.
  - Its events are **pulled into the family calendar**. **Nothing is sent back to Google.**
  - **Each device syncs the Google accounts added on it.** The Google sign-in stays on that device.
  - **The sync device keeps track of which accounts are on which device**, to avoid conflicts.
- **Google Calendar details** (Greg, 2026-12-24):
  - **The same account can be on several devices**, and each can pull it. The sync device keeps track, so the same event isn't pulled twice at once or shown twice.
  - **Google's version is what shows.** Google's details are **read-only** in the app.
  - **App changes are tacked on:** anything an app event can hold (notes, who it's for, reminders…) can be added in the app. It's kept alongside Google's details and stays when Google sends the event again.
  - **The person picks which calendars** in the account come in, after signing in.
  - **Events are for the person who added the account**, in their color.
  - **Primary account and colors** (Greg, 2026-12-27):
    - The **first account a person adds is their primary account**. It takes that person's color.
    - **Accounts they add after that default to the same color.**
    - **An account already added by someone else keeps the first person's color** when a second person adds it.
    - **The sync device keeps track** of each account's primary person and color.
    - **Anyone who has the account on their device can change its color**, i.e. whose events they are (Greg, 2026-12-27). This changes the account's color, not anyone's own color, which only parents change.
    - **"Primary account" just means the first account set up to sync** (Greg, 2026-12-27). It sets the default color and nothing else.
  - **Each picked calendar is Family or Private.** Private calendars show only on their owner's own devices, never on the wall.
  - **Deleting:**
    - **Deleted in Google:** it's deleted in the app too.
    - **Deleted in the app:** it isn't deleted in Google. Everyone who had it gets the option to hide it (Greg, 2026-12-27):
      - A device that **already has the event** shows it **marked as deleted, with a Hide button**.
      - A device that **never got it** just keeps it **hidden**.
    - **Deleted before it ever synced:** it's just gone, and never sent to the sync device.
- **Apple iCloud works the same way as Google** (Greg, 2026-12-24), signing in with an app-specific password.

## Built

- The calendar screen, on **sample data**:
  - **Week view:** seven day columns on the tablet, a list of days on phones.
  - **Month view:** tap a day to open it.
  - **Day view:** a column per family member, plus a "Family" column.
  - **Header:** a live clock, previous/next and Today, and filtering by family member.
- These are Claude's choices, open to change: weeks start on Sunday, a 12-hour clock, and events with no members count as "Family".

## Google Calendar notes (Claude's, not decided)

- **Setup:** the app needs a project in Google Cloud, created with Greg's Google account, so it may read calendars. For the family, it can stay in Google's "testing" mode: up to 100 named Google accounts, no review.
- **Before selling it:** even reading calendars counts as a "sensitive" permission for Google, so the app needs Google's review (a privacy policy, a demo video, and checks), which takes weeks. One way keeps the permission to read-only, which is simpler to get approved.
- **What it adds to the app:** Google's sign-in screen, and calls to Google's calendar service. These are small, fine for the 2 GB tablet.
- **Away from home:** a device can pull from Google anywhere, but the new events reach the rest of the family only at home (free mode).

## Open questions

- [ ] What's the difference between an **appointment** and a **scheduled task**? For example, is a task a to-do with a due date and a checkbox ("renew car registration by the 15th"), while an appointment has a time and place?
- [ ] What does an appointment store? Title, time, place and who it's for are shown today. What about notes, reminders, repeating, or travel time?
- [ ] Scheduled tasks: can they repeat (e.g. "change furnace filter every 3 months")? Can they be assigned to someone? What happens when one is overdue?
- [ ] How are scheduled tasks different from **chores**? See [chores.md](chores.md).
- [ ] Who can add or edit events: everyone, or only parents?
- [ ] Can someone have **private** events that others don't see?
- [x] Google events: read-only or editable? One way: pulled into the family calendar, never sent back (Greg, 2026-12-23, after considering two-way the same day). iCloud: not decided yet.
- [x] Who can add a Google account? Anyone (Greg, 2026-12-23).
- [x] Which device talks to Google? The device the account was added on, and the sync device tracks which accounts are where (Greg, 2026-12-23).
- [x] The same Google account on a second device? Allowed: both can pull it, and the sync device keeps track so nothing is pulled or shown twice (Greg, 2026-12-24).
- [x] Can Google events be changed in the app? Google's details are read-only; anything an app event holds can be tacked on (Greg, 2026-12-24).
- [x] Deleting a Google event? Deleted in Google: gone in the app. Deleted in the app: everyone who had it gets the option to hide it. Never synced: just gone (Greg, 2026-12-24).
- [x] Which calendars come in? The ones the person picks (Greg, 2026-12-24).
- [x] Whose are they? The person who added the account, in their color (Greg, 2026-12-24). Others can be added to an event with the tacked-on details.
- [x] Can a Google calendar be private? Yes: each picked calendar is Family or Private (Greg, 2026-12-24).
- [x] Does iCloud work the same way? Yes (Greg, 2026-12-24).
- [x] Two people add the same Google account: whose color? The first person who added it; the sync device keeps track (Greg, 2026-12-27).
- [x] Can an account's color be changed afterwards? Yes, by anyone who has the account on their device (Greg, 2026-12-27).
- [x] What does "primary account" mean? The first account set up to sync; it sets the default color (Greg, 2026-12-27).
- [x] How do others get the hide option? A device that already has the event shows it marked as deleted, with a Hide button; a device that never got it keeps it hidden (Greg, 2026-12-27).
- [ ] Reminders: when and how is each person notified (see [sync.md](sync.md) for the limits of Wi-Fi-only)?
- [ ] Week start (Sunday or Monday) and 12- or 24-hour time: a family setting, or per person?
