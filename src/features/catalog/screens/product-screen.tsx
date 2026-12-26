import Link from "next/link";
import { ChevronLeft, Ruler, Truck } from "lucide-react";
import { ProductPurchase } from "../ui/product-purchase";
import { ProductCard } from "../ui/product-card";
import { PipeArt } from "../ui/pipe-art";

import type { CatalogProduct } from "../model/types";
import { products } from "../fixtures/products";
import { relatedProducts } from "../model/selectors";

export default function ProductScreen({
  product,
}: {
  product: CatalogProduct;
}) {
  const related = relatedProducts(products, product);
  return (
    <div className="container page-space">
      <div className="breadcrumb">
        <Link href="/">خانه</Link>
        <ChevronLeft size={14} />
        <Link href="/products">محصولات</Link>
        <ChevronLeft size={14} />
        <span>{product.name}</span>
      </div>
      <div className="detail-grid">
        <div className="detail-art">
          <span className="section-kicker">NAY POLIKA / PVC-U</span>
          <PipeArt kind={product.art} />
          <span className="muted small">تصویر شماتیک محصول</span>
        </div>
        <div className="detail-info">
          <span className="section-kicker">{product.category}</span>
          <h1>{product.name}</h1>
          <p>{product.description}</p>
          <ProductPurchase product={product} />
          <div className="detail-notes">
            <span>
              <Truck size={18} /> هزینه حمل پیش از تأیید نهایی اعلام می‌شود.
            </span>
            <span>
              <Ruler size={18} /> مشخصات فنی را با نیاز پروژه تطبیق دهید.
            </span>
          </div>
        </div>
      </div>
      <section className="section">
        <div className="section-heading">
          <div>
            <span className="section-kicker">متناسب با قطر و نوع محصول</span>
            <h2>محصولات مرتبط</h2>
          </div>
        </div>
        <div className="product-grid">
          {related.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
        {!related.length && (
          <p className="muted">محصول مرتبطی برای این مورد در کاتالوگ نیست.</p>
        )}
      </section>
    </div>
  );
}
