import { HttpException, HttpStatus } from "@nestjs/common";

/**
 * Structured business-error codes for the accept-invitation feature
 * (ARCHITECTURE.md Revision 4 §E) — same `{code, message}` HttpException
 * payload shape as the existing `TooManyRequestsException`
 * (common/exceptions/too-many-requests.exception.ts), which
 * `HttpExceptionFilter` already knows how to surface as
 * `{ error: { code, message, requestId } }` without any filter changes.
 *
 * Messages are the exact Vietnamese copy from USE_CASES.md §8, copied
 * verbatim, not paraphrased — §8 AC1 requires all four business errors be
 * distinguishable from one another (in particular, `INVITATION_DECLINED`
 * must never read like `INVITATION_ALREADY_USED`).
 */
export class InvitationNotFoundException extends HttpException {
  constructor() {
    super({ code: "INVITATION_NOT_FOUND", message: "Không tìm thấy lời mời này." }, HttpStatus.NOT_FOUND);
  }
}

export class InvitationDeclinedException extends HttpException {
  constructor() {
    super(
      { code: "INVITATION_DECLINED", message: "Lời mời này đã bị từ chối và không thể chấp nhận." },
      HttpStatus.CONFLICT
    );
  }
}

export class InvitationExpiredException extends HttpException {
  constructor() {
    super({ code: "INVITATION_EXPIRED", message: "Lời mời đã hết hạn." }, HttpStatus.CONFLICT);
  }
}

export class InvitationAlreadyUsedException extends HttpException {
  constructor() {
    super(
      { code: "INVITATION_ALREADY_USED", message: "Lời mời này đã được sử dụng hoặc không còn hiệu lực." },
      HttpStatus.CONFLICT
    );
  }
}
