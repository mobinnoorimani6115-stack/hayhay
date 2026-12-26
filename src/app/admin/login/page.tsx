import { redirect } from "next/navigation";
import { AdminLoginScreen } from "@/features/auth/server/admin";
import { getAdminActor } from "@/server/admin-session";

export default async function Page() {
  if (await getAdminActor()) redirect("/admin");
  return <AdminLoginScreen />;
}
