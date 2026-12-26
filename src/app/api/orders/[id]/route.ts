import { cookies } from "next/headers";
import { CUSTOMER_COOKIE } from "@/server/modules/identity";
import { readOrder } from "@/server/workflows/checkout";
import { apiResponse } from "@/server/shared/http";
export const runtime = "nodejs";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return apiResponse(async () =>
    readOrder((await cookies()).get(CUSTOMER_COOKIE)?.value, (await params).id),
  );
}
