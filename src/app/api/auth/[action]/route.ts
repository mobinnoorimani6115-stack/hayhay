import { cookies } from "next/headers";
import {
  CUSTOMER_COOKIE,
  loginCustomer,
  registerCustomer,
  logoutCustomer,
} from "@/server/modules/identity";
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
    const { action } = await params;
    const jar = await cookies(),
      previous = jar.get(CUSTOMER_COOKIE)?.value;
    if (action === "logout") {
      await logoutCustomer(previous);
      jar.set(CUSTOMER_COOKIE, "", {
        path: "/",
        maxAge: 0,
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
      });
      return { authenticated: false };
    }
    if (action !== "login" && action !== "register")
      throw new ApplicationError("NOT_FOUND", "مسیر پیدا نشد.");
    const session = await (
      action === "login" ? loginCustomer : registerCustomer
    )(await readJsonBody(request), previous);
    jar.set(CUSTOMER_COOKIE, session.token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 8 * 3600,
      expires: session.expiresAt,
    });
    return { authenticated: true };
  });
}
