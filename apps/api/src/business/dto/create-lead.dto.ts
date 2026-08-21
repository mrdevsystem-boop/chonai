import { ArrayMinSize, ArrayUnique, Equals, IsArray, IsEmail, IsOptional, IsString, Length } from "class-validator";

/**
 * CHONAI_API_DB_CONTRACT.md §3, Owner Decision 2: the approved 7-field
 * LeadForm + consent. `needs` is chip-selected in the approved UI — this
 * DTO accepts the selected chip values as an array; BusinessService joins
 * them into the single `text` column the approved DB shape defines (no
 * array column exists or was approved). `companySizeRange`/`budgetRange`
 * are free text (Owner Decision 3 — exact enum values are not yet
 * authoritative; not validated against any fixed set here).
 */
export class CreateLeadDto {
  @IsString()
  @Length(1, 200)
  fullName!: string;

  @IsString()
  @Length(1, 32)
  phone!: string;

  @IsEmail()
  email!: string;

  @IsOptional()
  @IsString()
  @Length(0, 200)
  companyName?: string;

  @IsOptional()
  @IsString()
  companySizeRange?: string;

  @IsOptional()
  @IsString()
  budgetRange?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique()
  @IsString({ each: true })
  needs!: string[];

  /** Explicit consent gate — must be exactly `true`, never defaulted. */
  @Equals(true)
  consent!: boolean;
}
