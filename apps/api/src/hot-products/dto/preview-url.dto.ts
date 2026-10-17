import { IsNotEmpty, IsString, MaxLength } from "class-validator";
import { TrimString } from "./http-url.decorator";

/**
 * Deliberately NOT `@IsUrl`: SSRF/scheme/IP validation is done by
 * `assertSafeHttpUrl` so the user gets the precise Vietnamese reason
 * (blocked internal address vs. malformed) instead of a generic one.
 */
export class PreviewUrlDto {
  @TrimString()
  @IsString({ message: "Đường dẫn không hợp lệ" })
  @IsNotEmpty({ message: "Vui lòng nhập đường dẫn sản phẩm" })
  @MaxLength(2000, { message: "Đường dẫn tối đa 2000 ký tự" })
  url!: string;
}
