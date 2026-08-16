import { IsString, Length, Matches } from "class-validator";
import { Transform } from "class-transformer";
import { normalizePhone } from "../../common/phone.util";

export class VerifyOtpDto {
  @IsString()
  @Transform(({ value }) => normalizePhone(value))
  @Matches(/^\+[0-9]{8,15}$/, { message: "phone must be a valid phone number" })
  phone!: string;

  @IsString()
  @Length(6, 6)
  code!: string;
}
