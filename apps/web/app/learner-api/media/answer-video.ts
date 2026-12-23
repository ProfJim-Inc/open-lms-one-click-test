import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream } from 'node:stream/web';
import { sendVideo, type VideoSource } from './send-video';

const READS = new Set(['GET', 'HEAD']);
const NOT_ALLOWED = 405;
const ANSWER_LISTENERS = 30;

function rangeOf(req: IncomingMessage): Headers {
  const headers = new Headers();
  for (const name of ['range', 'if-range']) {
    const value = req.headers[name];
    if (typeof value === 'string') {
      headers.set(name, value);
    }
  }
  return headers;
}

/**
 * Answers a player over the plain Node response. A route handler cannot do it: Next drops the
 * length of the answer there, and Safari on an iPhone may not play a part without one.
 */
export async function answerVideo(
  req: IncomingMessage,
  res: ServerResponse,
  token: string,
  source?: VideoSource,
): Promise<void> {
  const method = req.method ?? '';
  if (!READS.has(method)) {
    res.writeHead(NOT_ALLOWED, { allow: 'GET, HEAD' }).end();
    return;
  }
  // Next and the pipeline below listen to one answer more than ten times: no leak, no warning.
  res.setMaxListeners(ANSWER_LISTENERS);
  const left = new AbortController();
  res.once('close', () => left.abort());
  const asked = { method, headers: rangeOf(req), signal: left.signal };
  const answer = await sendVideo(asked, token, source);
  res.writeHead(answer.status, Object.fromEntries(answer.headers));
  if (answer.body === null) {
    res.end();
    return;
  }
  try {
    await pipeline(Readable.fromWeb(answer.body as ReadableStream), res);
  } catch {
    // The learner left or moved in the video, or the API stopped: the player asks again.
  }
}
