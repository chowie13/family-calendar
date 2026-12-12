// How bytes move between devices. The sync core only needs these small interfaces:
// - Node (Windows sync-device program, tests): TCP on the home network, in src/platform/node/tcp.ts.
// - Tests: an in-memory network, in memoryTransport.ts.
// - Phones and the wall tablet: still to build. It needs a native module for LAN sockets and
//   discovery (see docs/decisions/sync.md, "Built").

/** One connection. Each send arrives as one whole message (the transport keeps message boundaries). */
export interface Connection {
  send(data: Uint8Array): void;
  /** Returns a function that stops listening. */
  onMessage(handler: (data: Uint8Array) => void): () => void;
  onClose(handler: () => void): () => void;
  close(): void;
}

/** Opens connections to the sync device, at an address found by discovery (e.g. "192.168.1.20:47800"). */
export interface Dialer {
  connect(address: string): Promise<Connection>;
}

/** Accepts connections on the sync device. */
export interface Listener {
  onConnection(handler: (conn: Connection) => void): void;
  /** Where devices can reach it. */
  address(): string;
  close(): Promise<void>;
}

/**
 * Finding the sync device on the home Wi-Fi (e.g. DNS-SD / Bonjour). Announces only a random
 * family id and the hub's address, nothing personal, and only on the home network (sync.md).
 */
export interface Discovery {
  advertise(info: HubAdvert): () => void;
  browse(onFound: (info: HubAdvert) => void): () => void;
}

export interface HubAdvert {
  /** The family's random id; empty while the sync device is waiting for its first setup. */
  familyId: string;
  /** First bytes of the hub's public key, so a device can tell which sync device it is. */
  hubKeyPrefix: string;
  address: string;
}
