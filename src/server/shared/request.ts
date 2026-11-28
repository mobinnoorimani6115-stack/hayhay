import { ApplicationError } from "./errors";

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  // Next.js normalizes loopback URLs internally. Use the browser-facing Host,
  // never arbitrary forwarded-host headers, when checking the target authority.
  const target = new URL(request.url);
  const host = request.headers.get("host") ?? target.host;
  const expectedOrigin = `${target.protocol}//${host}`;
  if (!origin || origin !== expectedOrigin) {
    throw new ApplicationError("FORBIDDEN", "درخواست ورود یا خروج معتبر نیست.");
  }
}

export async function readJsonBody(
  request: Request,
  maximum = 4096,
): Promise<unknown> {
  if (
    !request.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("application/json")
  ) {
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "بدنهٔ درخواست باید JSON باشد.",
    );
  }
  const reader = request.body?.getReader();
  if (!reader)
    throw new ApplicationError("VALIDATION_ERROR", "بدنهٔ درخواست خالی است.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maximum) {
        await reader.cancel();
        throw new ApplicationError(
          "BODY_TOO_LARGE",
          "درخواست بیش از حد بزرگ است.",
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    throw new ApplicationError("VALIDATION_ERROR", "JSON درخواست معتبر نیست.");
  }
}
