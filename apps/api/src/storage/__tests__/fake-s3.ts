import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { type AddressInfo } from 'node:net';

interface Held {
  bytes: Buffer;
  contentType: string;
}

export interface FakeS3 {
  endpoint: string;
  objects: Map<string, Held>;
  /** Whether each request carried an Authorization header, in order. */
  signed: boolean[];
  /** Keys the store fails to remove. */
  stuck: Set<string>;
  /** Keys the store says it removed, and still lists. */
  ghosts: Set<string>;
  /** Ends the connection with each answer, as some stores do. */
  hangsUp: boolean;
  /** Refuses new objects with this status, as a store without room does with 500. */
  refuses?: number;
  close(): Promise<void>;
}

const PAGE = 2;
const xml = (body: string) => `<?xml version="1.0" encoding="UTF-8"?>${body}`;

async function bodyOf(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

function listing(objects: Map<string, Held>, url: URL): string {
  const prefix = url.searchParams.get('prefix') ?? '';
  const keys = [...objects.keys()].filter((key) => key.startsWith(prefix)).sort();
  const start = Number(url.searchParams.get('continuation-token') ?? 0);
  const truncated = start + PAGE < keys.length;
  const contents = keys
    .slice(start, start + PAGE)
    .map((key) => `<Contents><Key>${key}</Key></Contents>`)
    .join('');
  const next = truncated ? `<NextContinuationToken>${start + PAGE}</NextContinuationToken>` : '';
  return xml(
    `<ListBucketResult><IsTruncated>${truncated}</IsTruncated>${contents}${next}</ListBucketResult>`,
  );
}

function fail(res: ServerResponse, status: number, code: string): void {
  res.writeHead(status, { 'Content-Type': 'application/xml' });
  res.end(xml(`<Error><Code>${code}</Code><Message>${code}</Message></Error>`));
}

function serveObject(held: Held | undefined, range: string | undefined, res: ServerResponse) {
  if (!held) {
    fail(res, 404, 'NoSuchKey');
    return;
  }
  const total = held.bytes.length;
  const match = range ? /^bytes=(\d+)-(\d+)$/.exec(range) : null;
  if (!match) {
    res.writeHead(200, { 'Content-Type': held.contentType, 'Content-Length': total });
    res.end(held.bytes);
    return;
  }
  const start = Number(match[1]);
  if (start >= total) {
    fail(res, 416, 'InvalidRange');
    return;
  }
  const end = Math.min(Number(match[2]), total - 1);
  res.writeHead(206, {
    'Content-Type': held.contentType,
    'Content-Length': end - start + 1,
    'Content-Range': `bytes ${start}-${end}/${total}`,
  });
  res.end(held.bytes.subarray(start, end + 1));
}

/** Just enough of S3, path style, for the store's calls. */
export async function fakeS3(bucket: string): Promise<FakeS3> {
  const objects = new Map<string, Held>();
  const signed: boolean[] = [];
  const stuck = new Set<string>();
  const ghosts = new Set<string>();
  const fake: FakeS3 = {
    endpoint: '',
    objects,
    signed,
    stuck,
    ghosts,
    hangsUp: false,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
  const answer = async (req: IncomingMessage, res: ServerResponse) => {
    if (fake.hangsUp) {
      res.setHeader('Connection', 'close');
    }
    signed.push(req.headers.authorization !== undefined);
    const url = new URL(req.url ?? '/', 'http://fake');
    const key = decodeURIComponent(url.pathname.slice(`/${bucket}/`.length));
    const body = await bodyOf(req);
    if (req.method === 'PUT' && fake.refuses) {
      fail(res, fake.refuses, 'InternalError');
    } else if (req.method === 'PUT') {
      objects.set(key, { bytes: body, contentType: req.headers['content-type'] ?? '' });
      res.writeHead(200, { ETag: '"e"' }).end();
    } else if (req.method === 'POST' && url.searchParams.has('delete')) {
      const names = [...body.toString().matchAll(/<Key>([^<]*)<\/Key>/g)].map(([, name]) => name);
      names
        .filter((name) => !stuck.has(name) && !ghosts.has(name))
        .forEach((name) => objects.delete(name));
      const errors = names
        .filter((name) => stuck.has(name))
        .map((name) => `<Error><Key>${name}</Key><Code>AccessDenied</Code></Error>`);
      res.writeHead(200).end(xml(`<DeleteResult>${errors.join('')}</DeleteResult>`));
    } else if (url.searchParams.get('list-type') === '2') {
      res.writeHead(200, { 'Content-Type': 'application/xml' }).end(listing(objects, url));
    } else {
      serveObject(objects.get(key), req.headers.range, res);
    }
  };
  const server = createServer((req, res) => {
    // A request called off half way has nobody left to answer.
    answer(req, res).catch(() => res.destroy());
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  fake.endpoint = `http://127.0.0.1:${port}`;
  return fake;
}
