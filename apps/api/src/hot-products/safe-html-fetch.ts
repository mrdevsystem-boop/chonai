import * as http from "node:http";
import * as https from "node:https";
import * as zlib from "node:zlib";
import { Readable } from "node:stream";
import { assertSafeHttpUrl, hostnameWithoutBrackets, safeLookup, UrlNotAllowedError } from "./ssrf-guard";

/**
 * Feature: hot-products (ARCHITECTURE.md "preview-url"). Fetches ONE
 * Admin-supplied page for OpenGraph/JSON-LD parsing, with the mandatory
 * SSRF hardening: see `ssrf-guard.ts` for the address rules.
 *
 *  - http(s) only; SSRF-validated on the first hop AND after every redirect
 *    (max 3 redirects, manual — never auto-followed);
 *  - 5s TOTAL budget (all hops together);
 *  - body capped at ~1 MB after decompression (head-of-page is all we need;
 *    a truncated body is fine);
 *  - NO cookies / auth / Referer ever sent or stored — a fixed minimal header
 *    set; `Set-Cookie` on responses is ignored by construction (no jar).
 */

export const PREVIEW_TOTAL_TIMEOUT_MS = 5_000;
export const PREVIEW_MAX_BODY_BYTES = 1_000_000;
export const PREVIEW_MAX_REDIRECTS = 3;

const BROWSER_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

/** Non-security fetch failure (timeout, DNS, HTTP error, wrong content type...). Message is Vietnamese and user-facing. */
export class PreviewFetchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PreviewFetchError";
  }
}

export interface HopResponse {
  status: number;
  location?: string;
  contentType?: string;
  body: Buffer;
}

/** One HTTP request, NO redirect following. Injectable so redirect/guard logic can be unit-tested without sockets. */
export type HopRequester = (url: URL, signal: AbortSignal) => Promise<HopResponse>;

export interface SafeFetchResult {
  finalUrl: URL;
  html: string;
}

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export async function safeFetchHtml(input: string, requester: HopRequester = nodeHopRequester): Promise<SafeFetchResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PREVIEW_TOTAL_TIMEOUT_MS);
  try {
    let url = assertSafeHttpUrl(input);
    for (let hop = 0; hop <= PREVIEW_MAX_REDIRECTS; hop++) {
      let res: HopResponse;
      try {
        res = await requester(url, controller.signal);
      } catch (err) {
        throw mapRequestError(err, controller.signal.aborted);
      }

      if (REDIRECT_STATUSES.has(res.status) && res.location) {
        if (hop === PREVIEW_MAX_REDIRECTS) throw new PreviewFetchError("Trang chuyển hướng quá nhiều lần. Vui lòng nhập thông tin thủ công.");
        // Resolve relative Location against the current URL, then RE-VALIDATE (SSRF check after every redirect).
        let next: string;
        try {
          next = new URL(res.location, url).toString();
        } catch {
          throw new PreviewFetchError("Trang chuyển hướng tới địa chỉ không hợp lệ.");
        }
        url = assertSafeHttpUrl(next);
        continue;
      }

      if (res.status < 200 || res.status >= 300) {
        throw new PreviewFetchError(`Trang không cho phép lấy thông tin tự động (HTTP ${res.status}). Vui lòng nhập thông tin thủ công.`);
      }
      const type = (res.contentType ?? "").toLowerCase();
      if (!type.includes("text/html") && !type.includes("application/xhtml")) {
        throw new PreviewFetchError("Đường dẫn này không phải là một trang web (HTML). Vui lòng nhập thông tin thủ công.");
      }
      return { finalUrl: url, html: decodeBody(res.body, res.contentType) };
    }
    throw new PreviewFetchError("Trang chuyển hướng quá nhiều lần. Vui lòng nhập thông tin thủ công.");
  } finally {
    clearTimeout(timer);
  }
}

function mapRequestError(err: unknown, aborted: boolean): Error {
  if (err instanceof UrlNotAllowedError || (err instanceof Error && err.name === "UrlNotAllowedError")) return err;
  if (aborted) return new PreviewFetchError("Không tải được trang trong 5 giây. Vui lòng thử lại hoặc nhập thông tin thủ công.");
  const code = (err as NodeJS.ErrnoException | undefined)?.code;
  if (code === "ENOTFOUND" || code === "EAI_AGAIN") return new PreviewFetchError("Không tìm thấy tên miền này. Vui lòng kiểm tra lại đường dẫn.");
  if (code === "ECONNREFUSED" || code === "ECONNRESET" || code === "ETIMEDOUT" || code === "EHOSTUNREACH") {
    return new PreviewFetchError("Không kết nối được tới trang này. Vui lòng thử lại hoặc nhập thông tin thủ công.");
  }
  return new PreviewFetchError("Không lấy được thông tin từ trang này. Vui lòng nhập thông tin thủ công.");
}

function decodeBody(body: Buffer, contentType: string | undefined): string {
  const m = /charset=["']?([\w-]+)/i.exec(contentType ?? "");
  const label = m?.[1]?.toLowerCase() ?? "utf-8";
  try {
    return new TextDecoder(label).decode(body);
  } catch {
    return new TextDecoder("utf-8").decode(body);
  }
}

/** The real, socket-backed single-hop request. Address validation happens in `safeLookup` at connect time. */
export const nodeHopRequester: HopRequester = (url, signal) =>
  new Promise<HopResponse>((resolve, reject) => {
    const isHttps = url.protocol === "https:";
    const lib = isHttps ? https : http;
    const req = lib.request(
      {
        protocol: url.protocol,
        hostname: hostnameWithoutBrackets(url),
        port: url.port || (isHttps ? 443 : 80),
        path: `${url.pathname}${url.search}`,
        method: "GET",
        // Only validated addresses are ever connected to (no DNS-rebinding gap).
        lookup: safeLookup as unknown as http.RequestOptions["lookup"],
        signal,
        headers: {
          "User-Agent": BROWSER_UA,
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
          "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.5",
          "Accept-Encoding": "gzip, deflate, br",
          Connection: "close",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const contentType = res.headers["content-type"];
        const location = res.headers.location;
        if (REDIRECT_STATUSES.has(status) || status < 200 || status >= 300) {
          res.resume();
          resolve({ status, location, contentType, body: Buffer.alloc(0) });
          return;
        }

        let stream: Readable = res;
        const enc = String(res.headers["content-encoding"] ?? "").toLowerCase();
        if (enc === "gzip" || enc === "x-gzip") stream = res.pipe(zlib.createGunzip());
        else if (enc === "deflate") stream = res.pipe(zlib.createInflate());
        else if (enc === "br") stream = res.pipe(zlib.createBrotliDecompress());

        const chunks: Buffer[] = [];
        let total = 0;
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve({ status, location, contentType, body: Buffer.concat(chunks) });
          res.destroy();
        };
        stream.on("data", (chunk: Buffer) => {
          const remaining = PREVIEW_MAX_BODY_BYTES - total;
          if (remaining <= 0) return finish();
          chunks.push(chunk.length > remaining ? chunk.subarray(0, remaining) : chunk);
          total += Math.min(chunk.length, remaining);
          if (total >= PREVIEW_MAX_BODY_BYTES) finish(); // truncated body is fine: og/JSON-LD live in <head>
        });
        stream.on("end", finish);
        stream.on("error", (err) => {
          if (done) return;
          done = true;
          reject(err);
        });
        res.on("error", (err) => {
          if (done) return;
          done = true;
          reject(err);
        });
      }
    );
    req.on("error", reject);
    req.end();
  });
