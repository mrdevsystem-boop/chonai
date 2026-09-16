import { HttpException, HttpStatus } from "@nestjs/common";

/** Feature: avatar-upload (ARCHITECTURE.md §G, UC-AVATARUPLOAD-05: no file selected / malformed direct call). */
export class AvatarValidationException extends HttpException {
  constructor() {
    super({ code: "VALIDATION_ERROR", message: "Vui lòng chọn một tệp ảnh." }, HttpStatus.BAD_REQUEST);
  }
}
