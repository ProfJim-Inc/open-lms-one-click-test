import 'server-only';
import { request as plainRequest, type IncomingMessage } from 'node:http';
import { request as secureRequest } from 'node:https';
import { Readable } from 'node:stream';
import { text } from 'node:stream/consumers';
import type { ReadableStream as NodeStream } from 'node:stream/web';

export interface StreamedPut {
  url: string;
  method: 'PUT' | 'POST';
  headers: Readonly<Record<string, string>>;
  body: ReadableStream<Uint8Array>;
  signal: AbortSignal;
}

const REQUEST_ID = 'x-request-id';
const BAD_GATEWAY = 502;

function answerOf(answer: IncomingMessage, said: string): Response {
  const headers = new Headers();
  const id = answer.headers[REQUEST_ID];
  if (id !== undefined) {
    headers.set(REQUEST_ID, String(id));
  }
  return new Response(said || null, { status: answer.statusCode ?? BAD_GATEWAY, headers });
}

/**
 * Sends a body on as it arrives, without keeping it. Not `fetch`: that cancels the rest of the
 * body when the answer comes early, and the browser then never hears why it was refused.
 */
export function putStream({ url, method, headers, body, signal }: StreamedPut): Promise<Response> {
  return new Promise((resolve, reject) => {
    const from = Readable.fromWeb(body as NodeStream<Uint8Array>);
    const send = url.startsWith('https:') ? secureRequest : plainRequest;
    const call = send(url, { method, headers, signal }, (answer) => {
      // What is left of a refused body is read and thrown away.
      from.unpipe(call);
      from.resume();
      text(answer)
        .then((said) => answerOf(answer, said))
        .then(resolve, reject);
    });
    call.on('error', (error) => {
      from.destroy();
      reject(error);
    });
    from.on('error', (error) => call.destroy(error));
    from.pipe(call);
  });
}
