import { HttpException, HttpStatus } from "@nestjs/common";

/** Feature: avatar-upload (ARCHITECTURE.md §G, UC-AVATARUPLOAD-03). */
export class AvatarInvalidTypeException extends HttpException {
  constructor() {
    super({ code: "AVATAR_INVALID_TYPE", message: "Chỉ chấp nhận ảnh JPEG, PNG hoặc WebP." }, HttpStatus.BAD_REQUEST);
  }
}
