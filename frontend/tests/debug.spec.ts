import { expect, test } from "@playwright/test";

test("debug login page", async ({ page }) => {
  await page.goto("/login");
  // 打印页面所有可见文本
  console.log(await page.locator("body").textContent());
  // 截图
  await page.screenshot({ path: "test-results/login-debug.png", fullPage: true });
  // 打印控制台错误
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      console.log("PAGE ERROR:", msg.text());
    }
  });
});
