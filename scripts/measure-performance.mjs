import { chromium } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index < 0 ? fallback : args[index + 1];
};
const baseURL = new URL(option("--base-url", "http://127.0.0.1:3215"));
if (!["localhost", "127.0.0.1", "[::1]"].includes(baseURL.hostname))
  throw new Error("This measurement script only targets a local server.");
const runs = Number(option("--runs", "3"));
if (!Number.isInteger(runs) || runs < 1 || runs > 10)
  throw new Error("Use 1 to 10 runs.");
const routes = ["/", "/products", "/login", "/admin/login"];
const output = option("--output", "test-results/performance.json");
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
};
const browser = await chromium.launch({ channel: "chrome", headless: true });
const measurements = [];
try {
  for (const route of routes) {
    // Warm server rendering without warming the browser cache.
    const warm = await fetch(new URL(route, baseURL));
    if (!warm.ok) throw new Error(`Route ${route} returned ${warm.status}.`);
    await warm.arrayBuffer();
    for (let run = 1; run <= runs; run++) {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 1,
        isMobile: true,
        hasTouch: true,
        serviceWorkers: "block",
      });
      try {
        const page = await context.newPage();
        const cdp = await context.newCDPSession(page);
        await cdp.send("Network.enable");
        await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
        await cdp.send("Network.emulateNetworkConditions", {
          offline: false,
          latency: 150,
          downloadThroughput: 200_000,
          uploadThroughput: 93_750,
        });
        await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
        const requests = new Map();
        cdp.on("Network.requestWillBeSent", ({ requestId, request, type }) => {
          requests.set(requestId, {
            type,
            url: new URL(request.url).pathname,
            bytes: 0,
          });
        });
        cdp.on(
          "Network.loadingFinished",
          ({ requestId, encodedDataLength }) => {
            const item = requests.get(requestId);
            if (item) item.bytes = encodedDataLength;
          },
        );
        await page.addInitScript(() => {
          window.__measuredVitals = { lcpMs: 0, cls: 0 };
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries())
              window.__measuredVitals.lcpMs = entry.startTime;
          }).observe({ type: "largest-contentful-paint", buffered: true });
          new PerformanceObserver((list) => {
            for (const entry of list.getEntries())
              if (!entry.hadRecentInput)
                window.__measuredVitals.cls += entry.value;
          }).observe({ type: "layout-shift", buffered: true });
        });
        await page.goto(new URL(route, baseURL).href, {
          waitUntil: "networkidle",
          timeout: 60_000,
        });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(1000);
        const timing = await page.evaluate(() => ({
          ...window.__measuredVitals,
          fcpMs:
            performance.getEntriesByName("first-contentful-paint")[0]
              ?.startTime ?? 0,
          ttfbMs: performance.getEntriesByType("navigation")[0].responseStart,
        }));
        const resources = [...requests.values()].filter(
          (item) => item.bytes > 0,
        );
        const bytesFor = (type) =>
          resources
            .filter((r) => r.type === type)
            .reduce((sum, r) => sum + r.bytes, 0);
        const result = {
          route,
          run,
          ...timing,
          jsBytes: bytesFor("Script"),
          fontBytes: bytesFor("Font"),
          cssBytes: bytesFor("Stylesheet"),
          totalBytes: resources.reduce((sum, item) => sum + item.bytes, 0),
          jsRequests: resources.filter((r) => r.type === "Script").length,
          fontRequests: resources.filter((r) => r.type === "Font").length,
          resources,
        };
        measurements.push(result);
        console.log(
          JSON.stringify({
            route,
            run,
            jsKiB: +(result.jsBytes / 1024).toFixed(1),
            fontKiB: +(result.fontBytes / 1024).toFixed(1),
            lcpMs: Math.round(result.lcpMs),
          }),
        );
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
}
const keys = [
  "jsBytes",
  "fontBytes",
  "cssBytes",
  "totalBytes",
  "jsRequests",
  "fontRequests",
  "lcpMs",
  "fcpMs",
  "cls",
  "ttfbMs",
];
const summary = routes.map((route) => {
  const samples = measurements.filter((item) => item.route === route);
  return {
    route,
    ...Object.fromEntries(
      keys.map((key) => [key, median(samples.map((s) => s[key]))]),
    ),
  };
});
await mkdir(path.dirname(output), { recursive: true });
await writeFile(
  output,
  JSON.stringify(
    {
      environment: {
        mode: "production",
        cache: "cold browser, warm server",
        browser: browser.version(),
        viewport: "390x844",
        latencyMs: 150,
        downloadBytesPerSecond: 200_000,
        cpuSlowdown: 4,
        runs,
      },
      summary,
      measurements,
    },
    null,
    2,
  ) + "\n",
);
console.log(`Saved ${output}`);
