import { cookies } from "next/headers";
import { CUSTOMER_COOKIE } from "@/server/modules/identity";
import { placeOrder, previewCheckout } from "@/server/workflows/checkout";
import { apiResponse } from "@/server/shared/http";
import { ApplicationError } from "@/server/shared/errors";
import { assertSameOrigin, readJsonBody } from "@/server/shared/request";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  return apiResponse(async () => {
    assertSameOrigin(request);
    const token = (await cookies()).get(CUSTOMER_COOKIE)?.value,
      input = await readJsonBody(request, 16_384);
    const { action } = await params;
    if (action === "preview") return previewCheckout(token, input);
    if (action === "place")
      return placeOrder(token, input, request.headers.get("idempotency-key"));
    throw new ApplicationError("NOT_FOUND", "مسیر پیدا نشد.");
  });
}
