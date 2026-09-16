import { HttpException, HttpStatus } from "@nestjs/common";

/** Feature: avatar-upload (ARCHITECTURE.md §G, UC-AVATARUPLOAD-02). */
export class AvatarTooLargeException extends HttpException {
  constructor(maxSizeMb: number) {
    super({ code: "AVATAR_TOO_LARGE", message: `Ảnh vượt quá dung lượng cho phép (tối đa ${maxSizeMb}MB).` }, HttpStatus.BAD_REQUEST);
  }
}
