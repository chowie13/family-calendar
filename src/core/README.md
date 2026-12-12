# Sync core

Plain TypeScript, with no React Native or Expo imports, so the phone app, the wall tablet and the
planned Windows sync-device program all run the same code. The product rules come from
`docs/decisions/` (family-devices.md, sync.md, history.md).

## Pieces

| File | What it does |
| --- | --- |
| `model.ts` | Types: records, visibility, people, devices, ops, history entries, notifications, sync messages |
| `hub.ts` | The sync device's engine: applies every device's ops in order with Greg's rules, numbers changes, writes history and notifications, decides what each device receives. Also first setup (`setupFamily`) and moving the sync role (`exportHubState` / `importHubState`) |
| `replica.ts` | Every other device: saves changes at once, queues them (outbox), and takes in the hub's answer |
| `actions.ts` | What screens call (create, update, tick, delete "everyone"/"just me", undo, merge, people, devices). Same API on the hub and on replicas |
| `rights.ts` | Who may do what (parents, children, unidentified people at a Stationary device) |
| `visibility.ts` | Who sees what: family, private, Stationary devices |
| `history.ts` | Retention (3 months / 1 year / forever) and the automatic cleanup |
| `collections.ts` | Per-collection rules: time range for queries, fields listing people, labels |
| `storage/` | `LocalDatabase` interface; in-memory and SQLite implementations |
| `crypto/` | Device keys, PIN checks, the join code, and the encrypted channel |
| `net/` | Transport interfaces, the hub server, the device client, an in-memory network |

Platform parts: `src/platform/expo/` (expo-sqlite, expo-crypto) and `src/platform/node/` (node:sqlite,
node:crypto, TCP).

## How syncing works

- **Records.** Everything is a record in a collection: the family, people, devices, and later events,
  chores, lists. A record has `fields` (JSON), `visibility` (family, private to a person, or a system
  audience), and revision numbers given by the hub.
- **Ops.** A device never sends whole records, only ops ("set these details", "tick", "delete for
  everyone", "undo entry X"…). Each update carries, per detail, the revision the device last saw
  (`base`). The hub compares it with the detail's current revision:
  - unchanged since → apply;
  - changed since, to the same value → nothing to do;
  - changed since, to another value → the item is split in two (a `conflict` group) for a parent.
  Ticks set `true` and never clash.
- **Deletes** for everyone leave a small marker (no details). An edit arriving after a delete, or made
  before it without the deleter seeing it, becomes an `editLost` history entry holding the editor's
  version; the editor is notified and can restore it with undo.
- **A sync round:** the device sends its queued ops and its cursor (the last hub revision it has). The
  hub applies the ops, then returns every visible record, history entry and notification changed since
  the cursor, plus the current state of anything the ops touched. The device replaces its copies, so a
  refused change disappears. The first sync, or a change of the device's mode or owner, starts over.
- **Each op is applied once:** ops carry a per-device counter, so resending after a lost answer is safe.
- **Ops are all-or-nothing:** each runs in its own savepoint.

## Network

1. The device connects (TCP on Windows; a native socket module on phones, still to add).
2. Handshake: both sides sign fresh X25519 keys with their Ed25519 device keys; HKDF-SHA256 gives one
   key per direction. Messages are sealed with XChaCha20-Poly1305 and counter nonces.
3. An unknown device may only ask to join. A parent approves it; the join code (six digits from both
   keys) lets the parent check it's the right device and that nothing sits in between.
4. Approved devices sync. The hub pushes `changed` so open apps sync at once.
5. A removed device gets a notice signed by the hub and erases its copy; unsigned notices are ignored.

## Adding an area

1. Pick a collection name and, if it has dates, add a `range` rule in `collections.ts` so screens can
   load one week or month at a time. List any fields that hold person ids (`personListFields`).
2. Create, update, tick and delete through `Actions`. Merging, deleting, history and syncing come for free.
3. Area-specific rights (e.g. a child ticking their own chore) go in `rights.ts`, once Greg decides them.
