import { Transform } from "class-transformer";
import { IsBoolean, IsIn, IsOptional, IsString } from "class-validator";
import { HOT_CATEGORY_SLUGS } from "../hot-categories";

export class AdminHotProductListQueryDto {
  @IsOptional()
  @IsString({ message: "Danh mục không hợp lệ" })
  @IsIn(HOT_CATEGORY_SLUGS as string[], { message: "Danh mục không hợp lệ" })
  category?: string;

  @IsOptional()
  @Transform(({ value }) => (value === "true" || value === true ? true : value === "false" || value === false ? false : value))
  @IsBoolean({ message: "includeHidden phải là true hoặc false" })
  includeHidden?: boolean;
}
