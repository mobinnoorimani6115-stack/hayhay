import assert from "node:assert/strict";
import test from "node:test";
import { validateReceipt } from "../src/server/modules/payments/domain/receipt";
import { MAX_RECEIPT_BYTES } from "../src/server/modules/payments/contracts";
import { readReceiptUpload } from "../src/server/http/receipt-request";
import { ApplicationError } from "../src/server/shared/errors";
test("receipt policy checks actual signatures, MIME agreement and the five MiB limit", () => {
  assert.equal(
    validateReceipt(new Uint8Array([255, 216, 255, 1]), "image/jpeg"),
    "jpeg",
  );
  assert.equal(
    validateReceipt(
      new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
      "image/png",
    ),
    "png",
  );
  assert.equal(
    validateReceipt(
      new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]),
      "image/webp",
    ),
    "webp",
  );
  for (const [bytes, mime] of [
    [new Uint8Array(), "image/png"],
    [new TextEncoder().encode("<svg></svg>"), "image/png"],
    [new Uint8Array([255, 216, 255]), "image/png"],
  ] as const)
    assert.throws(() => validateReceipt(bytes, mime));
  assert.throws(
    () => validateReceipt(new Uint8Array(MAX_RECEIPT_BYTES + 1), "image/png"),
    (error) =>
      error instanceof ApplicationError && error.code === "BODY_TOO_LARGE",
  );
});
test("multipart receipt accepts exactly one file and ignores filenames as storage paths", async () => {
  const form = new FormData();
  form.append(
    "receipt",
    new File([new Uint8Array([137, 80, 78, 71])], "../../receipt.png", {
      type: "image/png",
    }),
  );
  const result = await readReceiptUpload(
    new Request("http://localhost/upload", { method: "POST", body: form }),
  );
  assert.equal(result.mimeType, "image/png");
  assert.equal(result.bytes.length, 4);
  form.append("orderId", "other");
  await assert.rejects(
    readReceiptUpload(
      new Request("http://localhost/upload", { method: "POST", body: form }),
    ),
  );
  await assert.rejects(
    readReceiptUpload(
      new Request("http://localhost/upload", {
        method: "POST",
        body: "wrong",
        headers: { "content-type": "text/plain" },
      }),
    ),
  );
});
test("chunked multipart is capped before parsing even without content-length", async () => {
  let cancelled = false;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new Uint8Array(MAX_RECEIPT_BYTES + 16_385));
    },
    cancel() {
      cancelled = true;
    },
  });
  const request = new Request("http://localhost/upload", {
    method: "POST",
    body: stream,
    duplex: "half",
    headers: { "content-type": "multipart/form-data; boundary=test" },
  } as RequestInit & { duplex: "half" });
  await assert.rejects(
    readReceiptUpload(request),
    (error) =>
      error instanceof ApplicationError && error.code === "BODY_TOO_LARGE",
  );
  assert.equal(cancelled, true);
});
