import { cookies } from "next/headers";
import { CUSTOMER_COOKIE } from "@/server/modules/identity";
import { confirmOrder } from "@/server/workflows/checkout";
import { apiResponse } from "@/server/shared/http";
import { assertSameOrigin, readJsonBody } from "@/server/shared/request";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () => {
    assertSameOrigin(request);
    return confirmOrder(
      (await cookies()).get(CUSTOMER_COOKIE)?.value,
      (await params).id,
      await readJsonBody(request),
      request.headers.get("idempotency-key"),
    );
  });
}
