// What the mock's courses point at: a silent audio clip the browser's player can play, a page
// that is not a video, plain pages for link courses, and a picture for a course that has its own.
// Nothing here comes from the internet.
import type { IncomingMessage, ServerResponse } from 'node:http';

const SAMPLE_RATE = 8000;
const HEADER_BYTES = 44;
const SILENCE = 128;
const MAX_CLIP_SECONDS = 600;
const RANGE = /^bytes=(\d+)-(\d*)$/;
const clips = new Map<number, Buffer>();
export const PICTURE_PATH = '/__media/picture.svg';
const PICTURE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 16 9"><rect width="16" height="9" fill="#27566b"/>' +
  '<circle cx="12" cy="3" r="1.5" fill="#f2c14e"/><path d="M0 9l5-5 4 3 3-2 4 4z" fill="#3f8f7b"/></svg>';

/** A mono, 8-bit, silent WAV file of the given length. */
function wav(seconds: number): Buffer {
  const samples = seconds * SAMPLE_RATE;
  const file = Buffer.alloc(HEADER_BYTES + samples, SILENCE);
  file.write('RIFF', 0, 'ascii');
  file.writeUInt32LE(HEADER_BYTES - 8 + samples, 4);
  file.write('WAVEfmt ', 8, 'ascii');
  file.writeUInt32LE(16, 16);
  file.writeUInt16LE(1, 20);
  file.writeUInt16LE(1, 22);
  file.writeUInt32LE(SAMPLE_RATE, 24);
  file.writeUInt32LE(SAMPLE_RATE, 28);
  file.writeUInt16LE(1, 32);
  file.writeUInt16LE(8, 34);
  file.write('data', 36, 'ascii');
  file.writeUInt32LE(samples, 40);
  return file;
}

function clipOf(seconds: number): Buffer {
  const known = clips.get(seconds) ?? wav(seconds);
  clips.set(seconds, known);
  return known;
}

// The player asks for parts of the file when the learner seeks, so ranges must work.
export function sendFile(
  req: IncomingMessage,
  res: ServerResponse,
  file: Buffer,
  type: string,
): void {
  const head = {
    'content-type': type,
    'accept-ranges': 'bytes',
    'cache-control': 'no-store',
  };
  const range = RANGE.exec(req.headers.range ?? '');
  if (!range) {
    res.writeHead(200, { ...head, 'content-length': file.length });
    res.end(file);
    return;
  }
  const first = Number(range[1]);
  const last = Math.min(range[2] ? Number(range[2]) : file.length - 1, file.length - 1);
  if (first > last) {
    res.writeHead(416, { ...head, 'content-range': `bytes */${file.length}` });
    res.end();
    return;
  }
  const part = file.subarray(first, last + 1);
  const contentRange = `bytes ${first}-${last}/${file.length}`;
  res.writeHead(206, { ...head, 'content-range': contentRange, 'content-length': part.length });
  res.end(part);
}

function sendPage(res: ServerResponse, title: string): void {
  const safe = title.replace(/[^\w -]/g, '');
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${safe}</title></head>` +
      `<body><main><h1>${safe}</h1><p>A page outside the LMS, served by the mock API.</p></main></body></html>`,
  );
}

/** Answers the addresses course content points at. False when the address is not one of them. */
export function answerMedia(req: IncomingMessage, res: ServerResponse, url: URL): boolean {
  if (url.pathname === '/__media/clip.wav') {
    const seconds = Number(url.searchParams.get('seconds'));
    const valid = Number.isInteger(seconds) && seconds > 0 && seconds <= MAX_CLIP_SECONDS;
    sendFile(req, res, clipOf(valid ? seconds : 1), 'audio/wav');
    return true;
  }
  if (url.pathname === PICTURE_PATH) {
    res.writeHead(200, { 'content-type': 'image/svg+xml' });
    res.end(PICTURE);
    return true;
  }
  if (url.pathname === '/__media/not-a-video') {
    sendPage(res, 'Not a video');
    return true;
  }
  if (url.pathname.startsWith('/__pages/')) {
    sendPage(res, url.pathname.slice('/__pages/'.length).replaceAll('-', ' '));
    return true;
  }
  return false;
}
