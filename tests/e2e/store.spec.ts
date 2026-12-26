import { expect, test } from "@playwright/test";

test("home is RTL, fonts load locally, and desktop layout stays within viewport", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute(
    "data-scroll-behavior",
    "smooth",
  );
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "اتصال مطمئن",
  );
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page.evaluate(() => {
      const family = getComputedStyle(document.documentElement)
        .getPropertyValue("--font-vazirmatn-arabic")
        .trim();
      return (
        Boolean(family) &&
        getComputedStyle(document.body).fontFamily.includes(
          family.replaceAll('"', "").replaceAll("'", ""),
        ) &&
        document.fonts.check(`400 14px ${family}`, "لوله و اتصالات")
      );
    }),
  ).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(errors).toEqual([]);
  await page.screenshot({
    path: "docs/preview-desktop.png",
    fullPage: true,
    style: ".deferred-section { content-visibility: visible !important; }",
  });
});

test("category, diameter, stock filter and empty result work", async ({
  page,
}) => {
  await page.goto("/products?category=pipe");
  await expect(page.locator(".product-card")).toHaveCount(2);
  await page.getByLabel("فیلتر قطر").selectOption("90");
  await expect(page.locator(".product-card")).toHaveCount(1);
  await page.getByRole("button", { name: "پاک کردن فیلترها" }).click();
  await expect(page.locator(".product-card")).toHaveCount(6);
  await page.getByLabel("لوازم جانبی", { exact: false }).check();
  await expect(page.locator(".product-card")).toHaveCount(1);
  await expect(page.locator(".product-card")).toContainText("ناموجود");
  await page.getByLabel("فقط محصولات موجود").check();
  await expect(
    page.getByRole("heading", { name: "محصولی پیدا نشد" }),
  ).toBeVisible();
});

test("search accepts Persian diameter digits and sorting changes order", async ({
  page,
}) => {
  await page.goto("/products?q=۹۰");
  await expect(page.locator(".product-card")).toHaveCount(3);
  await page.getByLabel("مرتب‌سازی:").selectOption("price-asc");
  await expect(page.locator(".product-card").first()).toContainText(
    "بوشن رابط پولیکا",
  );
});

test("cart enforces pipe minimum, stock, persists and supports fittings by one", async ({
  page,
}) => {
  await page.goto("/products/pvc-sewage-pipe");
  const quantity = page.getByLabel("تعداد شاخه", { exact: true });
  await expect(quantity).toHaveValue("10");
  await quantity.fill("9");
  await page.getByRole("button", { name: "افزودن به سبد خرید" }).click();
  await expect(page.getByRole("status")).toContainText(
    "حداقل خرید لوله ۱۰ شاخه",
  );
  await quantity.fill("241");
  await page.getByRole("button", { name: "افزودن به سبد خرید" }).click();
  await expect(page.getByRole("status")).toContainText("بیشتر از موجودی");
  await quantity.fill("10");
  await page.getByRole("button", { name: "افزودن به سبد خرید" }).click();
  await page.goto("/products/pvc-elbow-90");
  await expect(page.getByLabel("تعداد عدد", { exact: true })).toHaveValue("1");
  await page.getByRole("button", { name: "افزودن به سبد خرید" }).click();
  await page.goto("/cart");
  await expect(page.locator(".cart-line")).toHaveCount(2);
  await expect(page.locator(".cart-summary")).toContainText("۴٬۹۲۸٬۰۰۰ تومان");
  await page.reload();
  await expect(page.locator(".cart-line")).toHaveCount(2);
  await page.getByRole("button", { name: "حذف لوله پولیکا فاضلابی" }).click();
  await expect(page.locator(".cart-line")).toHaveCount(1);
});

test("unavailable product stays visible and cannot be purchased", async ({
  page,
}) => {
  await page.goto("/products/pvc-adhesive");
  await expect(
    page.getByRole("button", { name: "ناموجود", exact: true }),
  ).toBeDisabled();
});

test("customer login rejects an invalid mobile before sending credentials", async ({
  page,
}) => {
  const mutations: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") mutations.push(request.url());
  });
  await page.goto("/login");
  await page.locator("#mobile").fill("11111");
  await page.locator("#password").fill("invalid-test-input");
  await page.locator("form.login-form button[type=submit]").click();
  await expect(
    page.locator("form.login-form").getByRole("alert"),
  ).toBeVisible();
  expect(mutations).toEqual([]);
});

test("customer account requires authentication", async ({ page }) => {
  await page.goto("/account");
  await expect(page).toHaveURL(
    (url) =>
      url.pathname === "/login" && url.searchParams.get("next") === "/account",
  );
  await expect(page.locator(".account-details")).toHaveCount(0);
});

test("admin pages require login and expose no preview data before authentication", async ({
  page,
}) => {
  for (const target of ["/admin", "/admin/products", "/admin/orders"]) {
    await page.goto(target);
    await expect(page).toHaveURL(/\/admin\/login$/);
    await expect(
      page.getByRole("heading", { name: "ورود مدیر", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".admin-shell")).toHaveCount(0);
    await expect(page.locator("tbody tr")).toHaveCount(0);
  }
});

test("mobile menu and filters work without horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const path of [
    "/",
    "/products",
    "/products/pvc-sewage-pipe",
    "/login",
    "/cart",
    "/admin",
    "/admin/products",
  ]) {
    await page.goto(path);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      path,
    ).toBe(true);
    if (path === "/admin") {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: "docs/preview-admin-mobile.png",
        fullPage: true,
        style: ".deferred-section { content-visibility: visible !important; }",
      });
    }
  }
  await page.goto("/");
  await page.getByRole("button", { name: "باز کردن منو" }).click();
  await page
    .getByRole("navigation", { name: "منوی اصلی" })
    .getByRole("link", { name: "همه محصولات" })
    .click();
  await page.getByRole("button", { name: "فیلترها", exact: true }).click();
  await page.getByLabel("لوله‌های پولیکا", { exact: false }).check();
  await expect(page.locator(".product-card")).toHaveCount(2);
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: "docs/preview-mobile.png",
    fullPage: true,
    style: ".deferred-section { content-visibility: visible !important; }",
  });
});

test("unknown routes and products return 404", async ({ request }) => {
  expect((await request.get("/products/does-not-exist")).status()).toBe(404);
  expect((await request.get("/does-not-exist")).status()).toBe(404);
});
