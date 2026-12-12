// An in-memory network for tests: messages arrive asynchronously, like on a real network.
import type { Connection, Dialer, Listener } from './transport.ts';

function pair(): [Connection, Connection] {
  const make = () => ({ msg: new Set<(d: Uint8Array) => void>(), close: new Set<() => void>(), closing: false, closed: false });
  const a = make();
  const b = make();
  const end = (self: ReturnType<typeof make>, peer: ReturnType<typeof make>): Connection => ({
    send(data) {
      if (self.closing || self.closed) return;
      const copy = data.slice();
      setTimeout(() => {
        if (!peer.closed) for (const h of [...peer.msg]) h(copy);
      }, 0);
    },
    onMessage(h) {
      self.msg.add(h);
      return () => void self.msg.delete(h);
    },
    onClose(h) {
      self.close.add(h);
      return () => void self.close.delete(h);
    },
    close() {
      if (self.closing || self.closed) return;
      self.closing = true;
      peer.closing = true;
      // Messages already sent arrive first, as on a real connection.
      setTimeout(() => {
        self.closed = true;
        peer.closed = true;
        for (const h of [...self.close]) h();
        for (const h of [...peer.close]) h();
      }, 0);
    },
  });
  return [end(a, b), end(b, a)];
}

export function createMemoryNetwork() {
  const listeners = new Map<string, (c: Connection) => void>();
  return {
    listen(address: string): Listener {
      let handler: (c: Connection) => void = () => {};
      listeners.set(address, (c) => handler(c));
      return {
        onConnection: (h) => void (handler = h),
        address: () => address,
        close: async () => void listeners.delete(address),
      };
    },
    dialer: {
      async connect(address: string) {
        const accept = listeners.get(address);
        if (!accept) throw new Error('connection refused');
        const [client, server] = pair();
        accept(server);
        return client;
      },
    } satisfies Dialer,
  };
}
