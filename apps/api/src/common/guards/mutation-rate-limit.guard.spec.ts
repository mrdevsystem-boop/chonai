import { ExecutionContext } from "@nestjs/common";
import { MutationRateLimitGuard } from "./mutation-rate-limit.guard";
import { TooManyRequestsException } from "../exceptions/too-many-requests.exception";

function mockContext(method: string, user?: { userId: string }): ExecutionContext {
  const req = { method, user };
  return {
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe("MutationRateLimitGuard (Slice 03: rate-limiting on mutating endpoints)", () => {
  let rateLimit: any;
  let config: any;
  let guard: MutationRateLimitGuard;

  beforeEach(() => {
    rateLimit = { checkAndIncrement: jest.fn() };
    config = { get: jest.fn(() => ({ limit: 60, windowSeconds: 60 })) };
    guard = new MutationRateLimitGuard(rateLimit, config);
  });

  it("never rate-limits GET requests", async () => {
    const allowed = await guard.canActivate(mockContext("GET", { userId: "u-1" }));
    expect(allowed).toBe(true);
    expect(rateLimit.checkAndIncrement).not.toHaveBeenCalled();
  });

  it("allows a POST when under the limit", async () => {
    rateLimit.checkAndIncrement.mockResolvedValue({ allowed: true, remaining: 10, retryAfterSeconds: 0 });
    const allowed = await guard.canActivate(mockContext("POST", { userId: "u-1" }));
    expect(allowed).toBe(true);
    expect(rateLimit.checkAndIncrement).toHaveBeenCalledWith("mutation-rate:u-1", 60, 60);
  });

  it("throws TooManyRequestsException once the limit is exceeded", async () => {
    rateLimit.checkAndIncrement.mockResolvedValue({ allowed: false, remaining: 0, retryAfterSeconds: 42 });
    await expect(guard.canActivate(mockContext("PATCH", { userId: "u-1" }))).rejects.toBeInstanceOf(TooManyRequestsException);
  });

  it("keys the counter per user, not globally", async () => {
    rateLimit.checkAndIncrement.mockResolvedValue({ allowed: true, remaining: 10, retryAfterSeconds: 0 });
    await guard.canActivate(mockContext("DELETE", { userId: "u-1" }));
    await guard.canActivate(mockContext("DELETE", { userId: "u-2" }));
    expect(rateLimit.checkAndIncrement).toHaveBeenNthCalledWith(1, "mutation-rate:u-1", 60, 60);
    expect(rateLimit.checkAndIncrement).toHaveBeenNthCalledWith(2, "mutation-rate:u-2", 60, 60);
  });

  it("no-ops when there is no authenticated user yet (auth guard rejects separately)", async () => {
    const allowed = await guard.canActivate(mockContext("POST", undefined));
    expect(allowed).toBe(true);
    expect(rateLimit.checkAndIncrement).not.toHaveBeenCalled();
  });
});
