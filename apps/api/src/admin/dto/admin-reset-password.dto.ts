import { IsEmail, IsString, MinLength } from "class-validator";
import { Match } from "../../common/validators/match.decorator";

/** Phase 4 (Authentication) — Admin reset-password, same pattern as customer ResetPasswordDto. */
export class AdminResetPasswordDto {
  @IsEmail()
  email!: string;

  @IsString()
  token!: string;

  @IsString()
  @MinLength(8, { message: "newPassword must be at least 8 characters" })
  newPassword!: string;

  @IsString()
  @Match("newPassword", { message: "confirmPassword must match newPassword" })
  confirmPassword!: string;
}
