import { type lookup } from 'node:dns';
import { describe, expect, it } from 'vitest';
import { AddressNotAllowed, checkedLookup, mayCall } from '../tool-address.js';

const LIVE = { allowThisMachine: false };
const DEVELOPMENT = { allowThisMachine: true };

describe('an address a tool may have', () => {
  it.each([
    '203.0.113.7',
    '10.2.3.4',
    '172.18.0.5',
    '192.168.1.20',
    '2001:db8::7',
    'fd12::5',
    '64:ff9b::cb00:7107',
  ])('is one outside or on the company network: %s', (address) => {
    expect(mayCall(address, LIVE)).toBe(true);
  });

  it.each(['127.0.0.1', '127.9.9.9', '::1', '::ffff:127.0.0.1', '64:ff9b::7f00:1'])(
    'is this machine only while developing: %s',
    (address) => {
      expect(mayCall(address, LIVE)).toBe(false);
      expect(mayCall(address, DEVELOPMENT)).toBe(true);
    },
  );

  it.each([
    '0.0.0.0',
    '169.254.169.254',
    '::ffff:169.254.169.254',
    '64:ff9b::a9fe:a9fe',
    '64:ff9b::6464:64c8',
    '100.100.100.200',
    '168.63.129.16',
    '224.0.0.1',
    '255.255.255.255',
    '::',
    'fe80::1',
    'ff02::1',
    'fd00:ec2::254',
    'fd00:ec2::23',
    'fd20:ce::254',
  ])('is never where a server keeps its own secrets, or nowhere: %s', (address) => {
    expect(mayCall(address, DEVELOPMENT)).toBe(false);
  });
});

describe('looking a tool up', () => {
  const answering = (...addresses: string[]) =>
    ((_name: string, _options: object, done: (...found: unknown[]) => void) =>
      done(
        null,
        addresses.map((address) => ({ address, family: 4 })),
      )) as unknown as typeof lookup;

  const found = (resolve: typeof lookup, all: boolean) =>
    new Promise((done, fail) => {
      checkedLookup(LIVE, resolve)('tool.example.test', { all }, (error, address) =>
        error ? fail(error) : done(address),
      );
    });

  it('gives the address, or all of them when asked', async () => {
    const both = answering('203.0.113.7', '203.0.113.8');
    await expect(found(both, false)).resolves.toBe('203.0.113.7');
    await expect(found(both, true)).resolves.toHaveLength(2);
  });

  it('refuses a name when one of its addresses may not be called', async () => {
    await expect(found(answering('203.0.113.7', '127.0.0.1'), true)).rejects.toBeInstanceOf(
      AddressNotAllowed,
    );
  });

  it('says when a name is not known', async () => {
    const unknown = ((_name: string, _options: object, done: (error: Error) => void) =>
      done(new Error('ENOTFOUND'))) as unknown as typeof lookup;
    await expect(found(unknown, false)).rejects.toThrow('ENOTFOUND');
  });
});
