// The sync device's network side: accepts connections, runs the encrypted handshake, and serves
// join requests and syncs. Plain TypeScript: the Windows program runs it on Node, and the wall
// tablet will run it once there's a native socket module (see transport.ts).
import { bytesToHex } from '@noble/ciphers/utils.js';
import { hubHandshake, makeRevokedNotice, type SecureChannel } from '../crypto/channel.ts';
import { deviceIdFromKey, verificationCode, type DeviceIdentity } from '../crypto/keys.ts';
import { Hub, HubError } from '../hub.ts';
import type { DeviceFields, FamilyFields } from '../model.ts';
import { C, FAMILY_RECORD_ID } from '../model.ts';
import type { Random } from '../platform.ts';
import type { ClientMessage, HubMessage, ResponseBody } from './protocol.ts';
import type { Connection, Listener } from './transport.ts';

export interface HubServerOptions {
  hub: Hub;
  identity: DeviceIdentity;
  listener: Listener;
  random: Random;
}

interface Session {
  channel: SecureChannel;
  deviceKey: Uint8Array;
  deviceId: string;
  /** Pushes start after the device's first request, so it's always listening by then. */
  ready: boolean;
}

export class HubServer {
  private opts: HubServerOptions;
  private sessions = new Set<Session>();
  private stopChanges: () => void;

  constructor(opts: HubServerOptions) {
    this.opts = opts;
    opts.listener.onConnection((conn) => void this.accept(conn));
    this.stopChanges = opts.hub.onChange(() => this.pushChanged());
  }

  get address() {
    return this.opts.listener.address();
  }

  async close() {
    this.stopChanges();
    for (const s of this.sessions) s.channel.close();
    await this.opts.listener.close();
  }

  private statusOf(deviceKey: Uint8Array): 'approved' | 'unknown' | 'revoked' {
    const rec = this.opts.hub.db.getRecord(deviceIdFromKey(deviceKey));
    if (!rec || rec.collection !== C.devices || rec.deleted) return 'unknown';
    const f = rec.fields as unknown as DeviceFields;
    if (f.signPub !== bytesToHex(deviceKey)) return 'unknown';
    return f.removedAt ? 'revoked' : 'approved';
  }

  private async accept(conn: Connection) {
    let channel: SecureChannel | null;
    try {
      channel = await hubHandshake(conn, this.opts.identity, (k) => this.statusOf(k), this.opts.random, () => this.opts.hub.clock.now());
    } catch {
      conn.close();
      return;
    }
    if (!channel) return;
    const session: Session = { channel, deviceKey: channel.peerKey, deviceId: deviceIdFromKey(channel.peerKey), ready: false };
    this.sessions.add(session);
    channel.onClose(() => this.sessions.delete(session));
    channel.onMessage((msg) => {
      const m = msg as ClientMessage;
      if (typeof m?.id !== 'number' || !m.body) return channel.close();
      session.ready = true;
      const body = this.handle(session, m.body);
      channel.send({ re: m.id, body } satisfies HubMessage);
    });
  }

  private handle(session: Session, body: ClientMessage['body']): ResponseBody {
    const { hub } = this.opts;
    const approved = this.statusOf(session.deviceKey);
    if (approved === 'revoked') {
      return { t: 'revoked', notice: makeRevokedNotice(this.opts.identity, session.deviceKey, hub.clock.now()) };
    }
    switch (body.t) {
      case 'join': {
        const code = verificationCode(this.opts.identity.publicKey, session.deviceKey);
        if (approved === 'approved') return { t: 'join', status: 'approved', code, deviceId: session.deviceId };
        if (!hub.isActiveHub()) return { t: 'error', code: 'not-hub' };
        const status = hub.registerJoinRequest({
          deviceId: session.deviceId,
          deviceName: String(body.name).slice(0, 60),
          platform: String(body.platform).slice(0, 20),
          signPub: bytesToHex(session.deviceKey),
          code,
        });
        return { t: 'join', status, code, deviceId: session.deviceId };
      }
      case 'joinStatus':
        return { t: 'joinStatus', status: approved === 'approved' ? 'approved' : hub.joinStatus(session.deviceId) };
      case 'sync': {
        if (approved !== 'approved') return { t: 'error', code: 'not-approved' };
        try {
          return { t: 'sync', res: hub.handleSync(session.deviceId, body.req) };
        } catch (e) {
          if (e instanceof HubError) {
            if (e.code === 'revoked') {
              return { t: 'revoked', notice: makeRevokedNotice(this.opts.identity, session.deviceKey, hub.clock.now()) };
            }
            return { t: 'error', code: e.code };
          }
          return { t: 'error', code: 'server-error' };
        }
      }
      case 'handover': {
        const fam = hub.db.getRecord(FAMILY_RECORD_ID)?.fields as unknown as FamilyFields | undefined;
        if (approved !== 'approved' || fam?.syncDeviceId !== session.deviceId || hub.isActiveHub()) {
          return { t: 'error', code: 'not-allowed' };
        }
        return { t: 'handover', state: hub.exportHubState() };
      }
      default:
        return { t: 'error', code: 'unknown-request' };
    }
  }

  private pushChanged() {
    for (const s of this.sessions) if (s.ready && this.statusOf(s.deviceKey) === 'approved') s.channel.send({ push: 'changed' } satisfies HubMessage);
  }
}
