import { IsEmail, IsString } from "class-validator";
import { Transform } from "class-transformer";
import { normalizeEmail } from "../../common/email.util";

export class LoginDto {
  @IsEmail()
  @Transform(({ value }) => normalizeEmail(value))
  email!: string;

  @IsString()
  password!: string;
}
