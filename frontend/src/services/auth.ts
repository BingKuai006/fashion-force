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

export function isValidAuth(data: unknown): data is AuthState {
  if (typeof data !== "object" || data === null) return false;
  const obj = data as Record<string, unknown>;
  return (
    typeof obj.phone === "string" &&
    typeof obj.nickname === "string" &&
    typeof obj.loginAt === "number"
  );
}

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
