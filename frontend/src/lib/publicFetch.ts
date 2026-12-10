import 'server-only';

import { lookup as dnsLookup, type LookupAddress, type LookupOptions } from 'node:dns';
import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { Agent, fetch as undiciFetch, type RequestInit as UndiciRequestInit } from 'undici';

/**
 * Server-side fetches of addresses users give us (web pages, feed candidates)
 * may only reach the public internet, never our own containers or the LAN.
 *
 * Two layers:
 * - `isPublicHttpUrl` checks the URL before each request and each redirect
 *   hop (scheme, IP literals, and what the host resolves to now);
 * - `publicFetch` checks the address again at connect time, so a host whose
 *   DNS answers a public IP to the check and a private one to the request
 *   (DNS rebinding) is still refused.
 */

const BLOCKED = new BlockList();
for (const [net, prefix] of [
  ['0.0.0.0', 8], // "this network"
  ['10.0.0.0', 8],
  ['100.64.0.0', 10], // carrier-grade NAT
  ['127.0.0.0', 8],
  ['169.254.0.0', 16], // link-local, cloud metadata
  ['172.16.0.0', 12],
  ['192.0.0.0', 24], // IETF protocol assignments
  ['192.0.2.0', 24], // documentation
  ['192.168.0.0', 16],
  ['198.18.0.0', 15], // benchmarking
  ['198.51.100.0', 24], // documentation
  ['203.0.113.0', 24], // documentation
  ['224.0.0.0', 3], // multicast, reserved, broadcast
] as const) {
  BLOCKED.addSubnet(net, prefix, 'ipv4');
}
for (const [net, prefix] of [
  ['::', 128], // unspecified
  ['::1', 128], // loopback
  ['64:ff9b::', 96], // NAT64 (maps onto IPv4)
  ['64:ff9b:1::', 48], // local NAT64
  ['100::', 64], // discard
  ['2001:db8::', 32], // documentation
  ['2002::', 16], // 6to4 (maps onto IPv4)
  ['fc00::', 7], // unique local
  ['fe80::', 10], // link-local
  ['fec0::', 10], // old site-local
  ['ff00::', 8], // multicast
] as const) {
  BLOCKED.addSubnet(net, prefix, 'ipv6');
}

/** The IPv4 address inside an IPv4-mapped or IPv4-compatible IPv6 address, e.g. `::ffff:7f00:1`. */
function embeddedIPv4(address: string): string | null {
  const v6 = address.toLowerCase();
  const dotted = v6.match(/^(?:::ffff:|::ffff:0:|::)(\d+\.\d+\.\d+\.\d+)$/)?.[1];
  if (dotted) return dotted;
  const hex = v6.match(/^(?:::ffff:|::ffff:0:|::)([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (!hex) return null;
  const high = parseInt(hex[1] ?? '0', 16);
  const low = parseInt(hex[2] ?? '0', 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join('.');
}

/** Is this IP address anything but the public internet? Non-IP input counts as private. */
export function isPrivateAddress(address: string): boolean {
  const host = address.replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  const family = isIP(host);
  if (family === 4) return BLOCKED.check(host, 'ipv4');
  if (family !== 6) return true;
  const v4 = embeddedIPv4(host);
  if (v4) return isIP(v4) !== 4 || BLOCKED.check(v4, 'ipv4');
  return BLOCKED.check(host, 'ipv6');
}

/** Only public http(s) hosts: never our own containers or the LAN. */
export async function isPublicHttpUrl(url: URL): Promise<boolean> {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host)) return !isPrivateAddress(host);
  // Single-label names (`miniflux`, `localhost`) only resolve inside our network.
  if (!host.includes('.')) return false;
  try {
    const addresses = await lookup(host, { all: true });
    return addresses.length > 0 && addresses.every(({ address }) => !isPrivateAddress(address));
  } catch {
    return false;
  }
}

/** A DNS lookup for sockets that refuses to hand out a private address. */
function publicLookup(
  hostname: string,
  options: LookupOptions,
  callback: (err: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void,
): void {
  dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
    if (err) return callback(err, []);
    if (addresses.length === 0 || addresses.some(({ address }) => isPrivateAddress(address))) {
      const blocked: NodeJS.ErrnoException = new Error(`Blocked private address for ${hostname}`);
      blocked.code = 'EAI_BLOCKED';
      return callback(blocked, []);
    }
    if (options.all) return callback(null, addresses);
    const first = addresses[0]!;
    callback(null, first.address, first.family);
  });
}

const publicAgent = new Agent({ connect: { lookup: publicLookup } });

/**
 * `fetch` that only connects to public addresses. Use with `redirect: 'manual'`
 * and `isPublicHttpUrl` on every hop.
 */
export function publicFetch(url: URL | string, init: UndiciRequestInit = {}) {
  return undiciFetch(url, { ...init, dispatcher: publicAgent });
}

export type PublicResponse = Awaited<ReturnType<typeof publicFetch>>;
