import { expect, test } from "@playwright/test";

test("debug login page with wait", async ({ page }) => {
  await page.goto("/login");
  await page.waitForTimeout(2000);
  
  // 获取页面 HTML
  const html = await page.content();
  console.log("PAGE HTML:", html.substring(0, 1000));
  
  // 打印所有可见文本
  console.log("\nALL TEXT:");
  console.log(await page.locator("body").textContent());
  
  // 获取所有按钮
  const buttons = await page.getByRole("button").all();
  console.log("\nBUTTON COUNT:", buttons.length);
  for (const btn of buttons) {
    console.log("BUTTON:", await btn.textContent());
  }
  
  await page.screenshot({ path: "test-results/login-debug2.png", fullPage: true });
});
