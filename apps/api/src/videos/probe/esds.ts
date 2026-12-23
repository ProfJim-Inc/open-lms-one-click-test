const ES_DESCRIPTOR = 0x03;
const DECODER_CONFIG = 0x04;

/** A descriptor: its tag, and where its body starts and ends (sizes are 1 to 4 bytes of 7 bits). */
function descriptorAt(bytes: Buffer, at: number) {
  const tag = bytes[at];
  let size = 0;
  let next = at + 1;
  for (let i = 0; i < 4 && next < bytes.length; i += 1) {
    const part = bytes[next];
    next += 1;
    size = size * 128 + (part & 0x7f);
    if ((part & 0x80) === 0) {
      break;
    }
  }
  return { tag, start: next, end: Math.min(next + size, bytes.length) };
}

/** Past an ES descriptor's two bytes of id, its flags, and the fields those say are there. */
function afterFields(esds: Buffer, start: number): number {
  const flags = esds[start + 2];
  let at = start + 3;
  if (flags & 0x80) {
    at += 2;
  }
  if (flags & 0x40) {
    at += 1 + (esds[at] ?? 0);
  }
  if (flags & 0x20) {
    at += 2;
  }
  return at;
}

/**
 * The object type an MP4 audio track is coded with (0x40 is AAC, 0x6b MP3), from the body of
 * its `esds` box after the version and flags. Undefined when the box is not one we can read.
 */
export function audioObjectType(esds: Buffer): number | undefined {
  const es = descriptorAt(esds, 0);
  if (es.tag !== ES_DESCRIPTOR || es.end - es.start < 3) {
    return undefined;
  }
  const at = afterFields(esds, es.start);
  const config = at < es.end ? descriptorAt(esds, at) : undefined;
  return config?.tag === DECODER_CONFIG && config.start < config.end
    ? esds[config.start]
    : undefined;
}
