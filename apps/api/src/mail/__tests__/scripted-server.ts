import { createServer, type AddressInfo, type Socket } from 'node:net';

/** What a mail server that misbehaves does with each connection it accepts. */
export type Script = (socket: Socket) => void;

export interface ScriptedServer {
  port: number;
  /** Every connection accepted so far. */
  accepted: () => number;
  /** The connections still open. */
  open: () => number;
  close: () => Promise<void>;
}

const GREETING = '220 lms.test ESMTP\r\n';

/** Accepts and never says a word. */
export const neverGreets: Script = () => undefined;

/** Hangs up as soon as it has accepted. */
export const dropsAtOnce: Script = (socket) => socket.destroy();

/** Greets, then hangs up at the first thing it is told. */
export const dropsAfterGreeting: Script = (socket) => {
  socket.write(GREETING);
  socket.once('data', () => socket.destroy());
};

/** Takes the whole message and never says whether it arrived. */
export const stallsAfterData: Script = (socket) => {
  let inBody = false;
  socket.write(GREETING);
  socket.on('data', (chunk) => {
    for (const line of inBody ? [] : chunk.toString().split('\r\n').filter(Boolean)) {
      inBody = /^DATA/i.test(line);
      socket.write(inBody ? '354 Go ahead\r\n' : '250 lms.test\r\n');
    }
  });
};

/** A server on any free port of this machine that follows `script` and speaks no real SMTP. */
export async function startScripted(script: Script): Promise<ScriptedServer> {
  const sockets = new Set<Socket>();
  let accepted = 0;
  const server = createServer((socket) => {
    accepted += 1;
    sockets.add(socket);
    // The client hanging up first is what these tests are about.
    socket.on('error', () => undefined);
    socket.on('close', () => sockets.delete(socket));
    script(socket);
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  return {
    port: (server.address() as AddressInfo).port,
    accepted: () => accepted,
    open: () => sockets.size,
    close: () =>
      new Promise((resolve) => {
        sockets.forEach((socket) => socket.destroy());
        server.close(() => resolve());
      }),
  };
}
