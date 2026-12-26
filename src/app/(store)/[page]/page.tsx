import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getInformation, informationSlugs } from "@/features/storefront";
import { InformationScreen } from "@/features/storefront/server";

export function generateStaticParams() {
  return informationSlugs.map((page) => ({ page }));
}
export async function generateMetadata({
  params,
}: {
  params: Promise<{ page: string }>;
}): Promise<Metadata> {
  return {
    title: getInformation((await params).page)?.title ?? "صفحه پیدا نشد",
  };
}
export default async function Page({
  params,
}: {
  params: Promise<{ page: string }>;
}) {
  const item = getInformation((await params).page);
  if (!item) notFound();
  return <InformationScreen item={item} />;
}
