import { assertSafeHttpUrl, createSafeLookup, isBlockedIp, UrlNotAllowedError } from "./ssrf-guard";

describe("isBlockedIp", () => {
  it.each([
    "127.0.0.1",
    "127.1.2.3",
    "10.0.0.5",
    "10.255.255.255",
    "172.16.0.1",
    "172.31.255.254",
    "192.168.1.1",
    "169.254.169.254",
    "169.254.0.1",
    "0.0.0.0",
    "100.64.0.1",
    "224.0.0.1",
    "255.255.255.255",
    "::1",
    "::",
    "fe80::1",
    "fc00::1",
    "fd00:ec2::254",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:169.254.169.254",
    "::ffff:10.0.0.1",
    "64:ff9b::7f00:1",
    "::127.0.0.1",
    "::7f00:1",
    "2002:7f00:1::",
    "64:ff9b:1::1",
    "garbage",
  ])("blocks %s", (ip) => {
    expect(isBlockedIp(ip)).toBe(true);
  });

  it.each(["8.8.8.8", "1.1.1.1", "172.15.0.1", "172.32.0.1", "11.0.0.1", "104.18.2.3", "2606:4700:4700::1111", "::ffff:8.8.8.8"])("allows public %s", (ip) => {
    expect(isBlockedIp(ip)).toBe(false);
  });
});

describe("assertSafeHttpUrl", () => {
  const blockedUrls = [
    "http://127.0.0.1",
    "http://127.0.0.1:3000/admin",
    "http://localhost",
    "http://localhost:8080",
    "http://LOCALHOST./",
    "http://foo.localhost/",
    "http://169.254.169.254/latest/meta-data/",
    "http://192.168.1.1/",
    "http://10.0.0.1/",
    "http://172.16.5.5/",
    "http://[::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[fd00:ec2::254]/",
    "http://2130706433/", // decimal form of 127.0.0.1
    "http://0x7f.0.0.1/", // hex form
    "http://0177.0.0.1/", // octal form
    "http://127.1/", // short form
    "http://0/",
    "http://intranet/",
    "http://printer.local/",
    "http://metadata.google.internal/",
    "http://user:pass@example.com/",
    "http://example.com:8080/",
    "http://example.com:22/",
    "https://example.com:80/",
    "file:///etc/passwd",
    "ftp://example.com/x",
    "javascript:alert(1)",
    "gopher://example.com/",
    "not a url",
    "",
  ];
  it.each(blockedUrls)("rejects %j with a Vietnamese message", (u) => {
    let err: unknown;
    try {
      assertSafeHttpUrl(u);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(UrlNotAllowedError);
    // Vietnamese diacritics present -> proves it is not an English hardcoded string
    expect((err as Error).message).toMatch(/[ạảãàáâấầẩẫậăắằẳẵặẹẻẽèéêếềểễệịỉĩìíọỏõòóôốồổỗộơớờởỡợụủũùúưứừửữựỳỷỹỵđ]/i);
  });

  it.each(["https://shopee.vn/product-i.1.2", "http://example.com/a?b=c", "https://www.lazada.vn/x.html", "https://8.8.8.8/", "https://example.com:443/x", "http://example.com:80/x"])("accepts %s", (u) => {
    expect(() => assertSafeHttpUrl(u)).not.toThrow();
  });
});

describe("createSafeLookup (connect-time validation, DNS-rebinding safe)", () => {
  const lookupWith = (addresses: { address: string; family: number }[] | Error) =>
    createSafeLookup((_h, _o, cb) => (addresses instanceof Error ? cb(addresses as NodeJS.ErrnoException, []) : cb(null, addresses)));

  it("rejects a hostname that resolves to a private address", (done) => {
    lookupWith([{ address: "10.1.2.3", family: 4 }])("evil.example.com", {}, (err) => {
      expect(err).toBeInstanceOf(UrlNotAllowedError);
      done();
    });
  });

  it("rejects when ANY resolved record is private (mixed public+private answer)", (done) => {
    lookupWith([
      { address: "93.184.216.34", family: 4 },
      { address: "127.0.0.1", family: 4 },
    ])("evil.example.com", { all: true }, (err) => {
      expect(err).toBeInstanceOf(UrlNotAllowedError);
      done();
    });
  });

  it("rejects an IPv6 loopback / metadata answer", (done) => {
    lookupWith([{ address: "::1", family: 6 }])("evil.example.com", {}, (err) => {
      expect(err).toBeInstanceOf(UrlNotAllowedError);
      done();
    });
  });

  it("passes a public answer through in both single and all modes", (done) => {
    const answers = [{ address: "93.184.216.34", family: 4 }];
    lookupWith(answers)("example.com", {}, (err, address, family) => {
      expect(err).toBeNull();
      expect(address).toBe("93.184.216.34");
      expect(family).toBe(4);
      lookupWith(answers)("example.com", { all: true }, (err2, list) => {
        expect(err2).toBeNull();
        expect(list).toEqual(answers);
        done();
      });
    });
  });

  it("propagates DNS errors", (done) => {
    const nx = Object.assign(new Error("ENOTFOUND"), { code: "ENOTFOUND" });
    lookupWith(nx)("nope.example.com", {}, (err) => {
      expect((err as NodeJS.ErrnoException).code).toBe("ENOTFOUND");
      done();
    });
  });
});
