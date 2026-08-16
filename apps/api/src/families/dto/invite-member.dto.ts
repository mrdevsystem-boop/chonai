import { IsString, Matches } from "class-validator";
import { Transform } from "class-transformer";
import { normalizePhone } from "../../common/phone.util";

export class InviteMemberDto {
  @IsString()
  @Transform(({ value }) => normalizePhone(value))
  @Matches(/^\+[0-9]{8,15}$/, { message: "phone must be a valid phone number" })
  phone!: string;
}
