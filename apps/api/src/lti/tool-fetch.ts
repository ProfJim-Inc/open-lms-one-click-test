import { request as requestHttp, type IncomingMessage } from 'node:http';
import { request as requestHttps } from 'node:https';
import { isIP } from 'node:net';
import { Readable } from 'node:stream';
import { AddressNotAllowed, checkedLookup, mayCall, type AddressRules } from './tool-address.js';

export type Fetch = typeof fetch;

const NO_BODY = new Set([204, 205, 304]);

function answerOf(message: IncomingMessage): Response {
  const status = message.statusCode ?? 0;
  if (NO_BODY.has(status)) {
    message.resume();
    return new Response(null, { status });
  }
  return new Response(Readable.toWeb(message) as ReadableStream, { status });
}

/**
 * `fetch` for an address an admin typed in. Node's own takes no lookup, so it could not keep a
 * name from leading to this server. It only reads, and never follows a redirect: the answer that
 * asks for one is handed back.
 */
export function toolFetch(rules: AddressRules): Fetch {
  const lookup = checkedLookup(rules);
  return (input, init = {}) => {
    const url = new URL(input instanceof Request ? input.url : input);
    const host = url.hostname.replace(/^\[|\]$/g, '');
    // An address written as numbers is never looked up.
    if (isIP(host) && !mayCall(host, rules)) {
      return Promise.reject(new AddressNotAllowed());
    }
    const send = url.protocol === 'https:' ? requestHttps : requestHttp;
    const headers = {
      ...Object.fromEntries(new Headers(init.headers)),
      // Unlike fetch, node:http does not unpack a compressed answer.
      'accept-encoding': 'identity',
    };
    return new Promise((resolve, reject) => {
      send(url, { headers, lookup, signal: init.signal ?? undefined })
        .on('response', (message) => {
          // A status such as 999 is no answer a Response can hold. Thrown from a listener it would
          // end the whole process, so here it only fails this call.
          try {
            resolve(answerOf(message));
          } catch (error) {
            message.destroy();
            reject(error);
          }
        })
        .on('error', reject)
        // An answer that asks to change the protocol is closed with neither of the two above.
        .on('close', () => reject(new Error('the tool closed the connection without an answer')))
        .end();
    });
  };
}
