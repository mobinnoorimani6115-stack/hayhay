import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, authenticateAdmin } from "./modules/identity";

// React memoizes within one server render, never across users or requests.
export const getAdminActor = cache(async () => {
  return authenticateAdmin((await cookies()).get(ADMIN_COOKIE)?.value);
});

export async function requireAdmin() {
  const actor = await getAdminActor();
  if (!actor) redirect("/admin/login");
  return actor;
}
