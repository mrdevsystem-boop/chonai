import { IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { HOT_CATEGORY_SLUGS } from "../hot-categories";
import { EmptyStringToNull, IsHttpUrl, TrimString } from "./http-url.decorator";

const MAX_MONEY = 999_999_999_999;

/** Admin manual product (`source='manual'`). Mirrors the optional fields the Admin form can prefill from `preview-url`. */
export class CreateHotProductDto {
  @TrimString()
  @IsString({ message: "Tên sản phẩm không hợp lệ" })
  @IsNotEmpty({ message: "Tên sản phẩm không được để trống" })
  @MaxLength(300, { message: "Tên sản phẩm tối đa 300 ký tự" })
  name!: string;

  @TrimString()
  @IsHttpUrl("Link ảnh phải là đường dẫn http(s) hợp lệ")
  imageUrl!: string;

  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Giá bán phải là số" })
  @Min(1, { message: "Giá bán phải lớn hơn 0" })
  @Max(MAX_MONEY, { message: "Giá bán quá lớn" })
  price!: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Giá gốc phải là số" })
  @Min(1, { message: "Giá gốc phải lớn hơn 0" })
  @Max(MAX_MONEY, { message: "Giá gốc quá lớn" })
  listPrice?: number | null;

  @IsIn(HOT_CATEGORY_SLUGS as string[], { message: "Danh mục không hợp lệ" })
  categorySlug!: string;

  /** Canonical, NON-affiliate product page URL. */
  @TrimString()
  @IsHttpUrl("Link sản phẩm phải là đường dẫn http(s) hợp lệ")
  productUrl!: string;

  /** Optional — "điền sau khi có link affiliate". Empty string = none. */
  @IsOptional()
  @EmptyStringToNull()
  @IsHttpUrl("Link affiliate phải là đường dẫn http(s) hợp lệ")
  affiliateUrlOverride?: string | null;

  @IsOptional()
  @EmptyStringToNull()
  @IsString({ message: "Thương hiệu không hợp lệ" })
  @MaxLength(120, { message: "Thương hiệu tối đa 120 ký tự" })
  brand?: string | null;

  @IsOptional()
  @EmptyStringToNull()
  @IsString({ message: "Tên người bán không hợp lệ" })
  @MaxLength(160, { message: "Tên người bán tối đa 160 ký tự" })
  sellerName?: string | null;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 }, { message: "Điểm đánh giá phải là số" })
  @Min(0, { message: "Điểm đánh giá từ 0 đến 5" })
  @Max(5, { message: "Điểm đánh giá từ 0 đến 5" })
  rating?: number | null;

  @IsOptional()
  @IsInt({ message: "Số đánh giá phải là số nguyên" })
  @Min(0, { message: "Số đánh giá không được âm" })
  @Max(2_000_000_000, { message: "Số đánh giá quá lớn" })
  reviewCount?: number;

  @IsOptional()
  @IsInt({ message: "Số lượt bán phải là số nguyên" })
  @Min(0, { message: "Số lượt bán không được âm" })
  @Max(2_000_000_000, { message: "Số lượt bán quá lớn" })
  soldCount?: number | null;
}
