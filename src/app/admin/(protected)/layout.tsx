import { AdminShell } from "@/components/admin-shell";
import { requireAdmin } from "@/server/admin-session";

export default async function ProtectedAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await requireAdmin();
  return <AdminShell fullName={actor.fullName}>{children}</AdminShell>;
}
