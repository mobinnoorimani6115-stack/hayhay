import { expect, test } from "@playwright/test";

for (const route of ["/", "/admin/login"]) {
  test(`cold ${route} keeps local fonts and JavaScript within transfer budgets`, async ({
    page,
  }) => {
    await page.goto(route, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    const sizes = await page.evaluate(() => {
      const resources = performance.getEntriesByType(
        "resource",
      ) as PerformanceResourceTiming[];
      const scripts = resources.filter((entry) =>
        new URL(entry.name).pathname.endsWith(".js"),
      );
      const fonts = resources.filter((entry) =>
        new URL(entry.name).pathname.endsWith(".woff2"),
      );
      return {
        js: scripts.reduce((sum, entry) => sum + entry.encodedBodySize, 0),
        fonts: fonts.reduce((sum, entry) => sum + entry.encodedBodySize, 0),
        fontCount: fonts.length,
        localFonts: fonts.every(
          (entry) => new URL(entry.name).origin === location.origin,
        ),
      };
    });
    expect(sizes.js).toBeGreaterThan(0);
    // Fast desktop navigation may also prefetch the visible customer-login link.
    const scriptBudgetKiB = route === "/" ? 210 : 160;
    expect(sizes.js).toBeLessThan(scriptBudgetKiB * 1024);
    expect(sizes.fonts).toBeGreaterThan(0);
    expect(sizes.fonts).toBeLessThan(90 * 1024);
    expect(sizes.fontCount).toBe(2);
    expect(sizes.localFonts).toBe(true);
  });
}
