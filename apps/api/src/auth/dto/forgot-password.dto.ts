import { IsEmail } from "class-validator";
import { Transform } from "class-transformer";
import { normalizeEmail } from "../../common/email.util";

export class ForgotPasswordDto {
  @IsEmail()
  @Transform(({ value }) => normalizeEmail(value))
  email!: string;
}
