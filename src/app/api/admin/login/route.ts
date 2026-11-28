import { cookies } from "next/headers";
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_SECONDS,
  loginAdmin,
} from "@/server/modules/identity";
import { apiResponse } from "@/server/shared/http";
import { assertSameOrigin, readJsonBody } from "@/server/shared/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  return apiResponse(async () => {
    assertSameOrigin(request);
    const input = await readJsonBody(request);
    const jar = await cookies();
    const session = await loginAdmin(input, jar.get(ADMIN_COOKIE)?.value);
    jar.set(ADMIN_COOKIE, session.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: ADMIN_SESSION_SECONDS,
      expires: session.expiresAt,
    });
    return { authenticated: true };
  });
}
