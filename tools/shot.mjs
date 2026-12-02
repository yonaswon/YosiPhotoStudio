// Screenshots the admin dashboard for visual QA.
// Usage: node tools/shot.mjs <path> <file.png> [width] [height]
import puppeteer from "puppeteer-core";

const [, , path = "/", file = "shot.png", width = "1440", height = "900"] = process.argv;
const base = process.env.ADMIN_URL || "http://127.0.0.1:3000";
const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
  defaultViewport: { width: Number(width), height: Number(height) },
});
const page = await browser.newPage();
const errors = [];
page.on("console", (msg) => {
  if (msg.type() === "error") errors.push(msg.text());
});
page.on("pageerror", (err) => errors.push(String(err)));

await page.goto(`${base}/login`, { waitUntil: "networkidle0" });
const user = process.env.ADMIN_USER || "admin";
const pass = process.env.ADMIN_PASS || "yosi-admin-123";
await page.type("#username", user);
await page.type("#password", pass);
await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click("form button")]);

if (path !== "/") {
  await page.goto(`${base}${path}`, { waitUntil: "networkidle0" });
}
await new Promise((resolve) => setTimeout(resolve, 700));
await page.screenshot({ path: file, fullPage: false });
console.log("saved", file, "errors:", errors.slice(0, 5));
await browser.close();

