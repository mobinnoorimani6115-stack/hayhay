import { getProductBySlug } from "@/server/modules/catalog";
import { apiResponse } from "@/server/shared/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  return apiResponse(async () => getProductBySlug((await context.params).slug));
}
