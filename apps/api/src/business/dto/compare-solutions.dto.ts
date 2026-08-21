import { ArrayMaxSize, ArrayMinSize, IsArray, IsUUID } from "class-validator";

/** CHONAI_API_DB_CONTRACT.md §3: "Compare 2-3" solutions. */
export class CompareSolutionsDto {
  @IsArray()
  @ArrayMinSize(2)
  @ArrayMaxSize(3)
  @IsUUID("4", { each: true })
  solutionIds!: string[];
}
