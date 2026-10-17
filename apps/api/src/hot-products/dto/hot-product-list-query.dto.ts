import { Transform, Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, Min } from "class-validator";
import { HOT_CATEGORY_SLUGS } from "../hot-categories";
import { HOT_COMPARE_MAX, HOT_LIST_LIMIT_MAX } from "../hot-products.constants";

export const HOT_SORTS = ["hot", "discount", "price_asc", "price_desc"] as const;
export type HotSort = (typeof HOT_SORTS)[number];

/** `GET /hot/products` — either `category` (a ranked list) or `ids` (a shareable compare set). */
export class HotProductListQueryDto {
  @IsOptional()
  @IsString({ message: "Danh mục không hợp lệ" })
  @IsIn(HOT_CATEGORY_SLUGS as string[], { message: "Danh mục không hợp lệ" })
  category?: string;

  @IsOptional()
  @IsIn(HOT_SORTS as unknown as string[], { message: "Cách sắp xếp không hợp lệ (hot, discount, price_asc, price_desc)" })
  sort?: HotSort;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "Số lượng phải là số nguyên" })
  @Min(1, { message: "Số lượng tối thiểu là 1" })
  @Max(HOT_LIST_LIMIT_MAX, { message: `Số lượng tối đa là ${HOT_LIST_LIMIT_MAX}` })
  limit?: number;

  /** Comma-separated product ids, e.g. `?ids=uuid1,uuid2`. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === "string" ? value.split(",").map((s) => s.trim()).filter(Boolean) : value))
  @IsArray({ message: "Danh sách sản phẩm không hợp lệ" })
  @ArrayMaxSize(HOT_COMPARE_MAX, { message: `Chỉ so sánh tối đa ${HOT_COMPARE_MAX} sản phẩm` })
  @IsUUID("all", { each: true, message: "Mã sản phẩm không hợp lệ" })
  ids?: string[];
}
