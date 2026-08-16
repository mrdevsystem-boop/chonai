import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { RequestOtpDto } from "./request-otp.dto";
import { VerifyOtpDto } from "./verify-otp.dto";

/**
 * Exercises the exact pipeline NestJS's global ValidationPipe
 * ({ transform: true }, apps/api/src/main.ts) runs: plainToInstance (applies
 * @Transform) then validate() (applies @Matches etc.) — proving equivalent
 * phone representations normalize to one identical, valid value (P1-1),
 * which is what makes them share one Redis rate-limit key downstream.
 */
describe("RequestOtpDto / VerifyOtpDto phone normalization (P1-1)", () => {
  const equivalentInputs = ["+84900000001", "84900000001", "+84 900 000 001", "84-900-000-001"];

  it.each(equivalentInputs)("RequestOtpDto normalizes %s to +84900000001 and passes validation", async (input) => {
    const dto = plainToInstance(RequestOtpDto, { phone: input });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
    expect(dto.phone).toBe("+84900000001");
  });

  it.each(equivalentInputs)("VerifyOtpDto normalizes %s to +84900000001 and passes validation", async (input) => {
    const dto = plainToInstance(VerifyOtpDto, { phone: input, code: "123456" });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
    expect(dto.phone).toBe("+84900000001");
  });

  it("still rejects a value that isn't a plausible phone number after normalization", async () => {
    const dto = plainToInstance(RequestOtpDto, { phone: "not-a-phone" });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });
});
