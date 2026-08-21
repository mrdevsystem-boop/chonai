import { ArrayMaxSize, ArrayMinSize, IsArray, IsUUID } from "class-validator";

/** CHONAI_API_DB_CONTRACT.md §1: "Compare 2-4" products. */
export class CompareProductsDto {
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(4)
  @IsUUID("4", { each: true })
  productIds!: string[];
}
