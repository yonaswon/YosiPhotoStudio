// Interaction QA: opens the main dialogs and exercises key actions, with screenshots.
// Usage: node tools/qa-flows.mjs <outDir> [desktop|mobile]
import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer-core";

const [, , outDirArg = "qa-flows", mode = "desktop"] = process.argv;
const base = process.env.ADMIN_URL || "http://127.0.0.1:3000";
const outDir = path.resolve(outDirArg);
fs.mkdirSync(outDir, { recursive: true });
const chrome = process.env.CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const viewport = mode === "mobile" ? { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { width: 1366, height: 768 };

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--lang=en-GB"],
  defaultViewport: viewport,
});
const page = await browser.newPage();
const issues = [];
page.on("console", (msg) => { if (msg.type() === "error") issues.push(`[console] ${msg.text()}`); });
page.on("pageerror", (err) => issues.push(`[pageerror] ${err.message || err}`));
page.on("response", (res) => { if (res.status() >= 400 && !res.url().includes("/api/stations/stream")) issues.push(`[http ${res.status()}] ${res.request().method()} ${res.url()}`); });
page.on("dialog", async (dialog) => { try { await dialog.accept(); } catch { /* ignore */ } });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function shot(name) {
  const file = path.join(outDir, `${mode}-${name}.png`);
  await page.screenshot({ path: file, fullPage: false });
  console.log("  shot:", file);
}
async function clickText(text, selector = "button, a") {
  const handle = await page.evaluateHandle((text, selector) => {
    const els = [...document.querySelectorAll(selector)];
    return els.find((el) => (el.innerText || el.textContent || "").trim().toLowerCase().includes(text.toLowerCase()) && !el.disabled && el.offsetParent !== null) || null;
  }, text, selector);
  const el = handle.asElement();
  if (!el) throw new Error(`not found: ${text}`);
  await el.click();
}
async function waitFor(sel, timeout = 8000) {
  await page.waitForSelector(sel, { timeout });
}
async function step(name, fn) {
  const before = issues.length;
  try {
    await fn();
    console.log(`${name}: ok (issues ${issues.length - before})`);
  } catch (err) {
    console.log(`${name}: FAILED - ${String(err.message || err).slice(0, 240)}`);
  }
}

await page.goto(`${base}/login`, { waitUntil: "networkidle2", timeout: 90000 });
await page.type("#username", process.env.ADMIN_USER || "admin");
await page.type("#password", process.env.ADMIN_PASS || "yosi-admin-123");
await Promise.all([page.waitForNavigation({ waitUntil: "networkidle2", timeout: 90000 }), page.click("form button")]);

if (mode === "mobile") {
  await step("mobile sidebar drawer", async () => {
    await page.goto(`${base}/`, { waitUntil: "networkidle2" });
    await sleep(800);
    await page.click(".app-menu-btn");
    await sleep(500);
    await shot("sidebar-drawer");
    await page.click(".app-sidebar-close");
    await sleep(300);
  });
  await step("mobile sales invoice dialog", async () => {
    await page.goto(`${base}/sales`, { waitUntil: "networkidle2" });
    await sleep(1400);
    const link = await page.$(".ws-grid tbody tr.clickable a.btnx");
    if (!link) throw new Error("no sales row");
    await link.click();
    await waitFor(".dlg");
    await sleep(900);
    await shot("sales-invoice-dialog");
    await page.keyboard.press("Escape");
    await sleep(400);
  });
  await step("mobile transfers detail", async () => {
    await page.goto(`${base}/transfers?transfer=7`, { waitUntil: "networkidle2" });
    await sleep(1800);
    await waitFor(".dlg");
    await shot("transfer-detail");
    const scroll = await page.evaluate(() => { const b = document.querySelector(".dlg-body"); return b ? b.scrollHeight : 0; });
    console.log("   detail scrollHeight:", scroll);
  });
  await step("mobile add cash dialog", async () => {
    await page.goto(`${base}/transfers`, { waitUntil: "networkidle2" });
    await sleep(1200);
    await clickText("Add cash for costs");
    await waitFor(".dlg");
    await sleep(400);
    await shot("add-cash-dialog");
  });
  console.log(`\nTOTAL ISSUES: ${issues.length}`);
  for (const issue of [...new Set(issues)].slice(0, 30)) console.log(" -", issue);
  await browser.close();
  process.exit(0);
}

/* ------------------------------------------------ desktop flows */
await step("transfers list + detail dialogs", async () => {
  await page.goto(`${base}/transfers`, { waitUntil: "networkidle2" });
  await sleep(1400);
  await clickText("Transfers…");
  await waitFor(".dlg");
  await sleep(900);
  await shot("transfers-list-dialog");
  const dialogs = await page.$$(".dlg");
  const top = dialogs[dialogs.length - 1];
  const firstRow = await top.$(".ws-grid tbody tr.clickable");
  await firstRow.click();
  await sleep(250);
  const opened = await page.evaluate(() => {
    const footBtn = [...document.querySelectorAll(".dlg-foot button")].find((b) => b.textContent.includes("See details"));
    if (!footBtn) return "no footer button";
    footBtn.click();
    return "clicked";
  });
  console.log("   footer See details:", opened);
  await sleep(1500);
  await shot("transfer-detail-dialog");
  const titles = await page.evaluate(() => [...document.querySelectorAll(".dlg-title")].map((el) => el.textContent));
  console.log("   dialog titles:", JSON.stringify(titles));
  const closes = await page.$$(".dlg .dlg-close");
  await closes[closes.length - 1].click();
  await sleep(700);
  await shot("transfers-list-after-detail-close");
  await page.keyboard.press("Escape");
  await sleep(400);
});

await step("add cash for costs", async () => {
  await page.goto(`${base}/transfers`, { waitUntil: "networkidle2" });
  await sleep(1200);
  const before = await page.evaluate(() => document.querySelector(".ct-cash-amount, .ws-card")?.innerText?.slice(0, 80) || "");
  await clickText("Add cash for costs");
  await waitFor(".dlg");
  await sleep(300);
  await page.type(".dlg input[type=number]", "250");
  const noteInput = await page.$(".dlg input[type=text], .dlg textarea");
  if (noteInput) await noteInput.type("QA test cash for lab costs");
  await shot("add-cash-dialog");
  await clickText("Record cash");
  await sleep(1500);
  const after = await page.evaluate(() => document.querySelector(".ct-cash-amount, .ws-card")?.innerText?.slice(0, 80) || "");
  console.log("   cash header before:", before.replace(/\n/g, " | "));
  console.log("   cash header after :", after.replace(/\n/g, " | "));
  await shot("transfers-after-add-cash");
});

await step("sales invoice + payment history + complete", async () => {
  await page.goto(`${base}/sales`, { waitUntil: "networkidle2" });
  await sleep(1500);
  const link = await page.$(".ws-grid tbody tr.clickable a.btnx");
  if (!link) throw new Error("no sales row link");
  await link.click();
  await waitFor(".dlg");
  await sleep(1100);
  await shot("sales-invoice-dialog");
  await page.keyboard.press("Escape");
  await sleep(600);
  // select the 2nd row and open Activities -> Payment history
  const rows = await page.$$(".ws-grid tbody tr.clickable");
  await rows[1].click();
  await sleep(250);
  await page.evaluate(() => {
    const b = [...document.querySelectorAll("button.rb-btn")].find((el) => (el.textContent || "").includes("Activities"));
    b?.click();
  });
  await sleep(300);
  await page.evaluate(() => {
    const b = [...document.querySelectorAll(".rb-menu-item")].find((el) => (el.textContent || "").includes("Payment history"));
    b?.click();
  });
  await sleep(1100);
  await shot("sales-payment-history");
  const closeBtn = await page.$(".dlg .dlg-close");
  if (closeBtn) await closeBtn.click();
  await sleep(400);
});

await step("sales show collectables + clear", async () => {
  await page.goto(`${base}/sales`, { waitUntil: "networkidle2" });
  await sleep(1300);
  await page.select(".rb-select:nth-of-type(1)", "Daily").catch(() => {});
  const selects = await page.$$(".rb-select");
  // selects order: DateCriteria(0), Payment(1), SalesView(2)
  if (selects[2]) await selects[2].select("All collectables");
  await sleep(200);
  await clickText("Show");
  await sleep(1200);
  await shot("sales-collectables");
});

await step("products dialogs", async () => {
  await page.goto(`${base}/products`, { waitUntil: "networkidle2" });
  await sleep(1300);
  await clickText("New");
  await waitFor(".dlg");
  await sleep(400);
  await shot("product-new-dialog");
  await page.keyboard.press("Escape");
  await sleep(400);
  const row = await page.$(".ws-grid tbody tr.clickable");
  await row.click();
  await sleep(200);
  await clickText("Product Costs");
  await waitFor(".dlg");
  await sleep(500);
  await shot("product-costs-dialog");
  await page.keyboard.press("Escape");
  await sleep(300);
});

await step("stock dialogs", async () => {
  await page.goto(`${base}/stock`, { waitUntil: "networkidle2" });
  await sleep(1400);
  await clickText("Adjustment");
  await waitFor(".dlg");
  await sleep(400);
  await shot("stock-adjustment-dialog");
  await page.keyboard.press("Escape");
  await sleep(400);
  await clickText("Add", "button.rb-btn");
  await waitFor(".dlg");
  await sleep(400);
  await shot("stock-add-dialog");
  await page.keyboard.press("Escape");
  await sleep(300);
});

await step("stock transactions tab", async () => {
  await page.goto(`${base}/stock?tab=transactions`, { waitUntil: "networkidle2" });
  await sleep(1600);
  await shot("stock-transactions-tab");
});

await step("sales report product tab", async () => {
  await page.goto(`${base}/reports/sales`, { waitUntil: "networkidle2" });
  await sleep(1400);
  await clickText("Product Sales", ".ws-tab");
  await sleep(700);
  await shot("sales-report-product-tab");
});

await step("settings dialogs", async () => {
  await page.goto(`${base}/integrations`, { waitUntil: "networkidle2" });
  await sleep(1200);
  await clickText("Business rules");
  await waitFor(".dlg");
  await sleep(500);
  await shot("business-rules-dialog");
  await page.keyboard.press("Escape");
  await sleep(400);

  await page.goto(`${base}/preferences`, { waitUntil: "networkidle2" });
  await sleep(1200);
  await clickText("New category");
  await waitFor(".dlg");
  await sleep(400);
  await shot("preference-new-dialog");
  await page.keyboard.press("Escape");
  await sleep(300);

  await page.goto(`${base}/users`, { waitUntil: "networkidle2" });
  await sleep(1200);
  await clickText("New", "button.rb-btn");
  await waitFor(".dlg");
  await sleep(400);
  await shot("user-new-dialog");
  await page.keyboard.press("Escape");
});

await step("home after changes", async () => {
  await page.goto(`${base}/`, { waitUntil: "networkidle2" });
  await sleep(1300);
  await shot("home-final");
});

console.log(`\nTOTAL ISSUES: ${issues.length}`);
for (const issue of [...new Set(issues)].slice(0, 30)) console.log(" -", issue);
await browser.close();
