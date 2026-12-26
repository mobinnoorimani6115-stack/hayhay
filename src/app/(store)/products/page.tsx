import type { Metadata } from "next";
import { CatalogScreen } from "@/features/catalog/server";

export const metadata: Metadata = { title: "محصولات" };
export default function Page() {
  return <CatalogScreen />;
}
