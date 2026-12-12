// TCP on the home network for Node: the Windows sync-device program, and tests.
// Each message is sent as a 4-byte length and then the bytes. Node only.
import * as net from 'node:net';
import type { Connection, Dialer, Listener } from '../../core/net/transport.ts';

/** Messages larger than this end the connection (a whole family's first sync is far smaller). */
const MAX_MESSAGE = 32 * 1024 * 1024;

function wrap(socket: net.Socket): Connection {
  const messageHandlers = new Set<(d: Uint8Array) => void>();
  const closeHandlers = new Set<() => void>();
  let buffer = Buffer.alloc(0);
  socket.setNoDelay(true);
  socket.on('data', (chunk: Buffer) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 4) {
      const len = buffer.readUInt32BE(0);
      if (len > MAX_MESSAGE) return void socket.destroy();
      if (buffer.length < 4 + len) break;
      const msg = new Uint8Array(buffer.subarray(4, 4 + len));
      buffer = buffer.subarray(4 + len);
      for (const h of [...messageHandlers]) h(msg);
    }
  });
  socket.on('close', () => {
    for (const h of [...closeHandlers]) h();
  });
  socket.on('error', () => socket.destroy());
  return {
    send(data) {
      if (socket.destroyed) return;
      const header = Buffer.alloc(4);
      header.writeUInt32BE(data.length, 0);
      socket.write(Buffer.concat([header, Buffer.from(data)]));
    },
    onMessage(h) {
      messageHandlers.add(h);
      return () => void messageHandlers.delete(h);
    },
    onClose(h) {
      closeHandlers.add(h);
      return () => void closeHandlers.delete(h);
    },
    close: () => void socket.end(),
  };
}

export const tcpDialer: Dialer = {
  connect(address) {
    const i = address.lastIndexOf(':');
    const host = address.slice(0, i);
    const port = Number(address.slice(i + 1));
    return new Promise((resolve, reject) => {
      const socket = net.connect({ host, port }, () => {
        socket.off('error', reject);
        resolve(wrap(socket));
      });
      socket.once('error', reject);
    });
  },
};

/** Listens on the home network. Port 0 picks a free port. */
export function listenTcp(port = 0, host = '0.0.0.0'): Promise<Listener> {
  return new Promise((resolve, reject) => {
    let handler: (c: Connection) => void = () => {};
    const sockets = new Set<net.Socket>();
    const server = net.createServer((socket) => {
      sockets.add(socket);
      socket.on('close', () => sockets.delete(socket));
      handler(wrap(socket));
    });
    server.once('error', reject);
    server.listen(port, host, () => {
      const addr = server.address() as net.AddressInfo;
      resolve({
        onConnection: (h) => void (handler = h),
        address: () => `${host === '0.0.0.0' ? '127.0.0.1' : host}:${addr.port}`,
        close: () =>
          new Promise<void>((r) => {
            for (const s of sockets) s.destroy();
            server.close(() => r());
          }),
      });
    });
  });
}
