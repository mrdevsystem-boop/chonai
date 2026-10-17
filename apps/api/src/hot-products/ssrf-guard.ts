import { BlockList, isIP } from "node:net";
import * as dns from "node:dns";

/**
 * Feature: hot-products (ARCHITECTURE.md "preview-url" — SSRF hardening is
 * MANDATORY). The Admin-supplied URL is fetched BY THE SERVER, so it must
 * never be able to reach loopback / private / link-local / cloud-metadata
 * ranges, whether the URL names an IP directly, names a host that RESOLVES
 * to one, or redirects to one.
 *
 * Defence layers (all in this file + `safe-html-fetch.ts`):
 *  1. `assertSafeHttpUrl`: http(s) only, no embedded credentials, only the
 *     default web ports (80/443), obvious internal host names rejected, and
 *     an IP-literal host (which Node would never DNS-resolve, so a lookup
 *     hook alone would miss it) checked directly. WHATWG `URL` already
 *     normalises decimal/hex/octal IPv4 forms (`http://2130706433`,
 *     `http://0x7f.1`) and IPv4-mapped IPv6 to canonical form before we look.
 *  2. `safeLookup`: used as the socket's `lookup` hook, so the address we
 *     CONNECT to is the very one we validated (no check-then-connect gap =
 *     no DNS-rebinding window).
 *  3. The redirect loop in `safe-html-fetch.ts` re-runs (1) on every hop.
 *
 * All messages are Vietnamese (VI-only user-facing rule).
 */

export class UrlNotAllowedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UrlNotAllowedError";
  }
}

const MSG_BLOCKED = "Địa chỉ này không được phép truy cập (địa chỉ nội bộ hoặc không hợp lệ).";

const blocked = new BlockList();
// IPv4
for (const [net, prefix] of [
  ["0.0.0.0", 8], // "this network"
  ["10.0.0.0", 8], // private
  ["100.64.0.0", 10], // CGNAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local incl. cloud metadata 169.254.169.254
  ["172.16.0.0", 12], // private
  ["192.0.0.0", 24], // IETF protocol assignments
  ["192.0.2.0", 24], // TEST-NET-1
  ["192.168.0.0", 16], // private
  ["198.18.0.0", 15], // benchmarking
  ["198.51.100.0", 24], // TEST-NET-2
  ["203.0.113.0", 24], // TEST-NET-3
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reserved + broadcast
] as const) {
  blocked.addSubnet(net, prefix, "ipv4");
}
// IPv6
for (const [net, prefix] of [
  ["::", 128], // unspecified
  ["::1", 128], // loopback
  ["::", 96], // IPv4-compatible (::a.b.c.d); the ::ffff:0:0/96 mapped form is outside this range and is judged by the IPv4 rules
  ["2002::", 16], // 6to4 (embeds an arbitrary IPv4)
  ["64:ff9b:1::", 48], // local-use NAT64
  ["64:ff9b::", 96], // NAT64 (embeds an IPv4 we can't trivially judge)
  ["100::", 64], // discard
  ["2001:db8::", 32], // documentation
  ["fc00::", 7], // unique-local (incl. AWS fd00:ec2::254 metadata)
  ["fe80::", 10], // link-local
  ["fec0::", 10], // deprecated site-local
  ["ff00::", 8], // multicast
] as const) {
  blocked.addSubnet(net, prefix, "ipv6");
}

/** True if `ip` (v4 or v6 literal, no brackets) is in any non-public range. Unparseable -> true (fail closed). */
export function isBlockedIp(ip: string): boolean {
  const family = isIP(ip);
  if (family === 0) return true;
  // BlockList.check handles IPv4-mapped IPv6 (::ffff:a.b.c.d) against the IPv4 rules.
  return blocked.check(ip, family === 4 ? "ipv4" : "ipv6");
}

const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".localdomain", ".home.arpa"];

/**
 * Validates the URL shape and returns the parsed URL. Throws
 * `UrlNotAllowedError` (Vietnamese message) for anything not allowed. Does
 * NOT resolve DNS — that is `safeLookup`'s job at connect time.
 */
export function assertSafeHttpUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    throw new UrlNotAllowedError("Địa chỉ không hợp lệ. Vui lòng nhập đường dẫn đầy đủ bắt đầu bằng http:// hoặc https://.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new UrlNotAllowedError("Chỉ hỗ trợ đường dẫn http:// hoặc https://.");
  }
  if (url.username || url.password) {
    throw new UrlNotAllowedError("Đường dẫn không được chứa tên đăng nhập hoặc mật khẩu.");
  }
  if (url.port && url.port !== "80" && url.port !== "443") {
    // WHATWG URL drops a port equal to the scheme default, so anything left here is non-default.
    throw new UrlNotAllowedError("Chỉ hỗ trợ cổng web mặc định (80/443).");
  }
  if (url.port === "80" && url.protocol === "https:") {
    throw new UrlNotAllowedError("Chỉ hỗ trợ cổng web mặc định (80/443).");
  }
  if (url.port === "443" && url.protocol === "http:") {
    throw new UrlNotAllowedError("Chỉ hỗ trợ cổng web mặc định (80/443).");
  }

  const host = hostnameWithoutBrackets(url);
  if (!host) throw new UrlNotAllowedError(MSG_BLOCKED);
  const bare = host.replace(/\.$/, "").toLowerCase();
  if (isIP(bare) !== 0) {
    if (isBlockedIp(bare)) throw new UrlNotAllowedError(MSG_BLOCKED);
    return url;
  }
  if (bare === "localhost" || BLOCKED_HOST_SUFFIXES.some((s) => bare.endsWith(s)) || !bare.includes(".")) {
    // single-label names ("intranet", "metadata") only ever resolve inside a private network
    throw new UrlNotAllowedError(MSG_BLOCKED);
  }
  return url;
}

export function hostnameWithoutBrackets(url: URL): string {
  const h = url.hostname;
  return h.startsWith("[") && h.endsWith("]") ? h.slice(1, -1) : h;
}

type LookupCallback = (err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void;
type LookupFn = (hostname: string, options: dns.LookupOptions, cb: (err: NodeJS.ErrnoException | null, addresses: dns.LookupAddress[]) => void) => void;

/**
 * Socket `lookup` hook: resolve ALL addresses, reject if ANY is non-public
 * (a host with one public and one private record is still a rebinding
 * vector), and hand Node only validated addresses. Exported with an
 * injectable resolver purely so unit tests can feed fake DNS answers.
 */
export function createSafeLookup(resolve: LookupFn = (h, o, cb) => dns.lookup(h, { ...o, all: true }, cb as never)) {
  return (hostname: string, options: dns.LookupOptions, callback: LookupCallback): void => {
    resolve(hostname, { ...options, all: true }, (err, addresses) => {
      if (err) return callback(err, "", 0);
      if (!addresses || addresses.length === 0) {
        const e: NodeJS.ErrnoException = new Error(`ENOTFOUND ${hostname}`);
        e.code = "ENOTFOUND";
        return callback(e, "", 0);
      }
      if (addresses.some((a) => isBlockedIp(a.address))) {
        return callback(new UrlNotAllowedError(MSG_BLOCKED) as unknown as NodeJS.ErrnoException, "", 0);
      }
      if (options.all) return callback(null, addresses);
      return callback(null, addresses[0].address, addresses[0].family);
    });
  };
}

export const safeLookup = createSafeLookup();
