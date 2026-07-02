# 登录页与 Mock 认证 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 实现登录页 UI、前端 Mock 认证系统、zustand 状态管理，完整对接现有导航栏和路由系统。

**Architecture:**
- zustand store 统一管理认证状态和持久化逻辑
- auth service 提供纯函数工具，封装 localStorage/sessionStorage 操作
- LoginPage 组件负责表单和交互，状态通过 authStore 注入
- Navigation 组件通过 authStore 响应式更新登录状态

**Tech Stack:** React 19, TypeScript, zustand, react-router-dom 7, Tailwind CSS 4

---

## 文件清单

| 操作 | 文件路径 | 职责 |
|------|----------|------|
| **创建** | `frontend/src/store/authStore.ts` | zustand store：登录态、提交状态、持久化 |
| **创建** | `frontend/src/services/auth.ts` | 纯函数工具：校验、存储读写、mock 登录逻辑（内联 tryCatch） |
| **创建** | `frontend/src/pages/LoginPage.tsx` | 登录页完整组件：布局、表单、切换、倒计时 |
| **创建** | `frontend/playwright.config.ts` | Playwright 本地 E2E 测试配置 |
| **创建** | `frontend/tests/login.spec.ts` | 登录页、mock 登录、导航状态、倒计时恢复测试 |
| **修改** | `frontend/package.json` | 新增 `test:e2e` 脚本 |
| **修改** | `frontend/src/App.tsx:1-83` | 新增 `/login` 路由、更新 Navigation 登录态显示 |

---

## Task 1: 添加登录流程测试骨架 (TDD 先行)

**Files:**
- Create: `frontend/playwright.config.ts`
- Create: `frontend/tests/login.spec.ts`
- Modify: `frontend/package.json`

### Step 1.1: 创建 Playwright 配置

```typescript
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  timeout: 30_000,
  expect: {
    timeout: 5_000,
  },
  use: {
    baseURL: "http://127.0.0.1:5173",
    trace: "on-first-retry",
  },
  webServer: {
    command: "npm run dev -- --host 127.0.0.1",
    url: "http://127.0.0.1:5173",
    reuseExistingServer: true,
    timeout: 60_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
```

### Step 1.2: 添加 npm 测试脚本

在 `frontend/package.json` 的 `scripts` 中增加：

```json
"test:e2e": "playwright test"
```

### Step 1.3: 写登录页 E2E 测试

```typescript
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

  await expect(page.getByRole("heading", { name: /让每一件商品/ })).toBeVisible();
  await expect(page.getByText("都拥有高转化视觉")).toBeVisible();
  await expect(page.getByText("从商品图、模特图到短视频与上架文案")).toBeVisible();
  await expect(page.getByText("欢迎回来")).toBeVisible();
  await expect(page.getByText("积分")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "登录" })).toHaveCount(0);

  const hero = page.locator('img[alt="Fashion Force 登录背景"]');
  await expect(hero).toBeVisible();
  await expect(hero).toHaveAttribute("src", "/images/fashion-force-home-hero2.jpg");
});

test("clicking brand logo from login page returns to home", async ({ page }) => {
  await page.goto("/login");
  await page.getByText("FASHION FORCE").click();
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
```

### Step 1.4: 运行测试，确认失败

Run: `cd frontend && npm run test:e2e`

Expected: FAIL，至少包含 `/login` 页面不存在、登录控件不存在或断言找不到目标元素的失败。这个失败证明测试覆盖了即将实现的行为。

### Step 1.5: Commit

```bash
git add frontend/package.json frontend/playwright.config.ts frontend/tests/login.spec.ts
git commit -m "test: add login mock auth e2e coverage"
```

---

## Task 2: 创建认证服务工具函数

**Files:**
- Create: `frontend/src/services/auth.ts`

### Step 2.1: 定义类型、常量、内联 tryCatch 工具

```typescript
export interface AuthState {
  phone: string;
  nickname: string;
  loginAt: number;
  remember: boolean;
}

export const STORAGE_KEY = "fashion-force-auth";
export const CODE_SENT_KEY = "fashion-force-code-sent-at";
export const MOCK_VERIFICATION_CODE = "123456";
export const PHONE_REGEX = /^1[3-9]\d{9}$/;

// 内联 tryCatch 避免循环依赖
function tryCatch<T, E>(fn: () => T, catchFn: (err: unknown) => E): T | E {
  try {
    return fn();
  } catch (err) {
    return catchFn(err);
  }
}
```

### Step 2.2: 登录态有效性校验函数

```typescript
export function isValidAuth(data: unknown): data is AuthState {
  if (typeof data !== "object" || data === null) return false;
  const obj = data as Record<string, unknown>;
  return (
    typeof obj.phone === "string" &&
    typeof obj.nickname === "string" &&
    typeof obj.loginAt === "number"
  );
}
```

### Step 2.3: 存储读写函数

```typescript
function safeSetItem(key: string, value: string): boolean {
  return tryCatch(
    () => {
      localStorage.setItem(key, value);
      return true;
    },
    () => false
  );
}

function safeGetItem(key: string): string | null {
  return tryCatch(
    () => localStorage.getItem(key),
    () => null
  );
}

function safeRemoveItem(key: string): boolean {
  return tryCatch(
    () => {
      localStorage.removeItem(key);
      return true;
    },
    () => false
  );
}

function safeSessionSetItem(key: string, value: string): boolean {
  return tryCatch(
    () => {
      sessionStorage.setItem(key, value);
      return true;
    },
    () => false
  );
}

function safeSessionGetItem(key: string): string | null {
  return tryCatch(
    () => sessionStorage.getItem(key),
    () => null
  );
}

function safeSessionRemoveItem(key: string): boolean {
  return tryCatch(
    () => {
      sessionStorage.removeItem(key);
      return true;
    },
    () => false
  );
}
```

### Step 2.4: 登录态读写

```typescript
export function readAuthState(): AuthState | null {
  // 优先读 localStorage，再读 sessionStorage
  const localStr = safeGetItem(STORAGE_KEY);
  const sessionStr = safeSessionGetItem(STORAGE_KEY);
  const str = localStr || sessionStr;

  if (!str) return null;

  try {
    const parsed = JSON.parse(str);
    if (isValidAuth(parsed)) {
      return parsed;
    }
    // 无效数据，清除
    safeRemoveItem(STORAGE_KEY);
    safeSessionRemoveItem(STORAGE_KEY);
  } catch {
    safeRemoveItem(STORAGE_KEY);
    safeSessionRemoveItem(STORAGE_KEY);
  }
  return null;
}

export function writeAuthState(state: AuthState): boolean {
  const str = JSON.stringify(state);
  if (state.remember) {
    // 记住登录：写入 localStorage，清除 sessionStorage 避免冲突
    safeSessionRemoveItem(STORAGE_KEY);
    return safeSetItem(STORAGE_KEY, str);
  } else {
    // 不记住：写入 sessionStorage，清除 localStorage
    safeRemoveItem(STORAGE_KEY);
    return safeSessionSetItem(STORAGE_KEY, str);
  }
}

export function clearAuthState(): void {
  safeRemoveItem(STORAGE_KEY);
  safeSessionRemoveItem(STORAGE_KEY);
}
```

### Step 2.5: 验证码倒计时相关

```typescript
export function saveCodeSentTime(): void {
  safeSetItem(CODE_SENT_KEY, String(Date.now()));
}

export function getRemainingCodeSeconds(): number {
  const sentStr = safeGetItem(CODE_SENT_KEY);
  if (!sentStr) return 0;
  const sentAt = Number(sentStr);
  const elapsed = Math.floor((Date.now() - sentAt) / 1000);
  return Math.max(0, 60 - elapsed);
}

export function clearCodeSentTime(): void {
  safeRemoveItem(CODE_SENT_KEY);
}
```

### Step 2.6: Mock 登录和验证函数

```typescript
export function validatePhone(phone: string): { valid: boolean; error?: string } {
  if (!phone) return { valid: false, error: "请输入手机号" };
  if (!PHONE_REGEX.test(phone)) return { valid: false, error: "请输入正确的手机号" };
  return { valid: true };
}

export function verifyCode(code: string): { valid: boolean; error?: string } {
  if (!code) return { valid: false, error: "请输入验证码" };
  if (code !== MOCK_VERIFICATION_CODE) return { valid: false, error: `验证码错误，请输入 ${MOCK_VERIFICATION_CODE}` };
  return { valid: true };
}

export function mockLoginWithCode(phone: string, code: string, remember: boolean): AuthState {
  const phoneCheck = validatePhone(phone);
  if (!phoneCheck.valid) throw new Error(phoneCheck.error);

  const codeCheck = verifyCode(code);
  if (!codeCheck.valid) throw new Error(codeCheck.error);

  return {
    phone,
    nickname: `用户 ${phone.slice(-4)}`,
    loginAt: Date.now(),
    remember,
  };
}

export function mockLoginWithPassword(phone: string, password: string, remember: boolean): AuthState {
  const phoneCheck = validatePhone(phone);
  if (!phoneCheck.valid) throw new Error(phoneCheck.error);

  if (!password) throw new Error("请输入密码");

  return {
    phone,
    nickname: `用户 ${phone.slice(-4)}`,
    loginAt: Date.now(),
    remember,
  };
}
```

### Step 2.7: 验证构建

Run: `cd frontend && npm run build`
Expected: TypeScript 编译通过

### Step 2.8: Commit

```bash
git add frontend/src/services/auth.ts
git commit -m "feat: add auth service utilities for mock login"
```

---

## Task 3: 创建 zustand authStore

**Files:**
- Create: `frontend/src/store/authStore.ts`

### Step 3.1: 编写 store

```typescript
import { create } from "zustand";
import {
  AuthState,
  readAuthState,
  writeAuthState,
  clearAuthState,
  mockLoginWithCode,
  mockLoginWithPassword,
  saveCodeSentTime,
  getRemainingCodeSeconds,
  clearCodeSentTime,
} from "@/services/auth";

interface AuthStoreState {
  // 登录态
  user: AuthState | null;
  isAuthenticated: boolean;

  // 提交状态
  isSubmitting: boolean;

  // 登录操作
  loginWithCode: (phone: string, code: string, remember: boolean) => Promise<void>;
  loginWithPassword: (phone: string, password: string, remember: boolean) => Promise<void>;
  logout: () => void;

  // 验证码相关
  codeRemainingSeconds: number;
  canSendCode: boolean;
  startCodeCountdown: () => void;
  clearCodeCountdown: () => void;

  // 初始化
  initialize: () => void;
}

export const useAuthStore = create<AuthStoreState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  isSubmitting: false,
  codeRemainingSeconds: 0,
  canSendCode: true,

  initialize: () => {
    const user = readAuthState();
    set({
      user,
      isAuthenticated: !!user,
      codeRemainingSeconds: getRemainingCodeSeconds(),
      canSendCode: getRemainingCodeSeconds() === 0,
    });

    // 启动倒计时轮询
    if (getRemainingCodeSeconds() > 0) {
      get().startCodeCountdown();
    }
  },

  loginWithCode: async (phone: string, code: string, remember: boolean) => {
    set({ isSubmitting: true });
    try {
      // 模拟网络延迟
      await new Promise((resolve) => setTimeout(resolve, 800));

      const user = mockLoginWithCode(phone, code, remember);
      writeAuthState(user);
      set({ user, isAuthenticated: true, isSubmitting: false });
      clearCodeSentTime();
    } catch (err) {
      set({ isSubmitting: false });
      throw err;
    }
  },

  loginWithPassword: async (phone: string, password: string, remember: boolean) => {
    set({ isSubmitting: true });
    try {
      // 模拟网络延迟
      await new Promise((resolve) => setTimeout(resolve, 800));

      const user = mockLoginWithPassword(phone, password, remember);
      writeAuthState(user);
      set({ user, isAuthenticated: true, isSubmitting: false });
    } catch (err) {
      set({ isSubmitting: false });
      throw err;
    }
  },

  logout: () => {
    clearAuthState();
    set({ user: null, isAuthenticated: false });
  },

  startCodeCountdown: () => {
    saveCodeSentTime();
    set({ codeRemainingSeconds: 60, canSendCode: false });

    const interval = setInterval(() => {
      const remaining = get().codeRemainingSeconds - 1;
      if (remaining <= 0) {
        clearInterval(interval);
        set({ codeRemainingSeconds: 0, canSendCode: true });
        clearCodeSentTime();
      } else {
        set({ codeRemainingSeconds: remaining });
      }
    }, 1000);
  },

  clearCodeCountdown: () => {
    clearCodeSentTime();
    set({ codeRemainingSeconds: 0, canSendCode: true });
  },
}));
```

### Step 3.2: 验证构建

Run: `cd frontend && npm run build`
Expected: TypeScript 编译通过，无类型错误

### Step 3.3: Commit

```bash
git add frontend/src/store/authStore.ts
git commit -m "feat: add zustand auth store for state management"
```

---

## Task 4: 创建登录页组件

**Files:**
- Create: `frontend/src/pages/LoginPage.tsx`

### Step 4.1: 组件基础结构和导入

```typescript
import { useState, useEffect } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { useAuthStore } from "@/store/authStore";
import { validatePhone, MOCK_VERIFICATION_CODE } from "@/services/auth";
import { cn } from "@/lib/utils";

const heroImage = "/images/fashion-force-home-hero2.jpg";

type LoginMode = "code" | "password";

interface FormErrors {
  phone?: string;
  code?: string;
  password?: string;
}
```

### Step 4.2: 组件主体

```typescript
export default function LoginPage() {
  const [searchParams] = useSearchParams();
  const redirect = searchParams.get("redirect") || "/";

  const {
    isAuthenticated,
    isSubmitting,
    codeRemainingSeconds,
    canSendCode,
    loginWithCode,
    loginWithPassword,
    startCodeCountdown,
    initialize,
  } = useAuthStore();

  const [loginMode, setLoginMode] = useState<LoginMode>("code");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState<FormErrors>({});

  // 初始化 store - 使用 useEffect 保证渲染后执行
  useEffect(() => {
    initialize();
  }, [initialize]);

  const handleSendCode = () => {
    const phoneCheck = validatePhone(phone);
    if (!phoneCheck.valid) {
      setErrors((prev) => ({ ...prev, phone: phoneCheck.error }));
      return;
    }
    startCodeCountdown();
  };

  const handleSubmit = async () => {
    setErrors({});

    try {
      if (loginMode === "code") {
        await loginWithCode(phone, code, remember);
      } else {
        await loginWithPassword(phone, password, remember);
      }
    } catch (err) {
      if (err instanceof Error) {
        // 根据错误信息判断是哪个字段错误
        if (err.message.includes("手机号")) {
          setErrors({ phone: err.message });
        } else if (err.message.includes("验证码")) {
          setErrors({ code: err.message });
        } else if (err.message.includes("密码")) {
          setErrors({ password: err.message });
        }
      }
    }
  };

  // 回车登录
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !isSubmitting) {
      handleSubmit();
    }
  };

  // 已登录用户跳转
  if (isAuthenticated) {
    return <Navigate to={redirect} replace />;
  }
```

### Step 4.3: JSX 渲染部分

```typescript
  return (
    <div className="min-h-screen bg-[#111111] text-white">
      {/* 背景图 */}
      <div className="fixed inset-0">
        <img
          src={heroImage}
          alt="Fashion Force 登录背景"
          className="h-full w-full object-cover object-center-top"
          style={{ objectPosition: "center top" }}
        />
        <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(8,8,8,0.72)_0%,rgba(8,8,8,0.58)_26%,rgba(8,8,8,0.34)_54%,rgba(8,8,8,0.18)_78%)]" />
        <div className="absolute inset-x-0 top-0 h-28 bg-[linear-gradient(180deg,rgba(8,8,8,0.45)_0%,rgba(8,8,8,0)_100%)]" />
        <div className="absolute inset-x-0 bottom-0 h-56 bg-[linear-gradient(180deg,rgba(17,17,17,0)_0%,rgba(17,17,17,0.24)_48%,rgba(17,17,17,0.72)_100%)]" />
      </div>

      <div className="relative z-10 flex min-h-screen">
        {/* 左侧文案区域 */}
        <div className="hidden flex-1 flex-col justify-center px-16 lg:flex">
          <h1 className="text-5xl font-semibold leading-tight tracking-[-0.02em] drop-shadow-[0_3px_22px_rgba(0,0,0,0.36)]">
            让每一件商品
            <br />
            都拥有高转化视觉
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-white/82 drop-shadow-[0_2px_14px_rgba(0,0,0,0.38)]">
            从商品图、模特图到短视频与上架文案，Fashion Force 帮助电商团队更快完成内容生产。
          </p>
        </div>

        {/* 右侧登录卡片 */}
        <div className="flex w-full flex-1 items-center justify-center p-6 lg:flex-none lg:w-[480px] lg:p-0">
          <Card className="w-full max-w-md border-white/12 bg-black/32 backdrop-blur-xl text-white">
            <CardHeader className="space-y-1 pb-8">
              <h2 className="text-2xl font-semibold tracking-tight">欢迎回来</h2>
              <p className="text-sm text-white/60">登录后进入工作台</p>
            </CardHeader>

            <CardContent className="space-y-4" onKeyDown={handleKeyDown}>
              {/* 登录方式切换 */}
              <div className="flex gap-2 rounded-lg bg-white/8 p-1">
                <button
                  type="button"
                  onClick={() => setLoginMode("code")}
                  className={cn(
                    "flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-all",
                    loginMode === "code" ? "bg-white text-[#111111] shadow-sm" : "text-white/70 hover:text-white"
                  )}
                >
                  验证码登录
                </button>
                <button
                  type="button"
                  onClick={() => setLoginMode("password")}
                  className={cn(
                    "flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-all",
                    loginMode === "password" ? "bg-white text-[#111111] shadow-sm" : "text-white/70 hover:text-white"
                  )}
                >
                  密码登录
                </button>
              </div>

              {/* 手机号输入 */}
              <div className="space-y-2">
                <label className="text-sm font-medium">手机号</label>
                <Input
                  type="tel"
                  placeholder="请输入手机号"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setErrors((prev) => ({ ...prev, phone: undefined }));
                  }}
                  maxLength={11}
                  autoFocus
                  className={cn(
                    "border-white/14 bg-white/8 text-white placeholder:text-white/38",
                    "focus:border-white/30 focus:ring-white/20",
                    errors.phone && "border-red-400/60 focus:border-red-400 focus:ring-red-400/20"
                  )}
                />
                {errors.phone && <p className="text-xs text-red-400">{errors.phone}</p>}
              </div>

              {loginMode === "code" && (
                <>
                  {/* 验证码输入 */}
                  <div className="space-y-2">
                    <label className="text-sm font-medium">验证码</label>
                    <div className="flex gap-3">
                      <Input
                        type="text"
                        placeholder={`请输入 ${MOCK_VERIFICATION_CODE}`}
                        value={code}
                        onChange={(e) => {
                          setCode(e.target.value);
                          setErrors((prev) => ({ ...prev, code: undefined }));
                        }}
                        maxLength={6}
                        className={cn(
                          "flex-1 border-white/14 bg-white/8 text-white placeholder:text-white/38",
                          "focus:border-white/30 focus:ring-white/20",
                          errors.code && "border-red-400/60 focus:border-red-400 focus:ring-red-400/20"
                        )}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        disabled={!canSendCode}
                        onClick={handleSendCode}
                        className={cn(
                          "w-28 border-white/14 bg-white/8 text-white hover:bg-white/14",
                          !canSendCode && "opacity-50 cursor-not-allowed"
                        )}
                      >
                        {canSendCode ? "获取验证码" : `${codeRemainingSeconds}s 后重试`}
                      </Button>
                    </div>
                    {errors.code && <p className="text-xs text-red-400">{errors.code}</p>}
                  </div>
                </>
              )}

              {loginMode === "password" && (
                <div className="space-y-2">
                  <label className="text-sm font-medium">密码</label>
                  <Input
                    type="password"
                    placeholder="请输入密码（任意非空即可）"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setErrors((prev) => ({ ...prev, password: undefined }));
                    }}
                    className={cn(
                      "border-white/14 bg-white/8 text-white placeholder:text-white/38",
                      "focus:border-white/30 focus:ring-white/20",
                      errors.password && "border-red-400/60 focus:border-red-400 focus:ring-red-400/20"
                    )}
                  />
                  {errors.password && <p className="text-xs text-red-400">{errors.password}</p>}
                </div>
              )}

              {/* 记住登录 */}
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    className="h-4 w-4 rounded border-white/30 bg-white/8 text-white"
                  />
                  <span className="text-sm text-white/70">记住登录状态</span>
                </label>
                <button
                  type="button"
                  onClick={() => alert("功能开发中，敬请期待")}
                  className="text-sm text-white/50 hover:text-white transition-colors"
                >
                  遇到问题？
                </button>
              </div>

              {/* 登录按钮 */}
              <Button
                type="button"
                className="w-full h-11"
                disabled={isSubmitting}
                onClick={handleSubmit}
              >
                {isSubmitting ? "登录中..." : "登录工作台"}
              </Button>

              {/* 快捷登录 - 占位 */}
              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-white/10" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-transparent px-2 text-white/38">快捷登录</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => alert("功能开发中，敬请期待")}
                  className="border-white/14 bg-white/8 text-white hover:bg-white/14"
                >
                  微信登录
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => alert("功能开发中，敬请期待")}
                  className="border-white/14 bg-white/8 text-white hover:bg-white/14"
                >
                  企业微信
                </Button>
              </div>

              {/* 注册入口 */}
              <div className="text-center text-sm text-white/48">
                还没有账号？{" "}
                <button
                  type="button"
                  onClick={() => alert("功能开发中，敬请期待")}
                  className="text-white hover:underline"
                >
                  创建账号
                </button>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
```

### Step 4.4: 验证构建

Run: `cd frontend && npm run build`
Expected: TypeScript 编译通过

### Step 4.5: Commit

```bash
git add frontend/src/pages/LoginPage.tsx
git commit -m "feat: add login page component with form and countdown"
```

---

## Task 5: 更新 App.tsx 路由和导航栏

**Files:**
- Modify: `frontend/src/App.tsx:1-83`

### Step 5.1: 更新导入和 Navigation 组件

```tsx
import { BrowserRouter, Link, Route, Routes, useLocation, useNavigate } from "react-router-dom"
import { useEffect, useState } from "react"
import HomePage from "./pages/HomePage"
import ImagePage from "./pages/ImagePage"
import VideoPage from "./pages/VideoPage"
import ClothingMotionPage from "./pages/ClothingMotionPage"
import TextPage from "./pages/TextPage"
import LoginPage from "./pages/LoginPage"
import { useAuthStore } from "./store/authStore"
import { Button } from "./components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "./components/ui/dialog"

const navItems = [
  { path: "/", label: "工作台" },
  { path: "/image", label: "商品" },
  { path: "/video", label: "创意资产" },
  { path: "/text", label: "智能洞察" },
]

function Navigation() {
  const location = useLocation()
  const navigate = useNavigate()
  const { user, isAuthenticated, logout, initialize } = useAuthStore()
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)

  // 初始化 - 使用 useEffect 保证只在挂载时执行
  useEffect(() => {
    initialize()
  }, [initialize])

  // 登录页不显示右侧内容
  const isLoginPage = location.pathname === "/login"

  const handleLogout = () => {
    logout()
    setShowLogoutConfirm(false)
  }
```

### Step 5.2: Navigation JSX 部分

```tsx
  return (
    <>
      <nav className="fixed top-0 z-50 w-full border-b border-white/10 bg-black/22 text-white backdrop-blur-xl">
        <div className="flex h-16 w-full items-center justify-between gap-4 px-5 sm:px-8 lg:px-12 2xl:px-16">
          <Link to="/" className="flex min-w-0 items-center gap-3 text-lg font-semibold">
            <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-white text-[var(--color-ink)] shadow-sm">
              <svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 48 46" fill="none" aria-hidden="true">
                <path fill="currentColor" d="M25.946 44.938c-.664.845-2.021.375-2.021-.698V33.937a2.26 2.26 0 0 0-2.262-2.262H10.287c-.92 0-1.456-1.04-.92-1.788l7.48-10.471c1.07-1.497 0-3.578-1.842-3.578H1.237c-.92 0-1.456-1.04-.92-1.788L10.013.474c.214-.297.556-.474.92-.474h28.894c.92 0 1.456 1.04.92 1.788l-7.48 10.471c-1.07 1.498 0 3.579 1.842 3.579h11.377c.943 0 1.473 1.088.89 1.83L25.947 44.94z" />
              </svg>
            </span>
            <span className="truncate leading-tight">
              FASHION
              <br className="hidden sm:block" />
              FORCE
            </span>
          </Link>

          <div className="hidden items-center gap-1 rounded-full bg-white/8 p-1 md:flex">
            {navItems.map((item) => {
              const isActive = item.path === "/" ? location.pathname === "/" : location.pathname.startsWith(item.path)

              return (
                <Link
                  key={item.path}
                  to={item.path}
                  className={`whitespace-nowrap rounded-full px-4 py-2 text-sm transition-colors ${
                    isActive ? "bg-white text-[var(--color-ink)] shadow-sm" : "text-white/72 hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              )
            })}
          </div>

          <div className="flex items-center gap-3 text-sm">
            {!isLoginPage && (
              <>
                {isAuthenticated ? (
                  <>
                    <span className="rounded-full bg-white/10 px-3 py-1.5 text-white/88">{user?.nickname}</span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowLogoutConfirm(true)}
                      className="h-8 border-white/14 bg-white/8 text-white hover:bg-white/14"
                    >
                      退出
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => navigate("/login")}
                    className="h-8 border-white/14 bg-white/8 text-white hover:bg-white/14"
                  >
                    登录
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      </nav>

      {/* 退出确认弹窗 - 深色主题 */}
      <Dialog open={showLogoutConfirm} onOpenChange={setShowLogoutConfirm}>
        <DialogContent className="border-white/12 bg-[#17191d] text-white">
          <DialogHeader>
            <DialogTitle className="text-white">确认退出</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-white/70">确定要退出登录吗？</p>
          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setShowLogoutConfirm(false)}
              className="border-white/14 bg-white/8 text-white hover:bg-white/14"
            >
              取消
            </Button>
            <Button onClick={handleLogout}>确定退出</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
```

### Step 5.3: App 组件和路由

```tsx
function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-[#111111]">
        <Navigation />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<HomePage />} />
          <Route path="/image" element={<ImagePage />} />
          <Route path="/image/color" element={<ImagePage />} />
          <Route path="/image/multi" element={<ImagePage />} />
          <Route path="/image/upscale" element={<ImagePage />} />
          <Route path="/image/pose" element={<ImagePage />} />
          <Route path="/video" element={<VideoPage />} />
          <Route path="/video/clothing-motion" element={<ClothingMotionPage />} />
          <Route path="/text" element={<TextPage />} />
        </Routes>
      </div>
    </BrowserRouter>
  )
}

export default App
```

### Step 5.4: 验证构建

Run: `cd frontend && npm run build`
Expected: TypeScript 编译通过，无错误

### Step 5.5: Commit

```bash
git add frontend/src/App.tsx
git commit -m "feat: add login route and update navigation with auth state"
```

---

## Task 6: 运行 E2E 测试验证所有功能

### Step 6.1: 运行完整测试套件

Run: `cd frontend && npm run test:e2e`

Expected: 所有 10 个测试用例全部 PASS

### Step 6.2: 运行构建验证

Run: `cd frontend && npm run build`
Expected: 构建成功，零警告

### Step 6.3: Final Commit

```bash
git status
# 如有需要补充提交
```

---

## 验收标准

| 项 | 状态 |
|----|------|
| 所有 E2E 测试 PASS | ✅ |
| 构建零警告零错误 | ✅ |
| 与现有深色主题风格一致 | ✅ |
| 倒计时刷新后恢复 | ✅ |
| localStorage / sessionStorage 双存储 | ✅ |
| 退出确认弹窗 | ✅ |
| 回车登录 | ✅ |
| 自动对焦手机号输入框 | ✅ |
| 已登录用户访问 /login 自动跳转 | ✅ |
