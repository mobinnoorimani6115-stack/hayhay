import { test, expect } from "@playwright/test";
import { randomUUID, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import sharp from "sharp";
test.use({ trace: "off", screenshot: "off", video: "off" });
test("customer registers, orders, receives shipping quote and reaches bank transfer", async ({
  page,
  browser,
}) => {
  test.setTimeout(45000);
  const fullName = "Checkout browser test " + randomUUID();
  const mobile =
    "09" +
    String(
      Number.parseInt(randomBytes(6).toString("hex"), 16) % 1_000_000_000,
    ).padStart(9, "0");
  const password = randomBytes(24).toString("base64url");
  const adminContext = await browser.newContext();
  let adminCookie = "";
  let adminTestToken = "";
  try {
    await page.goto("/products/pvc-sewage-pipe");
    await page.getByRole("button", { name: "افزودن به سبد خرید" }).click();
    await page.goto("/checkout");
    await expect(page).toHaveURL(/\/login\?/);
    await page.getByRole("button", { name: "ثبت‌نام", exact: true }).click();
    await page.locator("input[name=fullName]").fill(fullName);
    await page.evaluate(
      ({ mobile, password }) => {
        (document.querySelector("#mobile") as HTMLInputElement).value = mobile;
        (document.querySelector("#password") as HTMLInputElement).value =
          password;
      },
      { mobile, password },
    );
    await page.locator("form.login-form button[type=submit]").click();
    await expect(page).toHaveURL((url) => url.pathname === "/account");
    await expect(page.getByTestId("profile-name")).toHaveText(fullName);
    await expect(page.getByTestId("profile-mobile")).toHaveText(mobile);
    const accountResponse = await page.reload();
    expect(accountResponse?.headers()["cache-control"]).toContain("no-store");
    await expect(page.getByTestId("profile-name")).toHaveText(fullName);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page
      .getByRole("button", { name: "خروج از حساب", exact: true })
      .click();
    await expect(page).toHaveURL((url) => url.pathname === "/login");
    await page.locator("#mobile").fill(mobile);
    await page.locator("#password").fill(password);
    await page.locator("form.login-form button[type=submit]").click();
    await expect(page).toHaveURL((url) => url.pathname === "/account");
    await expect(page.getByTestId("profile-mobile")).toHaveText(mobile);
    await page.goto("/account?next=%2Fcheckout");
    await page
      .getByRole("link", { name: "ادامهٔ ثبت سفارش", exact: true })
      .click();
    await expect(page).toHaveURL((url) => url.pathname === "/checkout");
    const logout = await page.request.post("/api/auth/logout", {
      headers: { Origin: "http://127.0.0.1:3100" },
    });
    expect(logout.status()).toBe(200);
    await page.goto("/login?next=%2Fcheckout");
    await page.locator("#mobile").fill(mobile);
    await page.locator("#password").fill(password);
    await page.locator("form.login-form button[type=submit]").click();
    await expect(page).toHaveURL((url) => url.pathname === "/checkout");
    await expect(
      page.getByRole("heading", { name: "خلاصهٔ سفارش", exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: "docs/preview-checkout.png",
      fullPage: true,
    });
    await page.getByLabel("نام گیرنده", { exact: true }).fill("گیرندهٔ آزمایشی");
    await page.getByLabel("موبایل گیرنده", { exact: true }).fill(mobile);
    await page.getByLabel("استان", { exact: true }).fill("تهران");
    await page.getByLabel("شهر", { exact: true }).fill("تهران");
    await page
      .getByLabel("نشانی کامل", { exact: true })
      .fill("نشانی آزمایشی؛ بدون ارسال واقعی");
    await page
      .getByLabel("کد پستی ده‌رقمی", { exact: true })
      .fill("1234567890");
    await page
      .getByRole("button", { name: "ثبت سفارش و درخواست هزینهٔ حمل" })
      .click();
    await expect(page).toHaveURL(/\/orders\/[a-f0-9-]{36}$/);
    const orderId = new URL(page.url()).pathname.split("/").pop()!,
      base = new URL(page.url()).origin;
    await expect(page.locator(".order-status")).toContainText(
      "در انتظار اعلام",
    );
    adminTestToken = execFileSync(
      process.execPath,
      [
        "--conditions=react-server",
        "--import",
        "tsx",
        "tests/helpers/admin-test-session.ts",
        "create",
      ],
      {
        cwd: process.cwd(),
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      },
    ).trim();
    adminCookie = "naypolika_admin_session=" + adminTestToken;
    expect(Boolean(adminCookie)).toBe(true);
    await adminContext.addCookies([
      {
        url: base,
        name: "naypolika_admin_session",
        value: adminCookie.slice(adminCookie.indexOf("=") + 1),
        httpOnly: true,
        secure: true,
        sameSite: "Lax",
      },
    ]);
    const adminPage = await adminContext.newPage();
    await adminPage.goto(base + "/admin/orders/" + orderId);
    await adminPage.getByLabel("هزینهٔ حمل (تومان)").fill("250000");
    await adminPage
      .getByRole("button", { name: "اعلام هزینهٔ حمل", exact: true })
      .click();
    await expect(adminPage.locator(".order-status")).toContainText(
      "نیازمند تأیید",
    );
    await page.getByRole("button", { name: "به‌روزرسانی وضعیت" }).click();
    await page
      .getByRole("button", { name: "تأیید مبلغ نهایی و ادامه به کارت‌به‌کارت" })
      .click();
    await expect(
      page.getByRole("heading", { name: "اطلاعات کارت‌به‌کارت", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".order-status")).toContainText(
      "آمادهٔ کارت‌به‌کارت",
    );
    await expect(page.locator(".transfer-card")).toBeVisible();
    expect(
      await page
        .locator(".transfer-card")
        .evaluate(
          (element) => element.textContent?.replace(/\s/g, "").length === 16,
        ),
    ).toBe(true);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const receiptImage = await sharp({
      create: { width: 48, height: 48, channels: 3, background: "white" },
    })
      .png()
      .toBuffer();
    await page.getByLabel("تصویر رسید واریزی", { exact: true }).setInputFiles({
      name: "receipt-test.png",
      mimeType: "image/png",
      buffer: receiptImage,
    });
    await page
      .getByRole("button", { name: "ارسال رسید برای بررسی", exact: true })
      .click();
    await expect(page.locator(".order-status")).toContainText(
      "در انتظار بررسی مدیر",
    );
    await expect(
      page.getByRole("link", { name: "دریافت تصویر رسید", exact: true }),
    ).toBeVisible();
    await adminPage.reload();
    const receiptLink = adminPage.getByRole("link", {
      name: "دریافت تصویر رسید",
      exact: true,
    });
    await expect(receiptLink).toBeVisible();
    const href = await receiptLink.getAttribute("href");
    const download = await fetch(base + href, {
      headers: { cookie: adminCookie },
    });
    expect(download.status).toBe(200);
    expect(download.headers.get("content-type")).toBe("image/webp");
    expect(download.headers.get("cache-control")).toContain("no-store");
    const anonymous = await fetch(base + href);
    expect(anonymous.status).toBe(401);
    await page.goto("/account");
    await expect(
      page.getByRole("heading", { name: "حساب کاربری", exact: true }),
    ).toBeVisible();
    await adminPage
      .getByRole("button", { name: "تأیید رسید و سفارش", exact: true })
      .click();
    await expect(adminPage.locator(".order-status")).toContainText(
      "پرداخت تأیید شد",
    );
    await page.bringToFront();
    await expect(
      page.getByRole("link", { name: "مشاهدهٔ سفارش تأییدشده", exact: true }),
    ).toBeVisible({ timeout: 20000 });
    await expect(page.locator(".order-confirmed-label")).toContainText(
      "این سفارش شما تأیید شده است",
    );
    await page.reload();
    await expect(
      page.getByRole("link", { name: "مشاهدهٔ سفارش تأییدشده", exact: true }),
    ).toHaveCount(1);
    await page
      .getByRole("link", { name: "مشاهدهٔ سفارش تأییدشده", exact: true })
      .click();
    await expect(page.locator(".order-approved")).toContainText(
      "سفارش شما تأیید شد",
    );
    expect((await fetch(base + "/api/account/notifications")).status).toBe(401);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (adminCookie)
      await fetch(base + "/api/admin/logout", {
        method: "POST",
        headers: { origin: base, cookie: adminCookie },
        redirect: "manual",
      });
  } finally {
    await adminContext.close();
    if (adminTestToken)
      execFileSync(
        process.execPath,
        [
          "--conditions=react-server",
          "--import",
          "tsx",
          "tests/helpers/admin-test-session.ts",
          "revoke",
        ],
        {
          cwd: process.cwd(),
          env: { ...process.env, CHECKOUT_ADMIN_TEST_TOKEN: adminTestToken },
          stdio: "pipe",
        },
      );
    execFileSync(
      process.execPath,
      [
        "--conditions=react-server",
        "--import",
        "tsx",
        "tests/helpers/cleanup-checkout.ts",
      ],
      {
        cwd: process.cwd(),
        env: { ...process.env, CHECKOUT_TEST_NAME: fullName },
        stdio: "pipe",
      },
    );
  }
});
