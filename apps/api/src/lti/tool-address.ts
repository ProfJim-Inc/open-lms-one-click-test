import { lookup } from 'node:dns';
import { BlockList, isIP, type LookupFunction } from 'node:net';

/** The address leads to this server, or to a place no tool can be. */
export class AddressNotAllowed extends Error {
  constructor() {
    super('the address of the tool is not allowed');
    this.name = 'AddressNotAllowed';
  }
}

const IPV6 = 'ipv6';

/** A network that only has IPv6 reaches an IPv4 address through this prefix (NAT64). */
const NAT64 = '64:ff9b::';

function addIpv4(list: BlockList, address: string, prefix = 32): void {
  list.addSubnet(address, prefix);
  list.addSubnet(`${NAT64}${address}`, 96 + prefix, IPV6);
}

const thisMachine = new BlockList();
addIpv4(thisMachine, '127.0.0.0', 8);
thisMachine.addAddress('::1', IPV6);

const never = new BlockList();
addIpv4(never, '0.0.0.0', 8);
addIpv4(never, '224.0.0.0', 4);
addIpv4(never, '240.0.0.0', 4);
never.addAddress('::', IPV6);
never.addSubnet('ff00::', 8, IPV6);
// Link-local, where clouds hand a server its own passwords, and the clouds that put that elsewhere.
addIpv4(never, '169.254.0.0', 16);
never.addSubnet('fe80::', 10, IPV6);
never.addAddress('fd00:ec2::254', IPV6);
never.addAddress('fd00:ec2::23', IPV6);
never.addAddress('fd20:ce::254', IPV6);
addIpv4(never, '100.100.100.200');
addIpv4(never, '168.63.129.16');
addIpv4(never, '192.0.0.192');

export interface AddressRules {
  /** A tool on the same machine, for development only. */
  allowThisMachine: boolean;
}

/**
 * Whether the server may call this IP address. Private networks (10.x, 192.168.x) are allowed: on
 * an install inside a company the tools often are there too.
 */
export function mayCall(address: string, { allowThisMachine }: AddressRules): boolean {
  const family = isIP(address) === 6 ? IPV6 : 'ipv4';
  return !never.check(address, family) && (allowThisMachine || !thisMachine.check(address, family));
}

/**
 * A DNS lookup that refuses a name with an address that may not be called. It is the lookup of the
 * connection itself, so a name cannot answer one thing when checked and another when called.
 */
export const checkedLookup =
  (rules: AddressRules, resolve: typeof lookup = lookup): LookupFunction =>
  (hostname, options, callback) => {
    resolve(hostname, { ...options, all: true }, (error, found) => {
      if (error) {
        callback(error, '');
      } else if (!found.every(({ address }) => mayCall(address, rules))) {
        callback(new AddressNotAllowed(), '');
      } else if (options.all) {
        callback(null, found);
      } else {
        callback(null, found[0].address, found[0].family);
      }
    });
  };
