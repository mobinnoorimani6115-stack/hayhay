import { ApplicationError } from "../../../shared/errors";
import { MAX_RECEIPT_BYTES } from "../contracts";

export function validateReceipt(
  bytes: Uint8Array,
  mimeType: string,
): "jpeg" | "png" | "webp" {
  if (!bytes.length)
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "تصویر رسید را انتخاب کنید.",
    );
  if (bytes.length > MAX_RECEIPT_BYTES)
    throw new ApplicationError(
      "BODY_TOO_LARGE",
      "حداکثر حجم رسید ۵ مگابایت است.",
    );
  const signature = (values: number[], offset = 0) =>
    values.every((v, i) => bytes[offset + i] === v);
  const format = signature([255, 216, 255])
    ? "jpeg"
    : signature([137, 80, 78, 71, 13, 10, 26, 10])
      ? "png"
      : signature([82, 73, 70, 70]) && signature([87, 69, 66, 80], 8)
        ? "webp"
        : null;
  if (!format || mimeType !== `image/${format}`)
    throw new ApplicationError(
      "VALIDATION_ERROR",
      "فقط تصویر واقعی JPG، PNG یا WebP پذیرفته می‌شود.",
    );
  return format;
}
