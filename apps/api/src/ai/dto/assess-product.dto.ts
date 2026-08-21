import { IsUUID } from "class-validator";

/** CHONAI_API_DB_CONTRACT.md §1: POST /ai/shopping/assess. */
export class AssessProductDto {
  @IsUUID()
  productId!: string;
}
