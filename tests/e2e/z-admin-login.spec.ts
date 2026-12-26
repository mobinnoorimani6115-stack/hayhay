import { test, expect } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const credentialFile = path.join(
  process.env.LOCALAPPDATA ?? "",
  "NayPolika",
  "mysql",
  "admin-login.txt",
);
// Authentication payloads/cookies must never end up in browser traces or videos.
test.use({ trace: "off", screenshot: "off", video: "off" });

test("admin login, protected navigation, CSRF rejection, logout and session revocation work", async ({
  page,
  context,
}) => {
  test.skip(
    !existsSync(credentialFile),
    "A locally provisioned admin is needed for this browser test.",
  );
  const contents = readFileSync(credentialFile, "utf8");
  const mobile = contents.match(/^Mobile: (.+)$/m)?.[1]?.trim();
  const password = contents.match(/^Password: (.+)$/m)?.[1]?.trim();
  if (!mobile || !password)
    throw new Error("Local admin credentials are unavailable.");
  await page.goto("/admin/login");
  await page.screenshot({
    path: "docs/preview-admin-login-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "docs/preview-admin-login-mobile.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  const base = new URL(page.url()).origin;
  // No cookies are sent in this cross-origin probe, and no credentials are logged.
  const forbidden = await fetch(base + "/api/admin/login", {
    method: "POST",
    headers: {
      origin: "https://example.invalid",
      "content-type": "application/json",
    },
    body: "{}",
  });
  expect(forbidden.status).toBe(403);
  await page.evaluate(
    ({ mobile, password }) => {
      (document.querySelector("#admin-mobile") as HTMLInputElement).value =
        mobile;
      (document.querySelector("#admin-password") as HTMLInputElement).value =
        password;
    },
    { mobile, password },
  );
  await page.getByRole("button", { name: "ورود به پنل مدیریت" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.locator(".admin-notice")).toContainText(
    "مدیریت سفارش فعال است",
  );
  const cookie = (await context.cookies()).find(
    (item) => item.name === "naypolika_admin_session",
  );
  expect(Boolean(cookie?.httpOnly)).toBe(true);
  expect(Boolean(cookie?.secure)).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");
  await page.screenshot({
    path: "docs/preview-admin-desktop.png",
    fullPage: true,
  });
  await page.getByRole("link", { name: "محصولات و موجودی" }).click();
  await expect(page.locator("tbody tr")).toHaveCount(12);
  await page.getByRole("link", { name: "سفارش‌ها", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "مدیریت سفارش‌ها", exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "docs/preview-admin-mobile.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "خروج", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  expect(
    (await context.cookies()).some(
      (item) => item.name === "naypolika_admin_session",
    ),
  ).toBe(false);
  const oldSession = await fetch(base + "/admin/products", {
    redirect: "manual",
    headers: { cookie: `naypolika_admin_session=${cookie!.value}` },
  });
  expect(oldSession.status).toBe(307);
  expect(new URL(oldSession.headers.get("location")!, base).pathname).toBe(
    "/admin/login",
  );
  await page.goto("/admin/orders");
  await expect(page).toHaveURL(/\/admin\/login$/);
});
