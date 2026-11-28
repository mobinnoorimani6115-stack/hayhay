export type ErrorCode =
  | "VALIDATION_ERROR"
  | "NOT_FOUND"
  | "DATA_INTEGRITY_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "RATE_LIMITED"
  | "CONFLICT"
  | "BODY_TOO_LARGE";

export class ApplicationError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "ApplicationError";
  }
}
