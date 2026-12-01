import { chromium } from "playwright";
const browser = await chromium.launch();
const mob = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await mob.goto("http://127.0.0.1:3000/zh-CN/articles/top-5-asian-online-casinos-2026", { waitUntil: "networkidle" });
await mob.waitForTimeout(3000);
const info = await mob.evaluate(() => {
  const ham = document.querySelector('button[aria-controls="mobile-nav"]');
  const flag = document.querySelector('header button[aria-haspopup="true"]');
  const bell = document.querySelector('header button[aria-label*="通知"], header button[aria-label*="Notification"]');
  const r = (el) => el ? { vis: el.offsetParent !== null, rect: JSON.stringify(el.getBoundingClientRect()), aria: el.getAttribute("aria-label"), expanded: el.getAttribute("aria-expanded") } : null;
  return { ham: r(ham), flag: r(flag), bell: r(bell), scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth };
});
console.log(JSON.stringify(info, null, 1));
// click hamburger via DOM and observe
await mob.evaluate(() => document.querySelector('button[aria-controls="mobile-nav"]').click());
await mob.waitForTimeout(500);
console.log("after DOM ham click, mobile-nav present:", await mob.evaluate(() => !!document.querySelector("#mobile-nav")), "expanded:", await mob.evaluate(() => document.querySelector('button[aria-controls="mobile-nav"]').getAttribute("aria-expanded")));
// click flag via DOM
await mob.evaluate(() => document.querySelector('header button[aria-haspopup="true"]').click());
await mob.waitForTimeout(500);
console.log("after DOM flag click, menu present:", await mob.evaluate(() => !!document.querySelector('header [role="menu"]')));
// click bell via DOM
await mob.evaluate(() => document.querySelector('header button[aria-label*="通知"], header button[aria-label*="Notification"]').click());
await mob.waitForTimeout(1000);
console.log("after DOM bell click, url:", mob.url());
await browser.close();
