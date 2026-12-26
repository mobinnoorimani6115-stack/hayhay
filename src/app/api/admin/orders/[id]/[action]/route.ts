import { cookies } from "next/headers";
import { approveReceipt } from "@/server/workflows/receipt-approval";
import { ADMIN_COOKIE } from "@/server/modules/identity";
import { quoteShipping, cancelOrder } from "@/server/workflows/checkout";
import { apiResponse } from "@/server/shared/http";
import { ApplicationError } from "@/server/shared/errors";
import { assertSameOrigin, readJsonBody } from "@/server/shared/request";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; action: string }> },
) {
  return apiResponse(async () => {
    assertSameOrigin(request);
    const { id, action } = await params,
      token = (await cookies()).get(ADMIN_COOKIE)?.value;
    const input = await readJsonBody(request),
      key = request.headers.get("idempotency-key");
    if (action === "quote") return quoteShipping(token, id, input, key);
    if (action === "cancel") return cancelOrder(token, id, input, key);
    if (action === "approve-receipt")
      return approveReceipt(token, id, input, key);
    throw new ApplicationError("NOT_FOUND", "مسیر پیدا نشد.");
  });
}
