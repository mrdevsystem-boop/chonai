import { HttpException, HttpStatus } from "@nestjs/common";

export class TooManyRequestsException extends HttpException {
  constructor(retryAfterSeconds: number) {
    super(
      { code: "RATE_LIMITED", message: `Too many requests. Try again in ${retryAfterSeconds}s.`, retryAfterSeconds },
      HttpStatus.TOO_MANY_REQUESTS
    );
  }
}
