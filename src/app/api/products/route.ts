import { listProducts } from "@/server/modules/catalog";
import { apiResponse } from "@/server/shared/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return apiResponse(() => listProducts(new URL(request.url).searchParams));
}
