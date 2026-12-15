// Visual + console QA for the rebuilt admin.
// Usage: node tools/qa.mjs <outDir> [desktop|mobile] [routes...]
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const [, , outDirArg = "qa-out", mode = "desktop", ...routeArgs] = process.argv;
const base = process.env.ADMIN_URL || "http://127.0.0.1:3000";
const outDir = path.resolve(outDirArg);
fs.mkdirSync(outDir, { recursive: true });

const chrome = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const viewport = mode === "mobile" ? { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 1366, height: 768 };
const routes = routeArgs.length
  ? routeArgs
  : ["/", "/products", "/sales", "/transfers", "/reports/sales", "/stock", "/changes", "/change-password", "/preferences", "/users", "/integrations", "/payments"];

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--lang=en-GB"],
  defaultViewport: viewport,
});
const page = await browser.newPage();
const issues = [];
page.on("console", (msg) => {
  if (msg.type() === "error") issues.push(`[console] ${msg.text()}`);
});
page.on("pageerror", (err) => issues.push(`[pageerror] ${err.message || err}`));
page.on("requestfailed", (req) => {
  const failure = req.failure()?.errorText || "";
  if (!/ERR_ABORTED/.test(failure)) issues.push(`[requestfailed] ${req.method()} ${req.url()} ${failure}`);
});
page.on("response", (res) => {
  const status = res.status();
  if (status >= 400 && !res.url().includes("/api/stations/stream")) issues.push(`[http ${status}] ${res.request().method()} ${res.url()}`);
});

await page.goto(`${base}/login`, { waitUntil: "networkidle2", timeout: 90000 });
await page.type("#username", process.env.ADMIN_USER || "admin");
await page.type("#password", process.env.ADMIN_PASS || "yosi-admin-123");
await Promise.all([page.waitForNavigation({ waitUntil: "networkidle2", timeout: 90000 }), page.click("form button")]);

function slug(route) {
  return route === "/" ? "home" : route.replace(/^\/+/, "").replace(/[^a-z0-9]+/gi, "-");
}

for (const route of routes) {
  const before = issues.length;
  try {
    await page.goto(`${base}${route}`, { waitUntil: "networkidle2", timeout: 60000 });
  } catch (err) {
    issues.push(`[nav] ${route}: ${String(err.message || err).slice(0, 200)}`);
  }
  await new Promise((resolve) => setTimeout(resolve, 1400));
  const metrics = await page.evaluate(() => {
    const doc = document.documentElement;
    const main = document.querySelector(".app-main");
    return {
      title: document.title,
      url: location.pathname + location.search,
      innerWidth: window.innerWidth,
      docScrollWidth: doc.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      mainW: main ? main.getBoundingClientRect().width : 0,
      heading: document.querySelector(".ws-title")?.textContent?.trim() || document.querySelector("h1")?.textContent?.trim() || "",
    };
  });
  const file = path.join(outDir, `${mode}-${slug(route)}.png`);
  await page.screenshot({ path: file, fullPage: false });
  const overflow = metrics.docScrollWidth > metrics.innerWidth + 2;
  console.log(`${route} -> ${metrics.heading || metrics.title} | ${metrics.url} | docOverflow=${overflow} | issues=${issues.length - before} | ${file}`);
  if (overflow) console.log(`   widths inner=${metrics.innerWidth} doc=${metrics.docScrollWidth} body=${metrics.bodyScrollWidth}`);
}

console.log(`\nTOTAL ISSUES: ${issues.length}`);
for (const issue of [...new Set(issues)].slice(0, 40)) console.log(" -", issue);
await browser.close();
