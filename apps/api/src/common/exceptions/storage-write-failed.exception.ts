import { HttpException, HttpStatus } from "@nestjs/common";

/** Feature: avatar-upload (ARCHITECTURE.md §G, UC-AVATARUPLOAD-04). Never exposes the underlying filesystem error/path to the client. */
export class StorageWriteFailedException extends HttpException {
  constructor() {
    super({ code: "STORAGE_WRITE_FAILED", message: "Không thể lưu ảnh, vui lòng thử lại sau." }, HttpStatus.INTERNAL_SERVER_ERROR);
  }
}
