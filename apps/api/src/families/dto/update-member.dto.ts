import { IsEnum, IsOptional } from "class-validator";
import { FamilyRole } from "../../database/entities/family-member.entity";

export class UpdateMemberDto {
  @IsOptional()
  @IsEnum(FamilyRole)
  role?: FamilyRole;
}
