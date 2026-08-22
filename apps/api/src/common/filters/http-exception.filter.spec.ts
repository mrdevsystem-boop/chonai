import { BadRequestException } from "@nestjs/common";
import { QueryFailedError } from "typeorm";
import { HttpExceptionFilter } from "./http-exception.filter";

/**
 * Slice 09 hardening: a malformed `:id` path param (e.g. the literal
 * string "connected-accounts" reaching `WHERE id = $1` on a uuid column)
 * previously surfaced as an unhandled 500 across every `:id`-param route
 * in the backend — found live by the Slice 09 contract-regression suite
 * (`test/contract-regression.e2e-spec.ts`). This locks in the fix.
 */
describe("HttpExceptionFilter", () => {
  let filter: HttpExceptionFilter;
  let res: any;
  let req: any;
  let host: any;

  beforeEach(() => {
    filter = new HttpExceptionFilter();
    res = { status: jest.fn().mockReturnThis(), json: jest.fn(), setHeader: jest.fn() };
    req = { requestId: "req-1" };
    host = { switchToHttp: () => ({ getResponse: () => res, getRequest: () => req }) };
  });

  it("maps an ordinary HttpException to the approved error envelope", () => {
    filter.catch(new BadRequestException("bad input"), host);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: { code: "BAD_REQUEST", message: "bad input", requestId: "req-1" } });
  });

  it("maps a Postgres invalid-uuid QueryFailedError (22P02) to 400 BAD_REQUEST, never a raw 500", () => {
    const driverError = { code: "22P02", message: 'invalid input syntax for type uuid: "connected-accounts"' };
    const exception = new QueryFailedError("SELECT * FROM ai_memory_entries WHERE id = $1", ["connected-accounts"], driverError as never);

    filter.catch(exception, host);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: { code: "BAD_REQUEST", message: "Invalid identifier", requestId: "req-1" } });
    // Never leak the raw SQL/parameters into the client-facing response.
    const [[body]] = res.json.mock.calls;
    expect(JSON.stringify(body)).not.toContain("SELECT");
    expect(JSON.stringify(body)).not.toContain("connected-accounts");
  });

  it("still falls through to a generic 500 for a QueryFailedError with a different Postgres code", () => {
    const driverError = { code: "23505", message: "duplicate key value violates unique constraint" };
    const exception = new QueryFailedError("INSERT ...", [], driverError as never);

    filter.catch(exception, host);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: { code: "INTERNAL_ERROR", message: "Internal server error", requestId: "req-1" } });
  });

  it("falls through to a generic 500 for an unrecognized error, never leaking a stack trace to the client", () => {
    filter.catch(new Error("something exploded"), host);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: { code: "INTERNAL_ERROR", message: "Internal server error", requestId: "req-1" } });
  });
});
