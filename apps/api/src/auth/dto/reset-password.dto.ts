import { IsEmail, IsString, MinLength } from "class-validator";
import { Transform } from "class-transformer";
import { Match } from "../../common/validators/match.decorator";
import { normalizeEmail } from "../../common/email.util";

export class ResetPasswordDto {
  @IsEmail()
  @Transform(({ value }) => normalizeEmail(value))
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
