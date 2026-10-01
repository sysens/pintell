import { describe, expect, it } from 'vitest';

import { classifyAddress, ipv6Groups } from './ip-policy.js';

describe('classifyAddress — IPv4', () => {
  it.each([
    ['93.184.216.34'],
    ['8.8.8.8'],
    ['1.1.1.1'],
    ['9.255.255.255'],
    ['11.0.0.0'],
    ['100.63.255.255'],
    ['100.128.0.0'],
    ['172.15.255.255'],
    ['172.32.0.0'],
    ['192.167.255.255'],
    ['192.169.0.0'],
    ['198.17.255.255'],
    ['198.20.0.0'],
    ['223.255.255.255'],
  ])('allows public %s', (address) => {
    expect(classifyAddress(address)).toEqual({ allowed: true, family: 4 });
  });

  it.each([
    ['0.0.0.0', 'unspecified'],
    ['0.255.255.255', 'unspecified'],
    ['10.0.0.1', 'private'],
    ['10.255.255.255', 'private'],
    ['100.64.0.0', 'cgnat'],
    ['100.127.255.255', 'cgnat'],
    ['127.0.0.1', 'loopback'],
    ['127.255.255.254', 'loopback'],
    ['169.254.169.254', 'link_local'],
    ['172.16.0.0', 'private'],
    ['172.31.255.255', 'private'],
    ['192.0.0.8', 'reserved'],
    ['192.0.2.10', 'documentation'],
    ['192.88.99.1', 'reserved'],
    ['192.168.1.1', 'private'],
    ['198.18.0.1', 'benchmarking'],
    ['198.19.255.255', 'benchmarking'],
    ['198.51.100.7', 'documentation'],
    ['203.0.113.9', 'documentation'],
    ['224.0.0.1', 'multicast'],
    ['239.255.255.250', 'multicast'],
    ['240.0.0.1', 'reserved'],
    ['255.255.255.255', 'broadcast'],
  ])('refuses %s as %s', (address, category) => {
    expect(classifyAddress(address)).toEqual({ allowed: false, category });
  });
});

describe('classifyAddress — IPv6', () => {
  it.each([['2606:4700:4700::1111'], ['2001:4860:4860::8888'], ['2a00:1450:4001:80b::200e']])(
    'allows global unicast %s',
    (address) => {
      expect(classifyAddress(address)).toEqual({ allowed: true, family: 6 });
    },
  );

  it.each([
    ['::', 'unspecified'],
    ['::1', 'loopback'],
    ['::7f00:1', 'reserved'],
    ['100::1', 'reserved'],
    ['2001:2::1', 'benchmarking'],
    ['2001:db8::1', 'documentation'],
    ['3fff::1', 'documentation'],
    ['fc00::1', 'unique_local'],
    ['fd12:3456:789a::1', 'unique_local'],
    ['fe80::1', 'link_local'],
    ['fe80::1%eth0', 'link_local'],
    ['fec0::1', 'site_local'],
    ['ff02::1', 'multicast'],
    ['64:ff9b:1::a00:1', 'private'],
    ['4000::1', 'reserved'],
  ])('refuses %s as %s', (address, category) => {
    expect(classifyAddress(address)).toEqual({ allowed: false, category });
  });

  it('judges an IPv4-mapped address by the IPv4 address it carries', () => {
    expect(classifyAddress('::ffff:127.0.0.1')).toEqual({
      allowed: false,
      category: 'loopback',
      carrier: 'ipv4_mapped',
    });
    expect(classifyAddress('::ffff:a9fe:a9fe')).toEqual({
      allowed: false,
      category: 'link_local',
      carrier: 'ipv4_mapped',
    });
    expect(classifyAddress('::ffff:10.1.2.3')).toEqual({
      allowed: false,
      category: 'private',
      carrier: 'ipv4_mapped',
    });
    expect(classifyAddress('::ffff:93.184.216.34')).toEqual({ allowed: true, family: 6 });
  });

  it('judges NAT64 addresses by the IPv4 address they translate to', () => {
    expect(classifyAddress('64:ff9b::192.168.0.1')).toEqual({
      allowed: false,
      category: 'private',
      carrier: 'nat64',
    });
    expect(classifyAddress('64:ff9b::8.8.8.8')).toEqual({ allowed: true, family: 6 });
  });

  it('refuses 6to4 addresses that embed a private IPv4 address', () => {
    expect(classifyAddress('2002:a00:1::1')).toEqual({
      allowed: false,
      category: 'private',
      carrier: '6to4',
    });
    expect(classifyAddress('2002:7f00:1::1')).toEqual({
      allowed: false,
      category: 'loopback',
      carrier: '6to4',
    });
    expect(classifyAddress('2002:5db8:d822::1')).toEqual({ allowed: true, family: 6 });
  });

  it('refuses Teredo addresses whose server or client address is not public', () => {
    // RFC 4380 example: server 65.54.227.120, client 192.0.2.45 (bit-inverted).
    expect(classifyAddress('2001:0:4136:e378:8000:63bf:3fff:fdd2')).toEqual({
      allowed: false,
      category: 'documentation',
      carrier: 'teredo',
    });
    expect(classifyAddress('2001:0:a00:1::1')).toEqual({
      allowed: false,
      category: 'private',
      carrier: 'teredo',
    });
  });

  it('refuses anything that is not an IP address', () => {
    expect(classifyAddress('example.com')).toEqual({ allowed: false, category: 'invalid' });
    expect(classifyAddress('')).toEqual({ allowed: false, category: 'invalid' });
  });
});

describe('ipv6Groups', () => {
  it('expands compressed forms and embedded dotted quads', () => {
    expect(ipv6Groups('::')).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(ipv6Groups('1::')).toEqual([1, 0, 0, 0, 0, 0, 0, 0]);
    expect(ipv6Groups('::ffff:1.2.3.4')).toEqual([0, 0, 0, 0, 0, 0xffff, 0x102, 0x304]);
    expect(ipv6Groups('2001:db8:0:0:1:0:0:1')).toEqual([0x2001, 0xdb8, 0, 0, 1, 0, 0, 1]);
  });
});
