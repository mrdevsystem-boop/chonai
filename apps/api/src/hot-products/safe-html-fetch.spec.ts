import { HopRequester, HopResponse, PreviewFetchError, safeFetchHtml } from "./safe-html-fetch";
import { UrlNotAllowedError } from "./ssrf-guard";

const html = (body = "<html><head><title>x</title></head></html>"): HopResponse => ({ status: 200, contentType: "text/html; charset=utf-8", body: Buffer.from(body) });
const redirect = (location: string, status = 302): HopResponse => ({ status, location, body: Buffer.alloc(0) });

/** Scripted requester: returns the queued responses in order and records the URLs it was asked for. */
function scripted(responses: (HopResponse | Error)[]) {
  const seen: string[] = [];
  const requester: HopRequester = async (url) => {
    seen.push(url.toString());
    const next = responses.shift();
    if (!next) throw new Error("unexpected extra request");
    if (next instanceof Error) throw next;
    return next;
  };
  return { requester, seen };
}

describe("safeFetchHtml", () => {
  it("fetches a public page and returns decoded html + final url", async () => {
    const { requester } = scripted([html("<title>Xin chào</title>")]);
    const r = await safeFetchHtml("https://example.com/p", requester);
    expect(r.html).toContain("Xin chào");
    expect(r.finalUrl.toString()).toBe("https://example.com/p");
  });

  it("never issues a request for a blocked first URL (guard runs before the requester)", async () => {
    const { requester, seen } = scripted([html()]);
    await expect(safeFetchHtml("http://127.0.0.1/", requester)).rejects.toBeInstanceOf(UrlNotAllowedError);
    await expect(safeFetchHtml("http://169.254.169.254/latest/meta-data/", requester)).rejects.toBeInstanceOf(UrlNotAllowedError);
    await expect(safeFetchHtml("file:///etc/passwd", requester)).rejects.toBeInstanceOf(UrlNotAllowedError);
    expect(seen).toEqual([]);
  });

  it("a public URL that 302s to a private IP is blocked on the redirect hop (no request is made to the private target)", async () => {
    const { requester, seen } = scripted([redirect("http://169.254.169.254/latest/meta-data/"), html()]);
    await expect(safeFetchHtml("https://example.com/redirector", requester)).rejects.toBeInstanceOf(UrlNotAllowedError);
    expect(seen).toEqual(["https://example.com/redirector"]);
  });

  it("blocks a redirect to localhost / a relative-resolved internal host / a non-http scheme", async () => {
    await expect(safeFetchHtml("https://example.com/a", scripted([redirect("http://localhost:3000/admin")]).requester)).rejects.toBeInstanceOf(UrlNotAllowedError);
    await expect(safeFetchHtml("https://example.com/a", scripted([redirect("file:///etc/passwd")]).requester)).rejects.toBeInstanceOf(UrlNotAllowedError);
    await expect(safeFetchHtml("https://example.com/a", scripted([redirect("http://192.168.1.1/")]).requester)).rejects.toBeInstanceOf(UrlNotAllowedError);
  });

  it("blocks a redirect chain that goes public -> public -> private", async () => {
    const { requester, seen } = scripted([redirect("https://b.example.com/"), redirect("http://10.0.0.1/")]);
    await expect(safeFetchHtml("https://a.example.com/", requester)).rejects.toBeInstanceOf(UrlNotAllowedError);
    expect(seen).toHaveLength(2);
  });

  it("follows up to 3 redirects (relative Location supported) and rejects the 4th", async () => {
    const ok = scripted([redirect("/b"), redirect("https://example.com/c"), redirect("/d"), html("<title>done</title>")]);
    const r = await safeFetchHtml("https://example.com/a", ok.requester);
    expect(r.finalUrl.toString()).toBe("https://example.com/d");
    expect(ok.seen).toEqual(["https://example.com/a", "https://example.com/b", "https://example.com/c", "https://example.com/d"]);

    const tooMany = scripted([redirect("/1"), redirect("/2"), redirect("/3"), redirect("/4"), html()]);
    await expect(safeFetchHtml("https://example.com/a", tooMany.requester)).rejects.toThrow(/chuyển hướng quá nhiều/);
  });

  it("non-2xx -> Vietnamese PreviewFetchError suggesting manual entry (bot-blocked shops)", async () => {
    const e = await safeFetchHtml("https://shopee.vn/x", scripted([{ status: 403, body: Buffer.alloc(0) }]).requester).catch((x) => x);
    expect(e).toBeInstanceOf(PreviewFetchError);
    expect(e.message).toMatch(/403/);
    expect(e.message).toMatch(/thủ công/);
  });

  it("non-HTML content type is rejected", async () => {
    await expect(safeFetchHtml("https://example.com/x.pdf", scripted([{ status: 200, contentType: "application/pdf", body: Buffer.from("%PDF") }]).requester)).rejects.toThrow(/không phải là một trang web/);
  });

  it("maps DNS / connection / abort failures to Vietnamese PreviewFetchErrors", async () => {
    const nx = Object.assign(new Error("x"), { code: "ENOTFOUND" });
    await expect(safeFetchHtml("https://nope.example.com", scripted([nx]).requester)).rejects.toThrow(/Không tìm thấy tên miền/);
    const refused = Object.assign(new Error("x"), { code: "ECONNREFUSED" });
    await expect(safeFetchHtml("https://example.com", scripted([refused]).requester)).rejects.toThrow(/Không kết nối được/);
  });

  it("propagates a UrlNotAllowedError raised by the connect-time lookup (DNS resolved to a private address)", async () => {
    const blocked = new UrlNotAllowedError("Địa chỉ này không được phép truy cập (địa chỉ nội bộ hoặc không hợp lệ).");
    await expect(safeFetchHtml("https://rebind.example.com", scripted([blocked]).requester)).rejects.toBeInstanceOf(UrlNotAllowedError);
  });

  it("enforces the 5s total timeout via the abort signal given to the requester", async () => {
    jest.useFakeTimers();
    try {
      const requester: HopRequester = (_url, signal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
        });
      const p = safeFetchHtml("https://slow.example.com", requester).catch((e) => e);
      await jest.advanceTimersByTimeAsync(5_100);
      const e = await p;
      expect(e).toBeInstanceOf(PreviewFetchError);
      expect(e.message).toMatch(/5 giây/);
    } finally {
      jest.useRealTimers();
    }
  });
});
