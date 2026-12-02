// Login, open the first dashboard card drawer and screenshot it.
import puppeteer from "puppeteer-core";

const base = process.env.ADMIN_URL || "http://127.0.0.1:3000";
const file = process.argv[2] || "drawer.png";
const index = Number(process.argv[3] || 0);
const chrome = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

const browser = await puppeteer.launch({
  executablePath: chrome,
  headless: "new",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
  defaultViewport: { width: 1440, height: 1000 },
});
const page = await browser.newPage();
await page.goto(`${base}/login`, { waitUntil: "networkidle0" });
await page.type("#username", "admin");
await page.type("#password", "yosi-admin-123");
await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click("form button")]);
await page.waitForSelector(".card-button");
const cards = await page.$$(".card-button");
if (cards[index]) await cards[index].click();
await new Promise((resolve) => setTimeout(resolve, 1200));
await page.screenshot({ path: file });
console.log("saved", file);
await browser.close();
