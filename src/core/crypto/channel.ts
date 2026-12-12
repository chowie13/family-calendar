// The encrypted, authenticated channel every sync connection runs over.
//
// Handshake (a small signed Diffie-Hellman exchange):
//   device → hub: its signing key, a fresh X25519 key, and a signature over it.
//   hub → device: its signing key, a fresh X25519 key, and a signature over everything so far.
// Both derive two session keys (one per direction) with HKDF-SHA256 from the X25519 secret.
// Every message after that is sealed with XChaCha20-Poly1305 and a counter nonce, so it can't be
// read, changed, replayed or reordered. Fresh keys per connection: old traffic stays safe even if a
// device's long-term key leaks later.
//
// The hub only talks sync with devices a parent approved; a device only accepts the hub key it was
// paired with. A stranger on the same Wi-Fi can neither read nor join.
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, bytesToUtf8, concatBytes, equalBytes, hexToBytes, utf8ToBytes } from '@noble/ciphers/utils.js';
import type { Random } from '../platform.ts';
import type { Connection } from '../net/transport.ts';
import { sign, verify, type DeviceIdentity } from './keys.ts';

export class ChannelError extends Error {}

const HELLO_LABEL = utf8ToBytes('fc-hello-v1');
const WELCOME_LABEL = utf8ToBytes('fc-welcome-v1');
const SESSION_INFO = utf8ToBytes('fc-session-v1');
const REVOKED_LABEL = utf8ToBytes('fc-revoked-v1');

interface Hello {
  t: 'hello';
  v: 1;
  pub: string;
  eph: string;
  sig: string;
}
interface Welcome {
  t: 'welcome';
  pub: string;
  eph: string;
  status: PeerStatus;
  sig: string;
}
/** Sent instead of a welcome to a removed device, signed by the hub so it can't be faked. */
export interface RevokedNotice {
  t: 'revoked';
  deviceKey: string;
  at: number;
  sig: string;
}

export type PeerStatus = 'approved' | 'unknown';

const encodeJson = (v: unknown) => utf8ToBytes(JSON.stringify(v));
const decodeJson = <T>(b: Uint8Array) => JSON.parse(bytesToUtf8(b)) as T;

function transcript(hello: Hello, hubPub: string, hubEph: string, status: PeerStatus): Uint8Array {
  return sha256(concatBytes(hexToBytes(hello.pub), hexToBytes(hello.eph), hexToBytes(hubPub), hexToBytes(hubEph), utf8ToBytes(status)));
}

function revokedMessage(deviceKey: string, at: number) {
  return concatBytes(REVOKED_LABEL, hexToBytes(deviceKey), utf8ToBytes(String(at)));
}

/** A signed "you were removed" notice for a device, so it erases its data (and can't be tricked into it by anyone else). */
export function makeRevokedNotice(identity: DeviceIdentity, deviceKey: Uint8Array, at: number): RevokedNotice {
  const key = bytesToHex(deviceKey);
  return { t: 'revoked', deviceKey: key, at, sig: bytesToHex(sign(identity, revokedMessage(key, at))) };
}

export function verifyRevokedNotice(notice: RevokedNotice, hubPublicKey: Uint8Array, deviceKey: Uint8Array): boolean {
  return (
    notice.deviceKey === bytesToHex(deviceKey) &&
    verify(hubPublicKey, revokedMessage(notice.deviceKey, notice.at), hexToBytes(notice.sig))
  );
}

/** Waits for the next frame on a connection. */
function nextFrame(conn: Connection, timeoutMs: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => (stop(), reject(new ChannelError('timeout'))), timeoutMs);
    const offMsg = conn.onMessage((data) => (stop(), resolve(data)));
    const offClose = conn.onClose(() => (stop(), reject(new ChannelError('closed'))));
    function stop() {
      clearTimeout(timer);
      offMsg();
      offClose();
    }
  });
}

/** One direction's sealing state. */
class Sealer {
  private counter = 0;
  private key: Uint8Array;
  constructor(key: Uint8Array) {
    this.key = key;
  }
  private nonce(): Uint8Array {
    const n = new Uint8Array(24);
    let c = this.counter++;
    for (let i = 23; i >= 16; i--) {
      n[i] = c % 256;
      c = Math.floor(c / 256);
    }
    return n;
  }
  seal(plain: Uint8Array): Uint8Array {
    return xchacha20poly1305(this.key, this.nonce()).encrypt(plain);
  }
  open(sealed: Uint8Array): Uint8Array {
    try {
      return xchacha20poly1305(this.key, this.nonce()).decrypt(sealed);
    } catch {
      throw new ChannelError('bad-message');
    }
  }
}

/** An open, encrypted channel. Messages are JSON values. */
export class SecureChannel {
  readonly peerKey: Uint8Array;
  readonly peerStatus: PeerStatus;
  private conn: Connection;
  private out: Sealer;
  private inn: Sealer;
  private handlers = new Set<(msg: unknown) => void>();

  constructor(conn: Connection, peerKey: Uint8Array, peerStatus: PeerStatus, sendKey: Uint8Array, receiveKey: Uint8Array) {
    this.conn = conn;
    this.peerKey = peerKey;
    this.peerStatus = peerStatus;
    this.out = new Sealer(sendKey);
    this.inn = new Sealer(receiveKey);
    conn.onMessage((data) => {
      let msg: unknown;
      try {
        msg = decodeJson(this.inn.open(data));
      } catch {
        // Anything that fails to decrypt ends the connection.
        conn.close();
        return;
      }
      for (const h of this.handlers) h(msg);
    });
  }

  send(msg: unknown) {
    this.conn.send(this.out.seal(encodeJson(msg)));
  }

  onMessage(handler: (msg: unknown) => void): () => void {
    this.handlers.add(handler);
    return () => void this.handlers.delete(handler);
  }

  onClose(handler: () => void): () => void {
    return this.conn.onClose(handler);
  }

  close() {
    this.conn.close();
  }
}

function sessionKeys(ephSecret: Uint8Array, peerEph: Uint8Array, th: Uint8Array) {
  const shared = x25519.getSharedSecret(ephSecret, peerEph);
  const okm = hkdf(sha256, shared, th, SESSION_INFO, 64);
  return { deviceToHub: okm.slice(0, 32), hubToDevice: okm.slice(32, 64) };
}

export type ClientResult =
  | { kind: 'open'; channel: SecureChannel; hubKey: Uint8Array }
  | { kind: 'revoked'; notice: RevokedNotice; hubKey: Uint8Array | null };

/**
 * The device side. `expectedHubKey` is the paired hub's key; null only when first asking to join
 * (the verification code then protects against a fake hub).
 */
export async function clientHandshake(
  conn: Connection,
  identity: DeviceIdentity,
  expectedHubKey: Uint8Array | null,
  random: Random,
  timeoutMs = 10_000,
): Promise<ClientResult> {
  const ephSecret = random.bytes(32);
  const ephPub = x25519.getPublicKey(ephSecret);
  const hello: Hello = {
    t: 'hello',
    v: 1,
    pub: bytesToHex(identity.publicKey),
    eph: bytesToHex(ephPub),
    sig: bytesToHex(sign(identity, concatBytes(HELLO_LABEL, ephPub))),
  };
  const reply = nextFrame(conn, timeoutMs);
  conn.send(encodeJson(hello));
  const msg = decodeJson<Welcome | RevokedNotice>(await reply);

  if (msg.t === 'revoked') {
    if (expectedHubKey && verifyRevokedNotice(msg, expectedHubKey, identity.publicKey)) {
      return { kind: 'revoked', notice: msg, hubKey: expectedHubKey };
    }
    conn.close();
    throw new ChannelError('unverified-revoke');
  }
  if (msg.t !== 'welcome') throw new ChannelError('bad-handshake');
  const hubKey = hexToBytes(msg.pub);
  if (expectedHubKey && !equalBytes(hubKey, expectedHubKey)) {
    conn.close();
    throw new ChannelError('wrong-hub');
  }
  const th = transcript(hello, msg.pub, msg.eph, msg.status);
  if (!verify(hubKey, concatBytes(WELCOME_LABEL, th), hexToBytes(msg.sig))) {
    conn.close();
    throw new ChannelError('bad-hub-signature');
  }
  const keys = sessionKeys(ephSecret, hexToBytes(msg.eph), th);
  return { kind: 'open', channel: new SecureChannel(conn, hubKey, msg.status, keys.deviceToHub, keys.hubToDevice), hubKey };
}

/**
 * The hub side. `statusOf` says whether a device key is approved, unknown (may only ask to join),
 * or removed (gets a signed notice and is disconnected). Returns null for a removed device.
 */
export async function hubHandshake(
  conn: Connection,
  identity: DeviceIdentity,
  statusOf: (deviceKey: Uint8Array) => PeerStatus | 'revoked',
  random: Random,
  now: () => number,
  timeoutMs = 10_000,
): Promise<SecureChannel | null> {
  const hello = decodeJson<Hello>(await nextFrame(conn, timeoutMs));
  if (hello.t !== 'hello' || hello.v !== 1) throw new ChannelError('bad-handshake');
  const deviceKey = hexToBytes(hello.pub);
  const deviceEph = hexToBytes(hello.eph);
  if (!verify(deviceKey, concatBytes(HELLO_LABEL, deviceEph), hexToBytes(hello.sig))) {
    conn.close();
    throw new ChannelError('bad-device-signature');
  }
  const status = statusOf(deviceKey);
  if (status === 'revoked') {
    conn.send(encodeJson(makeRevokedNotice(identity, deviceKey, now())));
    conn.close();
    return null;
  }
  const ephSecret = random.bytes(32);
  const ephPub = bytesToHex(x25519.getPublicKey(ephSecret));
  const hubPub = bytesToHex(identity.publicKey);
  const th = transcript(hello, hubPub, ephPub, status);
  const welcome: Welcome = { t: 'welcome', pub: hubPub, eph: ephPub, status, sig: bytesToHex(sign(identity, concatBytes(WELCOME_LABEL, th))) };
  const keys = sessionKeys(ephSecret, deviceEph, th);
  // Set up the channel before replying, so the device's first message is never missed.
  const channel = new SecureChannel(conn, deviceKey, status, keys.hubToDevice, keys.deviceToHub);
  conn.send(encodeJson(welcome));
  return channel;
}
