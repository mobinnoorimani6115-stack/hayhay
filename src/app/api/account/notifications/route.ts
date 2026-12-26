import { cookies } from "next/headers";
import { CUSTOMER_COOKIE } from "@/server/modules/identity";
import { listNotifications } from "@/server/modules/notifications";
import { apiResponse } from "@/server/shared/http";
export const runtime = "nodejs";
export async function GET() {
  return apiResponse(async () =>
    listNotifications((await cookies()).get(CUSTOMER_COOKIE)?.value),
  );
}
