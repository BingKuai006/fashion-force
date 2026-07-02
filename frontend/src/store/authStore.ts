import { create } from "zustand";
import type { AuthState } from "@/services/auth";
import {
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
