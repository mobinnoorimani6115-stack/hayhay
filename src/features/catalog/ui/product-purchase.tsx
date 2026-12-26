"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import type { CatalogProduct } from "../model/types";
import { useCart } from "@/features/cart/client";
import { minimumQuantity, lineTotal } from "@/features/cart";
import { number, toman } from "@/lib/format";

export function ProductPurchase({ product }: { product: CatalogProduct }) {
  const cartLink = useRef<HTMLAnchorElement>(null);
  const [variantId, setVariantId] = useState(product.variants[0].id);
  const variant = product.variants.find((v) => v.id === variantId)!;
  const minimum = minimumQuantity(product.kind);
  const [quantity, setQuantity] = useState(minimum);
  const [message, setMessage] = useState("");
  const { add, items } = useCart();
  const inCart = items.some((line) => line.variantId === variantId);
  const available = variant.stock >= minimum;
  function addItem() {
    if (inCart) return;
    const error = add(variant.id, quantity);
    setMessage(error ?? "");
    if (!error)
      requestAnimationFrame(() =>
        cartLink.current?.focus({ preventScroll: true }),
      );
  }
  return (
    <div className="purchase-panel">
      <fieldset>
        <legend>انتخاب مدل</legend>
        <div className="variant-options">
          {product.variants.map((item) => (
            <button
              key={item.id}
              aria-pressed={item.id === variantId}
              onClick={() => {
                setVariantId(item.id);
                setQuantity(minimum);
                setMessage("");
              }}
              className={item.id === variantId ? "selected" : ""}
            >
              {item.diameterMm
                ? `${number(item.diameterMm)} میلی‌متر`
                : "یک عدد"}
              {item.thicknessMm && (
                <small>ضخامت {number(item.thicknessMm)}</small>
              )}
            </button>
          ))}
        </div>
      </fieldset>
      <p className={available ? "stock" : "out-of-stock"}>
        <i />
        {available
          ? `${number(variant.stock)} ${product.kind === "pipe" ? "شاخه" : "عدد"} موجود`
          : "این مدل در حال حاضر ناموجود است"}
      </p>
      <div className="purchase-price">
        <span>قیمت هر {product.kind === "pipe" ? "شاخه" : "عدد"}</span>
        <strong>{toman(variant.priceToman)}</strong>
      </div>
      <label className="quantity-label" htmlFor="quantity">
        تعداد {product.kind === "pipe" ? "شاخه" : "عدد"}
      </label>
      <div className="purchase-actions">
        <div className="quantity-control">
          <button
            aria-label="افزایش تعداد"
            disabled={!available || quantity >= variant.stock}
            onClick={() => setQuantity(quantity + 1)}
          >
            <Plus size={17} />
          </button>
          <input
            id="quantity"
            type="number"
            min={minimum}
            max={variant.stock}
            value={quantity}
            onChange={(e) => setQuantity(Number(e.target.value))}
          />
          <button
            aria-label="کاهش تعداد"
            disabled={quantity <= minimum}
            onClick={() => setQuantity(quantity - 1)}
          >
            <Minus size={17} />
          </button>
        </div>
        {inCart ? (
          <Link ref={cartLink} href="/cart" className="button button-yellow">
            <ShoppingBag size={19} />
            مشاهده سبد خرید
          </Link>
        ) : (
          <button
            disabled={!available}
            onClick={addItem}
            className="button button-yellow"
          >
            <ShoppingBag size={19} />
            {available ? "افزودن به سبد خرید" : "ناموجود"}
          </button>
        )}
      </div>
      <p className="muted small">
        {product.kind === "pipe"
          ? "حداقل خرید: ۱۰ شاخه · طول هر شاخه: ۶ متر"
          : "حداقل خرید اتصالات و لوازم جانبی: ۱ عدد"}
      </p>
      {Number.isSafeInteger(quantity) &&
        quantity >= minimum &&
        quantity <= variant.stock && (
          <p className="line-total">
            جمع این مدل:{" "}
            <strong>{toman(lineTotal(variant.priceToman, quantity))}</strong>
          </p>
        )}
      <div role="status" className="form-error">
        {message}
      </div>
    </div>
  );
}
