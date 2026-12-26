"use client";

import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import { Plus, Minus, X, ShoppingBag } from "lucide-react";
import { useCart } from "@/features/cart/client";
import { minimumQuantity, lineTotal } from "@/features/cart";
import { number, toman } from "@/lib/format";
import type { CatalogProduct, ProductVariant } from "../model/types";
import { QuickSelect } from "./quick-select";

export function QuickPurchase({ product }: { product: CatalogProduct }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [variantId, setVariantId] = useState(product.variants[0].id);
  const minimum = minimumQuantity(product.kind);
  const [quantity, setQuantity] = useState(String(minimum));
  const [message, setMessage] = useState("");
  const { add, items } = useCart();
  const inCart = items.some((line) => line.variantId === variantId);
  const variant = product.variants.find((item) => item.id === variantId)!;
  const remaining = (item: ProductVariant) =>
    item.stock -
    (items.find((line) => line.variantId === item.id)?.quantity ?? 0);
  const max = remaining(variant);
  const count = Number(quantity);
  const valid = Number.isSafeInteger(count) && count >= minimum && count <= max;
  const total =
    Number.isSafeInteger(count) && count >= minimum && count <= variant.stock
      ? lineTotal(variant.priceToman, count)
      : null;
  const available = product.variants.some((item) => item.stock >= minimum);
  const angles = [
    ...new Set(
      product.variants
        .map((item) => item.angleDeg)
        .filter((value) => value !== undefined),
    ),
  ];
  const sizes = [
    ...new Set(
      product.variants
        .filter((item) => item.angleDeg === variant.angleDeg)
        .map((item) => item.diameterMm),
    ),
  ];
  const thicknesses = [
    ...new Set(
      product.variants
        .filter(
          (item) =>
            item.angleDeg === variant.angleDeg &&
            item.diameterMm === variant.diameterMm,
        )
        .map((item) => item.thicknessMm)
        .filter((value) => value !== undefined),
    ),
  ];
  function choose(matches: ProductVariant[]) {
    const next =
      matches.find((item) => remaining(item) >= minimum) ?? matches[0];
    if (!next) return;
    setVariantId(next.id);
    setQuantity(String(minimum));
    setMessage("");
  }
  useLayoutEffect(() => {
    if (!open) return;
    function position() {
      if (!panel.current || !trigger.current) return;
      const rect = trigger.current.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = panel.current;
      const left = Math.max(
        12,
        Math.min(rect.left, window.innerWidth - width - 12),
      );
      const preferredTop =
        rect.top >= height + 24 ? rect.top - height - 10 : rect.bottom + 10;
      const top = Math.max(
        12,
        Math.min(preferredTop, window.innerHeight - height - 12),
      );
      Object.assign(panel.current.style, {
        left: `${left}px`,
        top: `${top}px`,
        visibility: "visible",
      });
    }
    position();
    panel.current
      ?.querySelector<HTMLButtonElement>('[role="combobox"]')
      ?.focus({ preventScroll: true });
    const observer = new ResizeObserver(position);
    if (panel.current) observer.observe(panel.current);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [open]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inCart) return;
    if (!valid) {
      setMessage("تعداد را با توجه به حداقل خرید و موجودی انتخاب کنید.");
      return;
    }
    const error = add(variant.id, count);
    setMessage(error ?? "");
    if (!error) {
      requestAnimationFrame(() => {
        panel.current
          ?.querySelector<HTMLAnchorElement>('a[href="/cart"]')
          ?.focus({ preventScroll: true });
      });
    }
  }
  return (
    <>
      <button
        ref={trigger}
        type="button"
        className="product-add"
        popoverTarget={id}
        aria-label={`انتخاب مدل ${product.name}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={!available}
      >
        <Plus size={21} />
      </button>
      <div
        id={id}
        ref={panel}
        popover="auto"
        role="dialog"
        aria-label={`انتخاب ${product.name}`}
        className="quick-purchase"
        onToggle={(event) => {
          const shown = event.currentTarget.matches(":popover-open");
          if (shown) choose(product.variants);
          else event.currentTarget.style.visibility = "hidden";
          setOpen(shown);
        }}
      >
        {open && (
          <>
            <div className="quick-purchase-heading">
              <div>
                <h3>{product.name}</h3>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="بستن انتخاب محصول"
                onClick={() => {
                  panel.current?.hidePopover();
                  trigger.current?.focus();
                }}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={submit}>
              <div className="quick-purchase-options">
                {angles.length > 0 && (
                  <QuickSelect
                    label="زاویهٔ اتصال"
                    value={variant.angleDeg!}
                    options={angles.map((angle) => ({
                      value: angle,
                      text: `${number(angle)} درجه`,
                    }))}
                    onChange={(angle) =>
                      choose(
                        product.variants.filter(
                          (item) => item.angleDeg === angle,
                        ),
                      )
                    }
                  />
                )}
                <QuickSelect
                  label="سایز محصول"
                  value={variant.diameterMm}
                  options={sizes.map((size) => ({
                    value: size,
                    text: size ? `${number(size)} میلی‌متر` : "تک‌عددی",
                  }))}
                  onChange={(size) =>
                    choose(
                      product.variants.filter(
                        (item) =>
                          item.angleDeg === variant.angleDeg &&
                          item.diameterMm === size,
                      ),
                    )
                  }
                />
                {thicknesses.length > 0 && (
                  <QuickSelect
                    label="ضخامت محصول"
                    value={variant.thicknessMm!}
                    options={thicknesses.map((thickness) => ({
                      value: thickness,
                      text: `${number(thickness)} میلی‌متر`,
                    }))}
                    onChange={(thickness) =>
                      choose(
                        product.variants.filter(
                          (item) =>
                            item.diameterMm === variant.diameterMm &&
                            item.angleDeg === variant.angleDeg &&
                            item.thicknessMm === thickness,
                        ),
                      )
                    }
                  />
                )}
              </div>
              <label
                htmlFor={`${id}-quantity`}
                className="quick-quantity-label"
              >
                تعداد {product.kind === "pipe" ? "شاخه" : "عدد"}
              </label>
              <div className="quick-quantity-row">
                <div className="quantity-control">
                  <button
                    type="button"
                    aria-label="افزایش تعداد"
                    disabled={!Number.isSafeInteger(count) || count >= max}
                    onClick={() => {
                      setQuantity(String(count + 1));
                      setMessage("");
                    }}
                  >
                    <Plus size={16} />
                  </button>
                  <input
                    id={`${id}-quantity`}
                    type="number"
                    min={minimum}
                    max={Math.max(minimum, max)}
                    step={1}
                    required
                    value={quantity}
                    onChange={(event) => {
                      setQuantity(event.target.value);
                      setMessage("");
                    }}
                  />
                  <button
                    type="button"
                    aria-label="کاهش تعداد"
                    disabled={!Number.isSafeInteger(count) || count <= minimum}
                    onClick={() => {
                      setQuantity(String(count - 1));
                      setMessage("");
                    }}
                  >
                    <Minus size={16} />
                  </button>
                </div>
              </div>
              <div className="quick-purchase-total">
                <span>جمع قیمت</span>
                <strong>{total === null ? "—" : toman(total)}</strong>
              </div>
              {inCart ? (
                <Link href="/cart" className="button button-yellow">
                  <ShoppingBag size={18} />
                  مشاهده سبد خرید
                </Link>
              ) : (
                <button
                  type="submit"
                  className="button button-yellow"
                  disabled={!valid}
                >
                  افزودن به سبد خرید
                </button>
              )}
              <div role="status" className="form-error">
                {message}
              </div>
            </form>
          </>
        )}
      </div>
    </>
  );
}
