import { PassThrough } from 'node:stream';
import { text } from 'node:stream/consumers';
import { type Request } from 'express';
import { expect, it } from 'vitest';
import { rawBodyOf } from '../raw-body.js';

/** A request as Node hands it over; `complete` says whether its whole body arrived. */
function requestWith(headers: Record<string, string> = {}, complete = false) {
  const req = new PassThrough();
  const extra = { complete, get: (name: string) => headers[name] };
  return Object.assign(req, extra) as unknown as Request & PassThrough;
}

it('says how long the body is said to be, and nothing for a length that is not a number', () => {
  expect(rawBodyOf(requestWith({ 'content-length': '12' })).length).toBe(12);
  expect(rawBodyOf(requestWith({ 'content-length': '12x' })).length).toBeUndefined();
  expect(rawBodyOf(requestWith()).length).toBeUndefined();
});

it('gives the body as it arrives', async () => {
  const req = requestWith({}, true);
  const body = text(rawBodyOf(req).open());
  req.end('hello');
  expect(await body).toBe('hello');
});

it('fails when the sender leaves half way, or had left before it was opened', async () => {
  const leaving = requestWith();
  const half = text(rawBodyOf(leaving).open());
  leaving.write('hel');
  leaving.destroy();
  await expect(half).rejects.toThrow('closed before the whole body');

  const gone = requestWith();
  gone.destroy();
  await new Promise((resolve) => gone.once('close', resolve));
  await expect(text(rawBodyOf(gone).open())).rejects.toThrow('closed before the whole body');
});
