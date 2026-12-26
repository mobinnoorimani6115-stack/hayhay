import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProduct, products } from "@/features/catalog";
import { ProductScreen } from "@/features/catalog/server/product";

export function generateStaticParams() {
  return products.map(({ slug }) => ({ slug }));
}
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  return { title: getProduct((await params).slug)?.name ?? "محصول پیدا نشد" };
}
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const product = getProduct((await params).slug);
  if (!product) notFound();
  return <ProductScreen product={product} />;
}
