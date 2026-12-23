import { type AddressInfo } from 'node:net';
import { SMTPServer, type SMTPServerOptions } from 'smtp-server';

export interface CaughtMail {
  /** Who the server was told to deliver to, which is what decides where a mail goes. */
  recipients: string[];
  sender: string;
  subject: string;
  /** Each part by its type, decoded: `text/plain`, `text/html`. */
  parts: Record<string, string>;
}

export interface Catcher {
  port: number;
  mails: CaughtMail[];
  close: () => Promise<void>;
}

const unfolded = (headers: string): string => headers.replace(/\r\n[ \t]+/g, ' ');
const headerOf = (headers: string, name: string): string =>
  new RegExp(`^${name}:\\s*(.*)$`, 'im').exec(unfolded(headers))?.[1].trim() ?? '';

function decoded(body: string, encoding: string): string {
  if (/base64/i.test(encoding)) {
    return Buffer.from(body, 'base64').toString('utf8');
  }
  if (!/quoted-printable/i.test(encoding)) {
    return body;
  }
  const bytes = body
    .replace(/=\r\n/g, '')
    .replace(/=([0-9A-F]{2})/g, (_all, hex: string) =>
      String.fromCharCode(Number.parseInt(hex, 16)),
    );
  return Buffer.from(bytes, 'latin1').toString('utf8');
}

const split = (entity: string): [headers: string, body: string] => {
  const at = entity.indexOf('\r\n\r\n');
  return [entity.slice(0, at), entity.slice(at + 4)];
};

function partsOf(headers: string, body: string): Record<string, string> {
  const boundary = /boundary="?([^";\r\n]+)"?/i.exec(unfolded(headers))?.[1];
  if (!boundary) {
    const type = headerOf(headers, 'Content-Type').split(';')[0];
    return { [type]: decoded(body, headerOf(headers, 'Content-Transfer-Encoding')).trimEnd() };
  }
  const parts: Record<string, string> = {};
  for (const piece of body.split(`--${boundary}`).slice(1, -1)) {
    Object.assign(parts, partsOf(...split(piece.replace(/^\r\n/, ''))));
  }
  return parts;
}

async function read(stream: AsyncIterable<Buffer>): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

/**
 * A mail server on this machine that keeps what it is sent and delivers nothing. Port 0 asks for
 * any free port, so files that run at the same moment do not meet.
 */
export async function startCatcher(port = 0, options: SMTPServerOptions = {}): Promise<Catcher> {
  const mails: CaughtMail[] = [];
  const server = new SMTPServer({
    authOptional: true,
    disabledCommands: ['STARTTLS'],
    logger: false,
    onData(stream, session, done) {
      read(stream)
        .then((raw) => {
          const [headers, body] = split(raw);
          mails.push({
            recipients: session.envelope.rcptTo.map((to) => to.address),
            sender: session.envelope.mailFrom ? session.envelope.mailFrom.address : '',
            subject: headerOf(headers, 'Subject'),
            parts: partsOf(headers, body),
          });
          done();
        })
        .catch(done);
    },
    ...options,
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  return {
    port: (server.server.address() as AddressInfo).port,
    mails,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
