import { expect, test } from "@playwright/test";

test("product page replaces add with cart link, preserves it on reload and resets for another variant", async ({
  page,
}) => {
  await page.goto("/products/pvc-sewage-pipe");
  const purchase = page.locator(".purchase-panel");
  await purchase
    .getByRole("button", { name: "افزودن به سبد خرید", exact: true })
    .click();
  await expect(page.locator(".cart-notification")).toBeVisible();
  await expect(
    purchase.getByRole("button", { name: "افزودن به سبد خرید", exact: true }),
  ).toHaveCount(0);
  await expect(
    purchase.getByRole("link", { name: "مشاهده سبد خرید", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "بستن اعلان سبد خرید" }).click();
  await expect(page.locator(".cart-notification")).not.toBeVisible();
  await page.reload();
  await expect(
    purchase.getByRole("link", { name: "مشاهده سبد خرید", exact: true }),
  ).toBeVisible();
  await purchase.locator(".variant-options button").nth(1).click();
  await expect(
    purchase.getByRole("button", { name: "افزودن به سبد خرید", exact: true }),
  ).toBeVisible();
  await purchase.locator(".variant-options button").first().click();
  await purchase
    .getByRole("link", { name: "مشاهده سبد خرید", exact: true })
    .click();
  await expect(page.locator(".cart-line")).toHaveCount(1);
  await page.getByRole("button", { name: "حذف لوله پولیکا فاضلابی" }).click();
  await page.goto("/products/pvc-sewage-pipe");
  await expect(
    purchase.getByRole("button", { name: "افزودن به سبد خرید", exact: true }),
  ).toBeVisible();
});

test("failed cart storage keeps the add action and never announces success", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new Error("Storage unavailable");
    };
  });
  await page.goto("/products/pvc-elbow-90");
  await page
    .getByRole("button", { name: "افزودن به سبد خرید", exact: true })
    .click();
  await expect(page.locator(".purchase-panel .form-error")).toContainText(
    "ذخیره‌سازی مرورگر در دسترس نیست",
  );
  await expect(page.locator(".cart-notification")).not.toBeVisible();
  await expect(
    page
      .locator(".purchase-panel")
      .getByRole("button", { name: "افزودن به سبد خرید", exact: true }),
  ).toBeVisible();
});

test("card plus selects size, angle and quantity and adds exact variants without leaving the page", async ({
  page,
}) => {
  await page.goto("/");
  const trigger = page.getByRole("button", {
    name: "انتخاب مدل لوله پولیکا فاضلابی",
    exact: true,
  });
  await trigger.click();
  const pipe = page.getByRole("dialog", {
    name: "انتخاب لوله پولیکا فاضلابی",
    exact: true,
  });
  await expect(pipe).toBeVisible();
  await expect(page).toHaveURL((url) => url.pathname === "/");
  await pipe.getByRole("combobox", { name: "سایز محصول", exact: true }).click();
  await pipe.getByRole("option", { name: "۹۰ میلی‌متر", exact: true }).click();
  await expect(
    pipe.getByRole("combobox", { name: "ضخامت محصول", exact: true }),
  ).toContainText("۳ میلی‌متر");
  const quantity = pipe.getByLabel("تعداد شاخه", { exact: true });
  await expect(quantity).toHaveValue("10");
  await pipe.getByRole("button", { name: "افزایش تعداد", exact: true }).click();
  await expect(quantity).toHaveValue("11");
  await pipe.getByRole("combobox", { name: "سایز محصول", exact: true }).click();
  await pipe.getByRole("option", { name: "۹۰ میلی‌متر", exact: true }).click();
  await expect(quantity).toHaveValue("11");
  await quantity.fill("9");
  await expect(
    pipe.getByRole("button", { name: "افزودن به سبد خرید", exact: true }),
  ).toBeDisabled();
  await quantity.fill("181");
  await expect(
    pipe.getByRole("button", { name: "افزودن به سبد خرید", exact: true }),
  ).toBeDisabled();
  await quantity.fill("12");
  await pipe
    .getByRole("button", { name: "افزودن به سبد خرید", exact: true })
    .click();
  await expect(page.locator(".cart-notification")).toContainText(
    "به سبد خرید اضافه شد",
  );
  await expect(
    pipe.getByRole("button", { name: "افزودن به سبد خرید", exact: true }),
  ).toHaveCount(0);
  await expect(
    pipe.getByRole("link", { name: "مشاهده سبد خرید", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pipe).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await page
    .getByRole("button", {
      name: "انتخاب مدل زانو ۹۰ درجه پولیکا",
      exact: true,
    })
    .click();
  const elbow = page.getByRole("dialog", {
    name: "انتخاب زانو ۹۰ درجه پولیکا",
    exact: true,
  });
  await expect(
    elbow.getByRole("combobox", { name: "زاویهٔ اتصال", exact: true }),
  ).toContainText("۹۰ درجه");
  await elbow
    .getByRole("combobox", { name: "سایز محصول", exact: true })
    .click();
  await elbow.getByRole("option", { name: "۹۰ میلی‌متر", exact: true }).click();
  await elbow.getByLabel("تعداد عدد", { exact: true }).fill("3");
  await elbow
    .getByRole("button", { name: "افزودن به سبد خرید", exact: true })
    .click();
  await elbow
    .getByRole("link", { name: "مشاهده سبد خرید", exact: true })
    .click();
  await expect(page.locator(".cart-line")).toHaveCount(2);
  await page.reload();
  const lines = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("naypolika:sample-cart:v1") ?? "[]"),
  );
  expect(lines).toEqual([
    { variantId: "v2", quantity: 12 },
    { variantId: "v5", quantity: 3 },
  ]);
});

test("quick purchase stays inside the mobile viewport, dismisses outside and respects remaining stock", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/products");
  await page
    .getByRole("button", {
      name: "انتخاب مدل سه‌راهی ۴۵ درجه پولیکا",
      exact: true,
    })
    .click();
  const popup = page.getByRole("dialog", {
    name: "انتخاب سه‌راهی ۴۵ درجه پولیکا",
    exact: true,
  });
  await expect(popup).toBeVisible();
  await expect(
    popup.getByRole("combobox", { name: "زاویهٔ اتصال", exact: true }),
  ).toContainText("۴۵ درجه");
  const bounds = await popup.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(375);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(812);
  const sizeMenu = popup.getByRole("combobox", {
    name: "سایز محصول",
    exact: true,
  });
  await sizeMenu.click();
  await expect(
    popup.getByRole("option", { name: "۱۱۰ میلی‌متر", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await page.screenshot({
    path: "test-results/quick-purchase-mobile.png",
    fullPage: false,
  });
  await sizeMenu.press("Escape");
  await expect(popup).toBeVisible();
  await expect(sizeMenu).toHaveAttribute("aria-expanded", "false");
  await sizeMenu.press("ArrowDown");
  await sizeMenu.press("Enter");
  await expect(sizeMenu).toContainText("۱۶۰ میلی‌متر");
  await expect(sizeMenu).toHaveAttribute("aria-expanded", "false");
  await popup.getByLabel("تعداد عدد", { exact: true }).fill("45");
  await popup
    .getByRole("button", { name: "افزودن به سبد خرید", exact: true })
    .click();
  const notice = page.locator(".cart-notification");
  await expect(notice).toContainText("به سبد خرید اضافه شد");
  const noticeBounds = await notice.boundingBox();
  expect(noticeBounds!.y).toBeLessThan(30);
  expect(noticeBounds!.x).toBeGreaterThanOrEqual(0);
  expect(noticeBounds!.x + noticeBounds!.width).toBeLessThanOrEqual(375);
  expect(
    await notice.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return el.contains(
        document.elementFromPoint(
          rect.x + rect.width / 2,
          rect.y + rect.height / 2,
        ),
      );
    }),
  ).toBe(true);
  await page.screenshot({ path: "test-results/cart-added-mobile.png" });
  await expect(popup.locator(".quick-purchase-total")).toContainText(
    "۱۱٬۰۲۵٬۰۰۰ تومان",
  );
  await expect(
    popup.getByRole("button", { name: "افزودن به سبد خرید", exact: true }),
  ).toHaveCount(0);
  await expect(
    popup.getByRole("link", { name: "مشاهده سبد خرید", exact: true }),
  ).toBeVisible();
  await expect(notice).not.toBeVisible({ timeout: 6000 });
  await page.mouse.click(2, 2);
  await expect(popup).not.toBeVisible();
});
