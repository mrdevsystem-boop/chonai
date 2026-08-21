import { IsString, Length } from "class-validator";

/** CHONAI_API_DB_CONTRACT.md §3: POST /ai/business/advisor. */
export class AssessBusinessDto {
  @IsString()
  @Length(1, 2000)
  needs!: string;
}
