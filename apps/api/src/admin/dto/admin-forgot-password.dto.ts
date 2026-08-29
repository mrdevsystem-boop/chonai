import { IsEmail } from "class-validator";

/** Phase 4 (Authentication) — Admin forgot-password, same pattern as customer ForgotPasswordDto. */
export class AdminForgotPasswordDto {
  @IsEmail()
  email!: string;
}
