import { IsEmail, IsString, MinLength } from "class-validator";
import { Transform } from "class-transformer";
import { Match } from "../../common/validators/match.decorator";
import { normalizeEmail } from "../../common/email.util";

export class RegisterDto {
  @IsEmail()
  @Transform(({ value }) => normalizeEmail(value))
  email!: string;

  @IsString()
  @MinLength(8, { message: "password must be at least 8 characters" })
  password!: string;

  @IsString()
  @Match("password", { message: "confirmPassword must match password" })
  confirmPassword!: string;
}
