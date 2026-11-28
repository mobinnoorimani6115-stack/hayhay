import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { AdminLoginForm } from "@/features/auth/admin-login-form";
import { getAdminActor } from "@/server/admin-session";

export default async function AdminLoginPage() {
  if (await getAdminActor()) redirect("/admin");
  return (
    <main className="admin-login-page">
      <section className="admin-login-card" aria-labelledby="admin-login-title">
        <Brand />
        <span className="section-kicker">مدیریت فروشگاه</span>
        <h1 id="admin-login-title">ورود مدیر</h1>
        <p>برای دسترسی به پنل، وارد حساب مدیر شوید.</p>
        <AdminLoginForm />
        <Link href="/" className="text-link">
          بازگشت به فروشگاه
        </Link>
      </section>
    </main>
  );
}
