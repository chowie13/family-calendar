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
  - **Colors of Google accounts** (Greg, 2026-12-27):
    - A Google account takes the **color of the device's primary account** (the person's app account; see [family-devices.md](family-devices.md)). More Google accounts added on that device default to the same color.
    - **A Google account already added by someone else keeps the first person's color** when a second person adds it.
    - **The sync device keeps track** of each Google account's person and color.
    - **Anyone who has the Google account on their device can change its color**, i.e. whose events they are. This changes the Google account's color, not anyone's own color, which only parents change.
  - **Each picked calendar is Family or Private.** Private calendars show only on their owner's own devices, never on the wall.
  - **Deleting:**
    - **Deleted in Google:** it's deleted in the app too.
    - **Deleted in the app:** it isn't deleted in Google. Everyone who had it gets the option to hide it (Greg, 2026-12-27):
      - A device that **already has the event** shows it **marked as deleted, with a Hide button**.
      - A device that **never got it** just keeps it **hidden**.
    - **Deleted before it ever synced:** it's just gone, and never sent to the sync device.
- **Apple iCloud works the same way as Google** (Greg, 2026-12-24), signing in with an app-specific password.
- **Appointments and scheduled tasks** (Greg, 2026-12-27):
  - An **appointment** happens at a time, e.g. the dentist at 3 PM. It stores a **title, time, place, who it's for, notes, reminders**, and it can **repeat** (e.g. soccer every Tuesday). No travel time.
  - A **scheduled task** is a **to-do with a due date and a checkbox**, e.g. "renew car registration by the 15th". It can **repeat** (e.g. change the furnace filter every 3 months), be **assigned** to someone, and have **reminders**.
  - **An overdue task stays on its due date**, marked overdue, until someone ticks it off.
  - **Scheduled tasks are different from chores:** chores are a person's regular routines on their chore chart; scheduled tasks are one-off or occasional household to-dos with due dates, on the calendar.
- **Who can add and edit events** (Greg, 2026-12-27): **everyone can add events**. Children change only events they created; parents change any.
- **Children can tick off tasks** that others added (Greg, 2026-12-28), **including tasks assigned to someone else**. The person the task is assigned to gets a **notification** (Greg, 2026-12-28).
- **Private events** (Greg, 2026-12-27): an event can be marked **Private**. It shows only on its owner's own devices, never on the wall or anyone else's.
- **Reminders** (Greg, 2026-12-27): a pop-up notification on the **own devices of the people the event or task is for**, scheduled on the device itself, so it works away from home. Nothing on the wall.
  - **Each person sets their own reminders**, starting from a default. Whoever adds the event can also set one.
  - The default is **30 minutes before** (Claude's choice, open to change). It's a personal setting.
- **Repeat patterns** (Greg, 2026-12-28):
  - **Daily**, or **weekly on chosen days** (e.g. Tuesday and Thursday).
  - **Every N weeks or months** (e.g. every 2 weeks, every 3 months).
  - **Monthly** on the same date (the 15th) or the same weekday (the 2nd Tuesday).
  - **Yearly.**
  - A repeat goes on **forever** by default, or **until a chosen date**, or **a set number of times**.
- **Repeating events and tasks** (Greg, 2026-12-27): when someone changes or deletes one that repeats, they choose **this one only**, **this and the following ones**, or **all of them**.
- **Adding, opening and seeing items** (Greg, 2026-12-27, after trying test build 3):
  - **Press a date to add.** There's no Add button.
  - **Selecting an item opens a details screen**, designed to look nice, with an **Edit button** that switches to editing.
  - An **"All" view** lists everything in order of date, **including overdue** items.
- **How items look on the calendar** (Greg, 2026-12-28):
  - **The items themselves show, never just dots**, on phones too.
  - **An item lasting several hours or days is drawn that long, with no gaps** between the hours or days.
  - **Items at the same time are slightly indented**, so you can see where each one starts and ends.
- **Week start and clock** (Greg, 2026-12-27):
  - The default is **Sunday** and a **12-hour** clock.
  - They're **personal settings**, so they follow the person's primary account to all their devices. On Stationary devices they're the family account's settings (see [family-devices.md](family-devices.md)).

## Built

- **The calendar screen** (redrawn in test build 4, 2026-12-28), on the family's real data:
  - **Week view:** seven day columns by the hour, on phones too. Items are as tall as they are long.
  - **Month view:** each day's items as bars. One lasting several days is a single bar across them. "+2 more" shows when they don't all fit.
  - **Day view:** by the hour. A column per family member plus a "Family" column on wide screens, one column on phones.
  - **All view:** overdue tasks first, then everything from today on, by day.
  - **Header:** a live clock, previous/next and Today, filtering by family member, People and Settings.
- **Adding:** press a date, or an empty time in the Day and Week views.
- **Details screen:** when, repeats, where, who and notes, with Edit, Delete and, for tasks, Mark done.
- **Appointments and tasks:** add, change and delete, with title, time (or all day), place, who it's for, notes, repeats and private.
- **Tasks** have a checkbox on the calendar. Done ones are crossed out; overdue ones are marked in red on their due date.
- **Repeats:** every pattern decided above. Changing or deleting one asks "this one only", "this and the following ones" or "all of them".
- **Week start and clock** are personal settings (Settings).
- **A child ticking someone else's task:** allowed, and the notification is created for the task's owner and sent to their devices. It can't pop up until syncing and on-screen notifications are built.
- **Not built yet:** reminders and on-screen notifications, Google and iCloud, and merging split items.

### Claude's choices (open to change)

- **Ticking doesn't allow anything else:** a child still can't change or delete a task someone else added.
- **When the task's owner is notified:** when a child who isn't one of the people it's assigned to ticks it, or someone at a Stationary device without a PIN does, since the app can't tell who that is. Ticking it back off notifies them too. A parent ticking someone's task doesn't.
- Events with no members count as "Family".
- **A new appointment** lasts an hour. It starts at the time pressed (rounded down to the half hour). When a date was pressed, it starts at the next full hour today, or 9:00 on other days. **A new task** is due on the chosen day, with no set time.
- **Pressing a date in the month** lists what's already on that day above the form for adding. Items there open their details.
- **Pressing in a person's column** in the Day view adds for that person.
- **All-day items, and ones lasting 24 hours or more**, are in a strip above the hours.
- **Items starting within half an hour of each other** are side by side instead of indented, since an indent would cover the first one's title.
- **An item that ends before 6 AM** stays on the day it started in the month, e.g. a party until 1 AM.
- **The All view starts with overdue tasks, then today.** It shows 3 months, with "Show more" for 3 more. Past appointments are in the other views. A repeating task that was missed several times shows once, for the latest time.
- **The Day and Week views open near the current time**, and follow it through the day when nobody has touched the screen for 10 minutes. A screen showing today moves to the new day at midnight.
- **Times** are picked in 5-minute steps.
- **Monthly on a date that some months don't have** (e.g. the 31st): those months are skipped. **"The 5th Tuesday"** means the last Tuesday.
- **Changing the repeat itself** offers only "this and the following" or "all", not "this one only".
- **Deleting one repeat, or this and the following ones**, is a change to the item, so it applies to everyone and needs the right to change it. "Just me" is offered for the whole item.
- **Moving "all of them"** moves every repeat by the same number of days as the one being changed, and gives them its new time. Repeats that were changed on their own keep their own changes.

## Google Calendar notes (Claude's, not decided)

- **Setup:** the app needs a project in Google Cloud, created with Greg's Google account, so it may read calendars. For the family, it can stay in Google's "testing" mode: up to 100 named Google accounts, no review.
- **Before selling it:** even reading calendars counts as a "sensitive" permission for Google, so the app needs Google's review (a privacy policy, a demo video, and checks), which takes weeks. One way keeps the permission to read-only, which is simpler to get approved.
- **What it adds to the app:** Google's sign-in screen, and calls to Google's calendar service. These are small, fine for the 2 GB tablet.
- **Away from home:** a device can pull from Google anywhere, but the new events reach the rest of the family only at home (free mode).

## Open questions

- [x] Appointment vs. scheduled task? An appointment happens at a time; a task is a to-do with a due date and a checkbox (Greg, 2026-12-27).
- [x] What does an appointment store? Title, time, place, who it's for, notes, reminders, repeating; no travel time (Greg, 2026-12-27).
- [x] Scheduled tasks? They can repeat, be assigned and have reminders; an overdue one stays on its date, marked overdue (Greg, 2026-12-27).
- [x] Scheduled tasks vs. chores? Chores are routines on a chore chart; tasks are one-off or occasional to-dos on the calendar (Greg, 2026-12-27).
- [x] Who can add or edit events? Everyone adds; children change only their own; parents change any (Greg, 2026-12-27).
- [x] Private events? Yes, shown only on the owner's own devices (Greg, 2026-12-27).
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
- [x] What is the "primary account"? The person's own app account, set up on every device at first setup; personal settings follow it (Greg, 2026-12-27). See [family-devices.md](family-devices.md).
- [x] How do others get the hide option? A device that already has the event shows it marked as deleted, with a Hide button; a device that never got it keeps it hidden (Greg, 2026-12-27).
- [x] Reminders? A notification on the own devices of the people it's for, scheduled on the device; nothing on the wall (Greg, 2026-12-27).
- [x] Week start and clock? Sunday and 12-hour by default; personal settings that follow the primary account (Greg, 2026-12-27).
- [x] Where does a change to week start or clock apply? Everywhere the person's primary account is, since personal settings follow the account, not the device (Greg, 2026-12-27).
- [x] Devices with no primary account? None: every device gets one at first setup; Stationary devices get a family account (Greg, 2026-12-27).
- [x] Who sets reminders? Each person, from a default; whoever adds the event can also set one (Greg, 2026-12-27).
- [x] Changing or deleting a repeating event? The person chooses: this one, this and the following, or all (Greg, 2026-12-27).
- [x] Repeat patterns? Daily, weekly on chosen days, every N weeks or months, monthly by date or weekday, yearly; ending never, on a date or after a count (Greg, 2026-12-28).
- [x] Can a child tick off tasks someone else added? Yes (Greg, 2026-12-28).
- [x] Can a child tick off a task assigned to **someone else**, e.g. Dad's? Yes, and that person gets a notification (Greg, 2026-12-28).
