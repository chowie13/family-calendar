# History

Decisions come from **Greg**. If something isn't decided here, ask Greg before building it (see [README](README.md)).

## Decided

- **Every action is kept in a log** with its date and time (Greg, 2026-12-12). This covers adding, changing, ticking off, deleting and merging, in every area.
- **A History page** lets people view the log (Greg, 2026-12-12).
- **Public and private follow each item** (Greg, 2026-12-12). The history of a family item is visible to the family. The history of a private item, such as a gift list, is visible only to whoever can see that item.

- **Each entry shows** who did it, the **old and new value** (e.g. "Dentist: time 3 PM → 4 PM"), and **which device** it was done on (Greg, 2026-12-12).
- **Undo from history:** anyone can undo **their own** actions; **parents** can undo anyone's. Children can't undo a parent's change (Greg, 2026-12-12).
- **How long it's kept:** a parent chooses **3 months, 1 year or forever**. The default is **1 year**. Older entries are removed automatically (Greg, 2026-12-12).
- **Who sees it:** everyone sees the history of the items they can see, children included. **Stationary devices** (the wall) show the history of family items only (Greg, 2026-12-12).

- **No manual clearing:** only the automatic cleanup removes entries, so nobody can quietly erase what they did. Permanently deleting an archived person still erases their history (Greg, 2026-12-12).

## Built

The log is built and tested, without the History page yet (2026-12-12).

- **Every action is logged:** adding, changing, ticking, deleting, hiding, splitting, merging, keeping separate, undoing, lost edits, and permanent deletes. Each entry has who, the date and time, the device, and the old and new value.
- **Visibility follows the item:** private items' history goes only to their owner's devices; Stationary devices get family items' history only. "Just me" hides are logged privately.
- **Undo:** your own actions; parents can undo anyone's. A lost edit or a delete is restored from its entry.
- **Retention:** 3 months, 1 year (default) or forever, chosen by a parent. The cleanup runs automatically on every device after syncing. There's no way to clear history by hand.
- **Permanent delete of a person** erases their history on every device.
- **PIN changes** are logged without the values.

### Claude's choices (open to change)

- **Undoing a change** puts back only the details that still hold the value it set. If someone changed that detail again since, it's left alone.
- **Undoing an "add"** deletes the item for everyone, with the usual 10-minute rule.
- **Retention counts calendar months and years.** Notifications are cleaned up on the same schedule.

## Notes (Claude's, not decided)

- **Size:** log entries are short text, so years of them fit easily on the wall tablet. Photos aren't copied into the log.
- **Sync:** the log syncs like everything else, so each device's History page shows the whole family's actions once synced.

## Open questions

- [x] What does each entry show? Who, old and new value, and which device (Greg, 2026-12-12).
- [x] Undo from history? Your own actions; parents can undo anyone's (Greg, 2026-12-12).
- [x] How long is history kept? A parent chooses 3 months, 1 year or forever; 1 year by default (Greg, 2026-12-12).
- [x] Who sees it? Everyone, for the items they can see; Stationary devices show family items' history only (Greg, 2026-12-12).
- [x] Can history be cleared by hand? No. Only the automatic cleanup removes entries, plus permanently deleting an archived person (Greg, 2026-12-12).
- [ ] Actions by someone at the wall who didn't enter a PIN: how should the History page show them, e.g. "Someone at the wall tablet"?
