import { randomUUID } from "node:crypto";
import { ApplicationError } from "./errors";
import { isDatabaseUnavailable } from "./database-errors";

const statuses = {
  VALIDATION_ERROR: 400,
  NOT_FOUND: 404,
  DATA_INTEGRITY_ERROR: 500,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  RATE_LIMITED: 429,
  CONFLICT: 409,
  BODY_TOO_LARGE: 413,
} as const;

/** Never send driver messages, connection URLs or arbitrary error text to clients. */
export async function apiResponse(
  work: () => Promise<unknown>,
): Promise<Response> {
  const requestId = randomUUID();
  const headers = { "Cache-Control": "no-store", "X-Request-Id": requestId };
  try {
    return Response.json({ data: await work() }, { headers });
  } catch (error) {
    if (!(error instanceof ApplicationError) && isDatabaseUnavailable(error)) {
      const code = "SERVICE_UNAVAILABLE";
      console.error(JSON.stringify({ requestId, code }));
      return Response.json(
        {
          error: {
            code,
            message:
              "اتصال به پایگاه داده موقتاً برقرار نیست. کمی بعد دوباره تلاش کنید.",
            requestId,
          },
        },
        { status: 503, headers },
      );
    }
    const status =
      error instanceof ApplicationError ? statuses[error.code] : 500;
    const code =
      status === 500 ? "INTERNAL_ERROR" : (error as ApplicationError).code;
    const message =
      status === 500
        ? "خطایی در سرویس رخ داد."
        : (error as ApplicationError).message;
    if (status === 500) console.error(JSON.stringify({ requestId, code }));
    return Response.json(
      { error: { code, message, requestId } },
      { status, headers },
    );
  }
}
