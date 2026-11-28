import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, authenticateAdmin } from "./modules/identity";

export async function getAdminActor() {
  return authenticateAdmin((await cookies()).get(ADMIN_COOKIE)?.value);
}

export async function requireAdmin() {
  const actor = await getAdminActor();
  if (!actor) redirect("/admin/login");
  return actor;
}
