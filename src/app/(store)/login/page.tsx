import type { Metadata } from "next";
import { CustomerLoginScreen } from "@/features/auth/server";

export const metadata: Metadata = { title: "ورود به حساب کاربری" };
export default function Page() {
  return <CustomerLoginScreen />;
}
