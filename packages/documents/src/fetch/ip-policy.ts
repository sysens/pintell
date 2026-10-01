import { BlockList, isIP } from 'node:net';

/**
 * Which addresses an outbound fetch may connect to.
 *
 * The URLs come out of third-party notice text and out of a form a vendor
 * fills in, so the default is refusal: a host that resolves to anything but
 * public unicast space would let whoever wrote the link aim this service at the
 * cloud metadata endpoint, the database or an internal admin port.
 */
export type BlockedCategory =
  | 'invalid'
  | 'unspecified'
  | 'loopback'
  | 'private'
  | 'cgnat'
  | 'link_local'
  | 'multicast'
  | 'broadcast'
  | 'documentation'
  | 'benchmarking'
  | 'unique_local'
  | 'site_local'
  | 'reserved';

/** How an IPv4 address was carried inside an IPv6 one. */
export type Ipv4Carrier = 'ipv4_mapped' | 'nat64' | '6to4' | 'teredo';

export type AddressVerdict =
  | { readonly allowed: true; readonly family: 4 | 6 }
  | {
      readonly allowed: false;
      readonly category: BlockedCategory;
      /** Set when the refused range is that of an IPv4 address embedded in an IPv6 one. */
      readonly carrier?: Ipv4Carrier;
    };

type Rule = readonly [network: string, prefix: number, category: BlockedCategory];

// Most specific first: the first matching rule names the category.
const IPV4_RULES: readonly Rule[] = [
  ['255.255.255.255', 32, 'broadcast'],
  ['0.0.0.0', 8, 'unspecified'],
  ['10.0.0.0', 8, 'private'],
  ['100.64.0.0', 10, 'cgnat'],
  ['127.0.0.0', 8, 'loopback'],
  ['169.254.0.0', 16, 'link_local'],
  ['172.16.0.0', 12, 'private'],
  ['192.0.0.0', 24, 'reserved'],
  ['192.0.2.0', 24, 'documentation'],
  ['192.88.99.0', 24, 'reserved'],
  ['192.168.0.0', 16, 'private'],
  ['198.18.0.0', 15, 'benchmarking'],
  ['198.51.100.0', 24, 'documentation'],
  ['203.0.113.0', 24, 'documentation'],
  ['224.0.0.0', 4, 'multicast'],
  ['240.0.0.0', 4, 'reserved'],
];

const IPV6_RULES: readonly Rule[] = [
  ['::', 128, 'unspecified'],
  ['::1', 128, 'loopback'],
  // IPv4-compatible addresses (deprecated by RFC 4291).
  ['::', 96, 'reserved'],
  ['64:ff9b:1::', 48, 'private'],
  ['100::', 64, 'reserved'],
  ['2001:2::', 48, 'benchmarking'],
  ['2001:10::', 28, 'reserved'],
  ['2001:20::', 28, 'reserved'],
  ['2001:db8::', 32, 'documentation'],
  ['3fff::', 20, 'documentation'],
  ['5f00::', 16, 'reserved'],
  ['fc00::', 7, 'unique_local'],
  ['fe80::', 10, 'link_local'],
  ['fec0::', 10, 'site_local'],
  ['ff00::', 8, 'multicast'],
];

function compile(
  rules: readonly Rule[],
  type: 'ipv4' | 'ipv6',
): readonly (readonly [BlockList, BlockedCategory])[] {
  return rules.map(([network, prefix, category]) => {
    const list = new BlockList();
    list.addSubnet(network, prefix, type);
    return [list, category] as const;
  });
}

const IPV4_LISTS = compile(IPV4_RULES, 'ipv4');
const IPV6_LISTS = compile(IPV6_RULES, 'ipv6');
const GLOBAL_UNICAST = new BlockList();
GLOBAL_UNICAST.addSubnet('2000::', 3, 'ipv6');

function match(
  lists: readonly (readonly [BlockList, BlockedCategory])[],
  address: string,
  type: 'ipv4' | 'ipv6',
): BlockedCategory | null {
  for (const [list, category] of lists) {
    if (list.check(address, type)) {
      return category;
    }
  }
  return null;
}

/** Eight 16-bit groups of a valid IPv6 address (zone id already removed). */
export function ipv6Groups(address: string): number[] {
  let text = address;
  const lastColon = text.lastIndexOf(':');
  const tail = text.slice(lastColon + 1);
  if (tail.includes('.')) {
    const [a = 0, b = 0, c = 0, d = 0] = tail.split('.').map(Number);
    text = `${text.slice(0, lastColon + 1)}${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const [head = '', rest] = text.split('::');
  const parse = (part: string): number[] =>
    part === '' ? [] : part.split(':').map((group) => Number.parseInt(group, 16));
  const left = parse(head);
  if (rest === undefined) {
    return left;
  }
  const right = parse(rest);
  return [...left, ...Array<number>(8 - left.length - right.length).fill(0), ...right];
}

function ipv4From(high: number, low: number): string {
  return [high >>> 8, high & 0xff, low >>> 8, low & 0xff].join('.');
}

/** IPv4 addresses an IPv6 address delivers traffic to, with the mechanism. */
function embeddedIpv4(
  groups: readonly number[],
): { readonly carrier: Ipv4Carrier; readonly addresses: readonly string[] } | null {
  const [g0 = 0, g1 = 0, g2 = 0, g3 = 0, g4 = 0, g5 = 0, g6 = 0, g7 = 0] = groups;
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0xffff) {
    return { carrier: 'ipv4_mapped', addresses: [ipv4From(g6, g7)] };
  }
  if (g0 === 0x64 && g1 === 0xff9b && g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0) {
    return { carrier: 'nat64', addresses: [ipv4From(g6, g7)] };
  }
  if (g0 === 0x2002) {
    return { carrier: '6to4', addresses: [ipv4From(g1, g2)] };
  }
  if (g0 === 0x2001 && g1 === 0) {
    // Teredo: server address in clear, client address bit-inverted in the tail.
    return {
      carrier: 'teredo',
      addresses: [ipv4From(g2, g3), ipv4From(~g6 & 0xffff, ~g7 & 0xffff)],
    };
  }
  return null;
}

function classifyIpv4(address: string): AddressVerdict {
  const category = match(IPV4_LISTS, address, 'ipv4');
  return category === null ? { allowed: true, family: 4 } : { allowed: false, category };
}

/**
 * Classifies one resolved (or literal) address.
 *
 * Addresses that carry an IPv4 address (mapped, NAT64, 6to4, Teredo) are judged
 * by that address too, because that is where the packets end up. Everything
 * else in IPv6 must be global unicast (`2000::/3`) and outside the special
 * ranges carved from it.
 */
export function classifyAddress(raw: string): AddressVerdict {
  const address = raw.split('%')[0] ?? '';
  const family = isIP(address);
  if (family === 4) {
    return classifyIpv4(address);
  }
  if (family !== 6) {
    return { allowed: false, category: 'invalid' };
  }

  const embedded = embeddedIpv4(ipv6Groups(address));
  if (embedded !== null) {
    for (const inner of embedded.addresses) {
      const verdict = classifyIpv4(inner);
      if (!verdict.allowed) {
        return { allowed: false, category: verdict.category, carrier: embedded.carrier };
      }
    }
    if (embedded.carrier === 'ipv4_mapped' || embedded.carrier === 'nat64') {
      return { allowed: true, family: 6 };
    }
  }

  const category = match(IPV6_LISTS, address, 'ipv6');
  if (category !== null) {
    return { allowed: false, category };
  }
  return GLOBAL_UNICAST.check(address, 'ipv6')
    ? { allowed: true, family: 6 }
    : { allowed: false, category: 'reserved' };
}
