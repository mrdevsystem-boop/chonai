import { ExecutionContext } from "@nestjs/common";
import { TooManyRequestsException } from "../common/exceptions/too-many-requests.exception";
import { HotPublicRateLimitGuard } from "./hot-public-rate-limit.guard";

const ctx = (ip: string) => ({ switchToHttp: () => ({ getRequest: () => ({ ip, socket: {} }) }) }) as unknown as ExecutionContext;

describe("HotPublicRateLimitGuard", () => {
  it("allows a request under the limit and keys by IP", async () => {
    const rl = { checkAndIncrement: jest.fn().mockResolvedValue({ allowed: true, remaining: 5, retryAfterSeconds: 0 }) };
    await expect(new HotPublicRateLimitGuard(rl as never).canActivate(ctx("1.2.3.4"))).resolves.toBe(true);
    expect(rl.checkAndIncrement).toHaveBeenCalledWith("hot:rl:1.2.3.4", 120, 60);
  });

  it("throws 429 when the limiter denies", async () => {
    const rl = { checkAndIncrement: jest.fn().mockResolvedValue({ allowed: false, remaining: 0, retryAfterSeconds: 42 }) };
    await expect(new HotPublicRateLimitGuard(rl as never).canActivate(ctx("1.2.3.4"))).rejects.toBeInstanceOf(TooManyRequestsException);
  });

  it("fails open when Redis errors", async () => {
    const rl = { checkAndIncrement: jest.fn().mockRejectedValue(new Error("redis down")) };
    await expect(new HotPublicRateLimitGuard(rl as never).canActivate(ctx("1.2.3.4"))).resolves.toBe(true);
  });
});
