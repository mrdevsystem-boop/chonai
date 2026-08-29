import { Body, Controller, Post, UseGuards } from "@nestjs/common";
import { AdminAuthService } from "./admin-auth.service";
import { AdminLoginDto } from "./dto/admin-login.dto";
import { AdminForgotPasswordDto } from "./dto/admin-forgot-password.dto";
import { AdminResetPasswordDto } from "./dto/admin-reset-password.dto";
import { AdminChangePasswordDto } from "./dto/admin-change-password.dto";
import { AdminAuthGuard } from "./guards/admin-auth.guard";
import { CurrentAdmin, AuthenticatedAdmin } from "./decorators/current-admin.decorator";

@Controller("admin/auth")
export class AdminAuthController {
  constructor(private readonly adminAuth: AdminAuthService) {}

  @Post("login")
  login(@Body() dto: AdminLoginDto) {
    return this.adminAuth.login(dto.email, dto.password);
  }

  @Post("forgot-password")
  forgotPassword(@Body() dto: AdminForgotPasswordDto) {
    return this.adminAuth.forgotPassword(dto.email);
  }

  @Post("reset-password")
  resetPassword(@Body() dto: AdminResetPasswordDto) {
    return this.adminAuth.resetPassword(dto.email, dto.token, dto.newPassword);
  }

  @Post("change-password")
  @UseGuards(AdminAuthGuard)
  changePassword(@CurrentAdmin() admin: AuthenticatedAdmin, @Body() dto: AdminChangePasswordDto) {
    return this.adminAuth.changePassword(admin.adminUserId, dto.currentPassword, dto.newPassword);
  }
}
