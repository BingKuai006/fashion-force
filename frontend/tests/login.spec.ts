import { expect, test } from "@playwright/test";

const AUTH_KEY = "fashion-force-auth";
const CODE_SENT_KEY = "fashion-force-code-sent-at";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(([authKey, codeKey]) => {
    localStorage.removeItem(authKey);
    sessionStorage.removeItem(authKey);
    localStorage.removeItem(codeKey);
  }, [AUTH_KEY, CODE_SENT_KEY]);
});

test("login page renders second-version layout without points or right nav actions", async ({ page }) => {
  await page.goto("/login");

  await expect(page.getByText("让每一件商品")).toBeVisible();
  await expect(page.getByText("都拥有高转化视觉")).toBeVisible();
  await expect(page.getByText("从商品图、模特图到短视频与上架文案")).toBeVisible();
  await expect(page.getByText("欢迎回来")).toBeVisible();
  await expect(page.getByText("积分")).toHaveCount(0);
  // 使用 exact: true 精确匹配单独的"登录"按钮，不匹配"登录工作台"、"微信登录"等
  await expect(page.getByRole("button", { name: "登录", exact: true })).toHaveCount(0);

  const hero = page.locator('img[alt="Fashion Force 登录背景"]');
  await expect(hero).toBeVisible();
  await expect(hero).toHaveAttribute("src", "/images/fashion-force-home-hero2.jpg");
});

test("clicking brand logo from login page returns to home", async ({ page }) => {
  await page.goto("/login");
  // 点击品牌链接（不是文案中的 FASHION FORCE）
  await page.getByRole("link", { name: "FASHION FORCE" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("code login validates phone and fixed verification code", async ({ page }) => {
  await page.goto("/login");

  await page.getByRole("button", { name: "获取验证码" }).click();
  await expect(page.getByText("请输入手机号")).toBeVisible();

  await page.getByPlaceholder("请输入手机号").fill("123");
  await page.getByRole("button", { name: "获取验证码" }).click();
  await expect(page.getByText("请输入正确的手机号")).toBeVisible();

  await page.getByPlaceholder("请输入手机号").fill("13800138000");
  await page.getByRole("button", { name: "获取验证码" }).click();
  await expect(page.getByRole("button", { name: /后重试/ })).toBeVisible();

  await page.getByPlaceholder(/请输入 123456/).fill("111111");
  await page.getByRole("button", { name: "登录工作台" }).click();
  await expect(page.getByText("验证码错误，请输入 123456")).toBeVisible();

  await page.getByPlaceholder(/请输入 123456/).fill("123456");
  await page.getByRole("button", { name: "登录工作台" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("用户 8000")).toBeVisible();
});

test("password login works with any non-empty password", async ({ page }) => {
  await page.goto("/login");

  await page.getByRole("button", { name: "密码登录" }).click();
  await page.getByPlaceholder("请输入手机号").fill("13800138000");
  await page.getByPlaceholder("请输入密码").fill("anything");
  await page.getByRole("button", { name: "登录工作台" }).click();

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("用户 8000")).toBeVisible();
});

test("remember option controls localStorage versus sessionStorage", async ({ page }) => {
  await page.goto("/login");

  await page.getByPlaceholder("请输入手机号").fill("13800138000");
  await page.getByRole("checkbox", { name: "记住登录状态" }).uncheck();
  await page.getByPlaceholder(/请输入 123456/).fill("123456");
  await page.getByRole("button", { name: "登录工作台" }).click();
  await expect(page).toHaveURL(/\/$/);

  const storageState = await page.evaluate((key) => ({
    local: localStorage.getItem(key),
    session: sessionStorage.getItem(key),
  }), AUTH_KEY);

  expect(storageState.local).toBeNull();
  expect(storageState.session).toContain("13800138000");
});

test("countdown resumes after page reload", async ({ page }) => {
  await page.goto("/login");

  await page.getByPlaceholder("请输入手机号").fill("13800138000");
  await page.getByRole("button", { name: "获取验证码" }).click();
  await expect(page.getByRole("button", { name: /后重试/ })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: /后重试/ })).toBeVisible();
});

test("placeholder buttons show native alert dialog", async ({ page }) => {
  await page.goto("/login");

  page.once("dialog", async (dialog) => {
    expect(dialog.message()).toBe("功能开发中，敬请期待");
    await dialog.dismiss();
  });

  await page.getByRole("button", { name: "遇到问题？" }).click();
});

test("logout asks for confirmation and respects cancel", async ({ page }) => {
  await page.goto("/login");

  // Login first
  await page.getByPlaceholder("请输入手机号").fill("13800138000");
  await page.getByPlaceholder(/请输入 123456/).fill("123456");
  await page.getByRole("button", { name: "登录工作台" }).click();
  await expect(page.getByText("用户 8000")).toBeVisible();

  // Try logout -> cancel -> still logged in
  await page.getByRole("button", { name: "退出" }).click();
  await expect(page.getByText("确定要退出登录吗？")).toBeVisible();
  await page.getByRole("button", { name: "取消" }).click();
  await expect(page.getByText("用户 8000")).toBeVisible();

  // Try logout -> confirm -> logged out
  await page.getByRole("button", { name: "退出" }).click();
  await page.getByRole("button", { name: "确定退出" }).click();
  await expect(page.getByRole("button", { name: "登录" })).toBeVisible();
});

test("authenticated user visiting login page redirects to home", async ({ page }) => {
  await page.goto("/login");
  await page.getByPlaceholder("请输入手机号").fill("13800138000");
  await page.getByPlaceholder(/请输入 123456/).fill("123456");
  await page.getByRole("button", { name: "登录工作台" }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.goto("/login");
  await expect(page).toHaveURL(/\/$/);
});
