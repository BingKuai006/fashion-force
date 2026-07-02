import { useState, useEffect } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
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

  return (
    <div className="min-h-screen bg-[#111111] text-white">
      {/* 背景图 */}
      <div className="fixed inset-0">
        <img
          src={heroImage}
          alt="Fashion Force 登录背景"
          className="h-full w-full object-cover"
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
              <Link to="/" className="inline-block mb-4 text-lg font-semibold hover:opacity-80 transition-opacity">
                FASHION FORCE
              </Link>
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
