// A device's connection to the sync device: asks to join, syncs, and listens for live changes.
import { hexToBytes } from '@noble/ciphers/utils.js';
import { clientHandshake, verifyRevokedNotice, type RevokedNotice, type SecureChannel } from '../crypto/channel.ts';
import { deviceIdFromKey, verificationCode, type DeviceIdentity } from '../crypto/keys.ts';
import type { HubState } from '../hub.ts';
import type { DeviceFields, FamilyFields, JoinRequestFields } from '../model.ts';
import { FAMILY_RECORD_ID } from '../model.ts';
import { toHex, type Random } from '../platform.ts';
import type { Replica } from '../replica.ts';
import type { LocalDatabase } from '../storage/types.ts';
import type { ClientMessage, HubMessage, RequestBody, ResponseBody } from './protocol.ts';
import type { Dialer } from './transport.ts';

export class SyncError extends Error {}

const PAIRED_HUB_KEY = 'pairing.hubKey';

/** The sync device's key this device trusts: from the family's records once synced, or from pairing. */
export function expectedHubKey(db: LocalDatabase): Uint8Array | null {
  const fam = db.getRecord(FAMILY_RECORD_ID)?.fields as unknown as FamilyFields | undefined;
  const hub = fam ? (db.getRecord(fam.syncDeviceId)?.fields as unknown as DeviceFields | undefined) : undefined;
  if (hub?.signPub) return hexToBytes(hub.signPub);
  const paired = db.getMeta(PAIRED_HUB_KEY);
  return paired ? hexToBytes(paired) : null;
}

export type OpenResult = { kind: 'open'; connection: HubConnection } | { kind: 'revoked'; notice: RevokedNotice };

export class HubConnection {
  readonly hubKey: Uint8Array;
  private channel: SecureChannel;
  private nextId = 1;
  private waiting = new Map<number, (b: ResponseBody) => void>();
  private changedHandlers = new Set<() => void>();

  private constructor(channel: SecureChannel, hubKey: Uint8Array) {
    this.channel = channel;
    this.hubKey = hubKey;
    channel.onMessage((msg) => {
      const m = msg as HubMessage;
      if ('push' in m) for (const h of this.changedHandlers) h();
      else this.waiting.get(m.re)?.(m.body);
    });
    channel.onClose(() => {
      for (const [, resolve] of this.waiting) resolve({ t: 'error', code: 'closed' });
      this.waiting.clear();
    });
  }

  static async open(opts: { dialer: Dialer; address: string; identity: DeviceIdentity; hubKey: Uint8Array | null; random: Random }): Promise<OpenResult> {
    const conn = await opts.dialer.connect(opts.address);
    const res = await clientHandshake(conn, opts.identity, opts.hubKey, opts.random);
    if (res.kind === 'revoked') return { kind: 'revoked', notice: res.notice };
    return { kind: 'open', connection: new HubConnection(res.channel, res.hubKey) };
  }

  request(body: RequestBody, timeoutMs = 30_000): Promise<ResponseBody> {
    const id = this.nextId++;
    return new Promise((resolve) => {
      const timer = setTimeout(() => (this.waiting.delete(id), resolve({ t: 'error', code: 'timeout' })), timeoutMs);
      this.waiting.set(id, (b) => (clearTimeout(timer), this.waiting.delete(id), resolve(b)));
      this.channel.send({ id, body } satisfies ClientMessage);
    });
  }

  /** The hub pushes this whenever something changed, so open apps update live. */
  onChanged(handler: () => void): () => void {
    this.changedHandlers.add(handler);
    return () => void this.changedHandlers.delete(handler);
  }

  close() {
    this.channel.close();
  }
}

/**
 * Asks to join. Shows `code` on this device; the parent checks it matches the one on the approving
 * screen. The hub's key is remembered from now on.
 */
export async function requestToJoin(
  conn: HubConnection,
  db: LocalDatabase,
  identity: DeviceIdentity,
  name: string,
  platform: string,
): Promise<{ status: JoinRequestFields['status']; code: string; deviceId: string }> {
  const res = await conn.request({ t: 'join', name, platform });
  if (res.t !== 'join') throw new SyncError(res.t === 'error' ? res.code : 'unexpected');
  // The code is computed here too: if a fake hub sat in between, the two codes wouldn't match.
  const code = verificationCode(conn.hubKey, identity.publicKey);
  if (code !== res.code || res.deviceId !== deviceIdFromKey(identity.publicKey)) throw new SyncError('code-mismatch');
  db.setMeta(PAIRED_HUB_KEY, toHex(conn.hubKey));
  return { status: res.status, code, deviceId: res.deviceId };
}

export async function joinStatus(conn: HubConnection): Promise<JoinRequestFields['status'] | 'unknown'> {
  const res = await conn.request({ t: 'joinStatus' });
  if (res.t !== 'joinStatus') throw new SyncError(res.t === 'error' ? res.code : 'unexpected');
  return res.status;
}

/** Handles a removal notice: if it's genuinely from our sync device, erase this device's copy. */
export function handleRevoked(replica: Replica, identity: DeviceIdentity, notice: RevokedNotice): boolean {
  const hubKey = expectedHubKey(replica.db);
  if (!hubKey || !verifyRevokedNotice(notice, hubKey, identity.publicKey)) return false;
  replica.eraseAll();
  return true;
}

/** One sync round over the connection. */
export async function syncOnce(conn: HubConnection, replica: Replica, identity: DeviceIdentity): Promise<'synced' | 'revoked'> {
  const req = replica.startSync();
  let res: ResponseBody;
  try {
    res = await conn.request({ t: 'sync', req });
  } catch (e) {
    replica.failSync();
    throw e;
  }
  if (res.t === 'sync') {
    replica.finishSync(res.res);
    return 'synced';
  }
  replica.failSync();
  if (res.t === 'revoked' && handleRevoked(replica, identity, res.notice)) return 'revoked';
  throw new SyncError(res.t === 'error' ? res.code : 'unexpected');
}

/** The device taking over the sync role fetches everything from the old sync device. */
export async function fetchHandover(conn: HubConnection): Promise<HubState> {
  const res = await conn.request({ t: 'handover' }, 120_000);
  if (res.t !== 'handover') throw new SyncError(res.t === 'error' ? res.code : 'unexpected');
  return res.state;
}
