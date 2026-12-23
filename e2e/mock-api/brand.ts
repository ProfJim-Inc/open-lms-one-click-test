// The organisation's theme, logo and background picture. Each signed-in test keeps its own.
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { BROKEN_REQUEST_ID, PEOPLE } from './personas.ts';

interface Picture {
  version: string;
  contentType: string;
  data: string;
}

interface Kept {
  look: object | null;
  logo: Picture | null;
  background: Picture | null;
}
type Part = keyof Kept;

const kept = new Map<string, Kept>();
const PATH = /^\/(me|admin)\/brand(?:\/(look|logo|background))?$/;

export const isBrandPath = (path: string): boolean => PATH.test(path);

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json', 'x-request-id': BROKEN_REQUEST_ID });
  res.end(JSON.stringify(body));
}

const refuse = (res: ServerResponse, status: number, code: string) =>
  send(res, status, { error: { code, message: `mock ${code}`, requestId: BROKEN_REQUEST_ID } });

async function bodyOf(req: IncomingMessage): Promise<object> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString()) as object;
}

const brandOf = (token: string): Kept =>
  kept.get(token) ?? { look: null, logo: null, background: null };

function sendBrand(res: ServerResponse, token: string): void {
  const { look, logo, background } = brandOf(token);
  const version = (picture: Picture | null) => picture && { version: picture.version };
  send(res, 200, { look, logo: version(logo), background: version(background) });
}

async function change(
  req: IncomingMessage,
  res: ServerResponse,
  token: string,
  part: Part,
): Promise<void> {
  const body = req.method === 'PUT' ? await bodyOf(req) : null;
  const value = body && part !== 'look' ? { version: randomUUID(), ...body } : body;
  kept.set(token, { ...brandOf(token), [part]: value });
  sendBrand(res, token);
}

function personOf(token: string): { permissions: readonly string[] } | null {
  const key = token.replace(/~.*$/, '');
  return Object.hasOwn(PEOPLE, key) ? PEOPLE[key as keyof typeof PEOPLE] : null;
}

function sendPicture(res: ServerResponse, own: object | null): void {
  if (own) {
    send(res, 200, own);
  } else {
    refuse(res, 404, 'not_found');
  }
}

export async function answerBrand(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '';
  const person = personOf(token);
  const [, who, part] = PATH.exec(url.pathname) ?? [];
  if (!person) {
    refuse(res, 401, 'unauthenticated');
  } else if (part === undefined) {
    sendBrand(res, token);
  } else if (who === 'admin') {
    const allowed = person.permissions.includes('org.manage');
    await (allowed ? change(req, res, token, part as Part) : refuse(res, 403, 'forbidden'));
  } else {
    sendPicture(res, brandOf(token)[part as Part]);
  }
}
