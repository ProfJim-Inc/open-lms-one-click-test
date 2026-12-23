// The organisation's coach, as its admins set it. Each signed-in test keeps its own.
import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AiCoach, AiCoachBody, AiCoachPicture, PictureBody } from '@open-lms/contracts';
import { BROKEN_REQUEST_ID, PEOPLE } from './personas.ts';

interface Kept {
  values: AiCoachBody;
  picture: AiCoachPicture | null;
}

const UNCHANGED: Kept = { values: { isOn: true, name: null, url: null }, picture: null };
const kept = new Map<string, Kept>();
const PATH = /^\/(me|admin)\/ai-coach(\/picture)?$/;

export const isAiCoachPath = (path: string): boolean => PATH.test(path);

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json', 'x-request-id': BROKEN_REQUEST_ID });
  res.end(JSON.stringify(body));
}

const refuse = (res: ServerResponse, status: number, code: string): void =>
  send(res, status, { error: { code, message: `mock ${code}`, requestId: BROKEN_REQUEST_ID } });

async function bodyOf(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString() || 'null') as unknown;
}

const coachOf = (token: string): Kept => kept.get(token) ?? UNCHANGED;

function sendCoach(res: ServerResponse, token: string): void {
  const { values, picture } = coachOf(token);
  const body: AiCoach = { ...values, picture: picture && { version: picture.version } };
  send(res, 200, body);
}

async function change(req: IncomingMessage, token: string, isPicture: boolean): Promise<void> {
  const body = await bodyOf(req);
  const now = coachOf(token);
  const picture = body === null ? null : { ...(body as PictureBody), version: randomUUID() };
  kept.set(token, isPicture ? { ...now, picture } : { ...now, values: body as AiCoachBody });
}

function permissionsOf(token: string): readonly string[] | null {
  const key = token.replace(/~.*$/, '');
  return Object.hasOwn(PEOPLE, key) ? PEOPLE[key as keyof typeof PEOPLE].permissions : null;
}

export async function answerAiCoach(
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
): Promise<void> {
  const token = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '';
  const permissions = permissionsOf(token);
  const [, who, part] = PATH.exec(url.pathname) ?? [];
  if (permissions === null) {
    refuse(res, 401, 'unauthenticated');
  } else if (who === 'admin') {
    if (!permissions.includes('org.manage')) {
      refuse(res, 403, 'forbidden');
      return;
    }
    await change(req, token, part !== undefined);
    sendCoach(res, token);
  } else if (part === undefined) {
    sendCoach(res, token);
  } else {
    const { picture } = coachOf(token);
    if (picture) {
      send(res, 200, picture);
    } else {
      refuse(res, 404, 'not_found');
    }
  }
}
