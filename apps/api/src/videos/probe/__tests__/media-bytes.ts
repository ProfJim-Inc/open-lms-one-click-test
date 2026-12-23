/** Builds small MP4 and WebM files, byte by byte, so each rule can be tried on its own. */
const u32 = (n: number) => {
  const bytes = Buffer.alloc(4);
  bytes.writeUInt32BE(n);
  return bytes;
};
const u64 = (n: number) => {
  const bytes = Buffer.alloc(8);
  bytes.writeBigUInt64BE(BigInt(n));
  return bytes;
};
const zeros = (n: number) => Buffer.alloc(n);

export const box = (type: string, ...parts: Buffer[]): Buffer => {
  const body = Buffer.concat(parts);
  return Buffer.concat([u32(body.length + 8), Buffer.from(type, 'latin1'), body]);
};
/** A box with its size in 64 bits, as large `mdat` boxes have. */
export const largeBox = (type: string, body: Buffer): Buffer =>
  Buffer.concat([u32(1), Buffer.from(type, 'latin1'), u64(body.length + 16), body]);

export const ftyp = (major = 'isom', ...compatible: string[]): Buffer =>
  box('ftyp', Buffer.from(major, 'latin1'), u32(512), Buffer.from(compatible.join(''), 'latin1'));

const track = (handler: string, entry: Buffer): Buffer =>
  box(
    'trak',
    box(
      'mdia',
      box('hdlr', zeros(8), Buffer.from(handler, 'latin1'), zeros(12)),
      box('minf', box('stbl', box('stsd', zeros(4), u32(1), entry))),
    ),
  );

export const h264 = (profile = 100, code = 'avc1'): Buffer =>
  track('vide', box(code, zeros(78), box('avcC', Buffer.from([1, profile, 0, 31]))));
export const pictures = (code: string): Buffer => track('vide', box(code, zeros(78)));

export const aac = (objectType = 0x40): Buffer => {
  const config = Buffer.from([0x04, 1, objectType]);
  const es = Buffer.from([0x03, 3 + config.length, 0, 1, 0]);
  return track('soun', box('mp4a', zeros(28), box('esds', zeros(4), es, config)));
};
export const sound = (code: string): Buffer => track('soun', box(code, zeros(28)));

export const mvhd = (seconds: number, timescale = 1000, version: 0 | 1 = 0): Buffer =>
  version === 0
    ? box('mvhd', zeros(12), u32(timescale), u32(seconds * timescale), zeros(80))
    : box(
        'mvhd',
        Buffer.from([1, 0, 0, 0]),
        zeros(16),
        u32(timescale),
        u64(seconds * timescale),
        zeros(80),
      );
export const mehd = (seconds: number, timescale = 1000): Buffer =>
  box('mvex', box('mehd', zeros(4), u32(seconds * timescale)));

interface Mp4 {
  brand?: Buffer;
  header?: Buffer;
  tracks?: Buffer[];
  moovFirst?: boolean;
  media?: Buffer;
}

export function mp4({
  brand = ftyp(),
  header = mvhd(60),
  tracks,
  moovFirst = true,
  media,
}: Mp4 = {}) {
  const moov = box('moov', header, ...(tracks ?? [h264(), aac()]));
  const mdat = media ?? box('mdat', zeros(64));
  return Buffer.concat(moovFirst ? [brand, moov, mdat] : [brand, mdat, moov]);
}

const id = (n: number) => {
  const bytes = u32(n);
  return bytes.subarray(bytes.findIndex((byte) => byte !== 0));
};
export const element = (n: number, ...parts: Buffer[]): Buffer => {
  const body = Buffer.concat(parts);
  return Buffer.concat([
    id(n),
    Buffer.from([0x10 | (body.length >> 24)]),
    u32(body.length).subarray(1),
    body,
  ]);
};
/** An element that says it runs to the end, as a live recording's segment does. */
export const openElement = (n: number, ...parts: Buffer[]): Buffer =>
  Buffer.concat([id(n), Buffer.from([0x01]), Buffer.alloc(7, 0xff), ...parts]);

const text = (value: string) => Buffer.from(value, 'latin1');
const double = (value: number) => {
  const bytes = Buffer.alloc(8);
  bytes.writeDoubleBE(value);
  return bytes;
};

export const webmTrack = (type: number, codec: string): Buffer =>
  element(0xae, element(0x83, Buffer.from([type])), element(0x86, text(codec)));

interface WebM {
  docType?: string;
  seconds?: number | null;
  tracks?: Buffer[];
  open?: boolean;
}

export function webm({ docType = 'webm', seconds = 60, tracks, open = false }: WebM = {}) {
  const info = element(
    0x1549a966,
    element(0x2ad7b1, u32(1_000_000).subarray(1)),
    ...(seconds === null ? [] : [element(0x4489, double(seconds * 1000))]),
  );
  const all = [
    info,
    element(0x1654ae6b, ...(tracks ?? [webmTrack(1, 'V_VP9'), webmTrack(2, 'A_OPUS')])),
    element(0x1f43b675, zeros(64)),
  ];
  const wrap = open ? openElement : element;
  return Buffer.concat([
    element(0x1a45dfa3, element(0x4282, text(docType))),
    wrap(0x18538067, ...all),
  ]);
}
