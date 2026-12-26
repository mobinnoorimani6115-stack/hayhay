import { AdminDashboardScreen } from "@/features/admin/server";
import { requireAdmin } from "@/server/admin-session";

export default async function Page() {
  await requireAdmin();
  return <AdminDashboardScreen />;
}
