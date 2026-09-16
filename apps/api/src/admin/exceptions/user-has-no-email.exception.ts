import { BadRequestException } from "@nestjs/common";

/**
 * Feature: admin-user-password-reset (ARCHITECTURE.md §D). Thrown when an
 * Admin triggers a password reset for a user with `email = null` (a
 * phone/OTP-registered user, per USE_CASES.md §4/§6) — the underlying
 * `AuthService.forgotPassword` flow has no phone/SMS path at all, so this
 * request can never succeed. Checked BEFORE the rate-limit check and before
 * `forgotPassword` is ever called — never a silent no-op.
 */
export class UserHasNoEmailException extends BadRequestException {
  constructor() {
    super({
      code: "USER_HAS_NO_EMAIL",
      message: "Người dùng này đăng ký bằng số điện thoại, không có email để gửi liên kết đặt lại mật khẩu.",
    });
  }
}
