import { cookies } from "next/headers";
import { CUSTOMER_COOKIE } from "@/server/modules/identity";
import { submitReceipt } from "@/server/workflows/receipts";
import { readReceiptUpload } from "@/server/http/receipt-request";
import { apiResponse } from "@/server/shared/http";
import { assertSameOrigin } from "@/server/shared/request";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    assertSameOrigin(request);
    return submitReceipt(
      (await cookies()).get(CUSTOMER_COOKIE)?.value,
      (await params).id,
      request.headers.get("idempotency-key"),
      () => readReceiptUpload(request),
    );
  });
}
