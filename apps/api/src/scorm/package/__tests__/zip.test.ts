import { crc32 } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { limits, onDisk, refusalOf, validEntries, zipOnDisk } from './packages.js';
import { buildZip, extraField, type ZipEntrySpec } from './zip-builder.js';
import { listZip } from '../zip.js';

const list = async (entries: ZipEntrySpec[], changes = {}) =>
  listZip(await zipOnDisk(entries), limits(changes));
const refused = async (entries: ZipEntrySpec[], changes = {}) => refusalOf(list(entries, changes));
const MIB = 1024 * 1024;

describe('reading a package zip', () => {
  it('lists the files of a plain archive, with their sizes and names as stored', async () => {
    const listing = await list([
      ...validEntries(),
      { name: 'media/', data: '' },
      { name: 'media/clip.mp4', data: 'x'.repeat(10), method: 0 },
    ]);
    expect(listing.files.map((file) => [file.name, file.size])).toEqual([
      ['imsmanifest.xml', expect.any(Number)],
      ['index.html', 32],
      ['js/app.js', 22],
      ['media/clip.mp4', 10],
    ]);
  });

  it('reads UTF-8 names that lack the UTF-8 flag, and old CP437 names', async () => {
    const listing = await list([
      { name: Buffer.from('caf\u00e9/\u5b66\u7fd2.html'), utf8: false, data: 'a' },
      { name: Buffer.from([0x81, 0x2e, 0x74, 0x78, 0x74]), utf8: false, data: 'b' },
    ]);
    expect(listing.files.map((file) => file.name)).toEqual([
      'caf\u00e9/\u5b66\u7fd2.html',
      '\u00fc.txt',
    ]);
  });

  it('leaves out what archivers add on their own', async () => {
    const listing = await list([
      ...validEntries(),
      { name: '__MACOSX/._index.html', data: 'x' },
      { name: 'js/.DS_Store', data: 'x' },
    ]);
    expect(listing.files.map((file) => file.name)).not.toContain('js/.DS_Store');
    expect(listing.files.some((file) => file.name.startsWith('__MACOSX'))).toBe(false);
  });

  it('refuses what is not a zip at all', async () => {
    expect(await refusalOf(listZip(await onDisk(Buffer.from('not a zip')), limits()))).toBe(
      'not_a_zip',
    );
  });

  it('refuses a damaged central directory', async () => {
    const bytes = buildZip(validEntries());
    const start = bytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    bytes.writeUInt32LE(0xdeadbeef, start);
    expect(await refusalOf(listZip(await onDisk(bytes), limits()))).toBe('not_a_zip');
  });

  it('refuses an entry that points at something other than a file', async () => {
    // Zeros, so that every other number read there is one a header could have.
    const pointing = { name: 'x.html', data: Buffer.alloc(200), method: 0, headerAt: 40 };
    expect(await refused([pointing])).toBe('not_a_zip');
  });

  it('refuses a directory said to be at a position no file reaches', async () => {
    const bytes = buildZip(validEntries());
    const end = bytes.length - 22;
    const tail = Buffer.from(bytes.subarray(end));
    tail.writeUInt32LE(0xffffffff, 16);
    const locator = Buffer.alloc(20);
    locator.writeUInt32LE(0x07064b50, 0);
    locator.writeBigUInt64LE(0x7fffffffffffffffn, 8);
    locator.writeUInt32LE(1, 16);
    const lying = await onDisk(Buffer.concat([bytes.subarray(0, end), locator, tail]));
    expect(await refusalOf(listZip(lying, limits()))).toBe('not_a_zip');
  });

  it('refuses more files than allowed', async () => {
    expect(await refused(validEntries(), { maxFiles: 2 })).toBe('too_many_files');
  });

  it('refuses more folders than allowed, also when only file names show them', async () => {
    const entries = [{ name: 'a/b/c/d.html', data: 'x' }];
    expect(await refused(entries, { maxFiles: 2 })).toBe('too_many_files');
    expect((await list(entries, { maxFiles: 3 })).files).toHaveLength(1);
  });

  it('refuses a file over the size of one file', async () => {
    expect(
      await refused([{ name: 'big.bin', data: 'x'.repeat(2000), method: 0 }], {
        maxFileBytes: 1999,
      }),
    ).toBe('file_too_large');
  });

  it('refuses a package over the total unpacked size', async () => {
    const entries = [1, 2, 3].map((n) => ({ name: `f${n}.bin`, data: 'x'.repeat(100), method: 0 }));
    expect(await refused(entries, { maxUnpackedBytes: 299 })).toBe('too_large_unpacked');
  });

  it('refuses a file that unpacks to far more than its packed size', async () => {
    const entries = [{ name: 'bomb.txt', data: Buffer.alloc(2 * MIB) }];
    expect(await refused(entries)).toBe('zip_bomb');
    const allowed = await list(entries, { maxRatio: 10_000 });
    expect(allowed.files).toHaveLength(1);
  });

  it('refuses entries that point at the same packed bytes', async () => {
    const entries: ZipEntrySpec[] = [
      { name: 'a.txt', data: 'x'.repeat(100), method: 0 },
      { name: 'b.txt', data: 'x'.repeat(100), method: 0, sameDataAs: 0 },
    ];
    expect(await refused(entries)).toBe('zip_bomb');
  });

  it.each([
    '/etc/passwd',
    'C:/Windows/win.ini',
    '../outside.html',
    'a/../../outside.html',
    'a/./b.html',
    'a//b.html',
    'a\\..\\b.html',
    'nul\u0000.html',
    'line\nbreak.html',
    'what?.html',
    'odd\ufffd.html',
    'odd\ufffe.html',
    'odd\uffff.html',
  ])('refuses the unsafe name %j', async (name) => {
    expect(await refused([{ name, data: 'x' }])).toBe('unsafe_path');
  });

  it('refuses a name too long or too deep', async () => {
    expect(await refused([{ name: `${'a'.repeat(801)}.html`, data: 'x' }])).toBe('unsafe_path');
    // 800 bytes as written, 2,400 once the characters are in their one normal form.
    expect(await refused([{ name: '\u{1d160}'.repeat(200), data: 'x' }])).toBe('unsafe_path');
    const deep = `${Array.from({ length: 32 }, () => 'd').join('/')}/x.html`;
    expect(await refused([{ name: deep, data: 'x' }])).toBe('unsafe_path');
  });

  it.each([
    [['Index.html', 'index.html']],
    [['caf\u00e9.html', 'cafe\u0301.html']],
    [['a', 'a/b.html']],
    [['a/b.html', 'a']],
    [['a/', 'a']],
  ])('refuses names that would be the same file: %j', async (names) => {
    expect(
      await refused(names.map((name) => ({ name, data: name.endsWith('/') ? '' : 'x' }))),
    ).toBe('duplicate_path');
  });

  it.each([
    ['a symbolic link', 0o120777],
    ['a device', 0o020666],
    ['a pipe', 0o010666],
  ])('refuses %s', async (_what, mode) => {
    expect(await refused([{ name: 'link.html', data: '/etc/passwd', unixMode: mode }])).toBe(
      'unsafe_file_type',
    );
  });

  it('takes plain Unix files and folders', async () => {
    const listing = await list([
      { name: 'a/', data: '', unixMode: 0o040755 },
      { name: 'a/b.html', data: 'x', unixMode: 0o100644 },
    ]);
    expect(listing.files.map((file) => file.name)).toEqual(['a/b.html']);
  });

  it('refuses an encrypted entry and an unknown compression', async () => {
    expect(await refused([{ name: 'a.html', data: 'x', encrypted: true }])).toBe(
      'unsupported_entry',
    );
    expect(await refused([{ name: 'a.html', data: 'x', method: 14 }])).toBe('unsupported_entry');
  });

  it('refuses a folder entry that holds data', async () => {
    expect(await refused([{ name: 'a/', data: 'hidden', method: 0 }])).toBe('unsupported_entry');
  });

  it('takes the name from a Unicode Path field', async () => {
    const old = Buffer.from('old.txt');
    const field = Buffer.alloc(5);
    field.writeUInt8(1, 0);
    field.writeUInt32LE(crc32(old), 1);
    const extra = extraField(0x7075, Buffer.concat([field, Buffer.from('\u5b66.txt')]));
    const listing = await list([{ name: old, utf8: false, data: 'x', extra }]);
    expect(listing.files.map((file) => file.name)).toEqual(['\u5b66.txt']);
  });

  it('refuses a position no file can have, and one past the end', async () => {
    for (const position of [0xffffffffffffffffn, 0x20000000000001n, 100_000n]) {
      const data = Buffer.alloc(8);
      data.writeBigUInt64LE(position);
      const entry = { name: 'a.txt', data: 'x', extra: extraField(1, data), offsetInExtra: true };
      expect(await refused([entry])).toBe('not_a_zip');
    }
  });

  it('refuses an entry whose position holds no file', async () => {
    const data = Buffer.alloc(8);
    data.writeBigUInt64LE(4n);
    const entry = { name: 'a.txt', data: 'x', extra: extraField(1, data), offsetInExtra: true };
    expect(await refused([entry])).toBe('not_a_zip');
  });

  it('refuses an entry that says it runs past the end of the archive', async () => {
    const bytes = buildZip([{ name: 'a.txt', data: 'x'.repeat(50), method: 0 }]);
    const central = bytes.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]));
    bytes.writeUInt32LE(5000, central + 20);
    bytes.writeUInt32LE(5000, central + 24);
    expect(await refusalOf(listZip(await onDisk(bytes), limits()))).toBe('not_a_zip');
  });

  it('keeps nothing of the extra fields an archive hangs on its entries', async () => {
    const extra = extraField(0x9999, Buffer.alloc(60_000, 1));
    const listing = await list([{ name: 'a.txt', data: 'x', extra }]);
    expect(JSON.stringify(listing.files).length).toBeLessThan(300);
  });
});
