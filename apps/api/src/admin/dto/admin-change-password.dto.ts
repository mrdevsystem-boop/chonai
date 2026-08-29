import { IsString, MinLength } from "class-validator";
import { Match } from "../../common/validators/match.decorator";

/** Phase 4 (Authentication) — authenticated Admin password change. */
export class AdminChangePasswordDto {
  @IsString()
  currentPassword!: string;

  @IsString()
  @MinLength(8, { message: "newPassword must be at least 8 characters" })
  newPassword!: string;

  @IsString()
  @Match("newPassword", { message: "confirmPassword must match newPassword" })
  confirmPassword!: string;
}
