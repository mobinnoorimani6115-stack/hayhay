import { cookies } from "next/headers";
import { ADMIN_COOKIE, logoutAdmin } from "@/server/modules/identity";
import { apiResponse } from "@/server/shared/http";
import { assertSameOrigin } from "@/server/shared/request";

export const runtime = "nodejs";
export async function POST(request: Request) {
  const result = await apiResponse(async () => {
    assertSameOrigin(request);
    const jar = await cookies();
    await logoutAdmin(jar.get(ADMIN_COOKIE)?.value);
    jar.set(ADMIN_COOKIE, "", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return { authenticated: false };
  });
  if (!result.ok) return result;
  return new Response(null, {
    status: 303,
    headers: {
      Location: "/admin/login",
      "Cache-Control": "no-store",
      "X-Request-Id": result.headers.get("x-request-id")!,
    },
  });
}
