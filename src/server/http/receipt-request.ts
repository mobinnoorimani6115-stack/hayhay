import { ApplicationError } from "../shared/errors";
import {
  MAX_RECEIPT_BYTES,
  type ReceiptUpload,
} from "../modules/payments/contracts";

export async function readReceiptUpload(
  request: Request,
): Promise<ReceiptUpload> {
  const type = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data\s*;/i.test(type))
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "تصویر رسید را با فرم ارسال کنید.",
    );
  const maximum = MAX_RECEIPT_BYTES + 16_384;
  if (Number(request.headers.get("content-length")) > maximum)
    throw new ApplicationError(
      "BODY_TOO_LARGE",
      "حداکثر حجم رسید ۵ مگابایت است.",
    );
  const reader = request.body?.getReader();
  if (!reader)
    throw new ApplicationError("VALIDATION_ERROR", "فایل رسید ارسال نشده است.");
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
          "حداکثر حجم رسید ۵ مگابایت است.",
        );
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.length;
  }
  let form: FormData;
  try {
    form = await new Request("http://receipt.invalid", {
      method: "POST",
      headers: { "content-type": type },
      body,
    }).formData();
  } catch {
    throw new ApplicationError("VALIDATION_ERROR", "فرم رسید معتبر نیست.");
  }
  const entries = [...form.entries()];
  if (
    entries.length !== 1 ||
    entries[0][0] !== "receipt" ||
    !(entries[0][1] instanceof File)
  )
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "فقط یک تصویر رسید ارسال کنید.",
    );
  const file = entries[0][1];
  if (file.size > MAX_RECEIPT_BYTES)
    throw new ApplicationError(
      "BODY_TOO_LARGE",
      "حداکثر حجم رسید ۵ مگابایت است.",
    );
  return {
    bytes: new Uint8Array(await file.arrayBuffer()),
    mimeType: file.type,
  };
}
