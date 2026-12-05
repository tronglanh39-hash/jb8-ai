/**
 * 后台双语词典 wave ⑤ 第 3 批 M 组（login：app/admin/login/page.tsx）。
 * 只迁 UI 文案，不动登录/MFA/Turnstile 逻辑；"123456" 与 "XXXXX-XXXXX" 为纯数字
 * 占位示例，不入词典；注释中文不迁。
 */
import { describe, expect, it } from "vitest";
import { ADMIN_I18N } from "@/lib/admin-i18n";

describe("后台双语词典 wave ⑤ 第 3 批 M 组（login：app/admin/login/page.tsx）", () => {
  const SEC = {
    key: "login",
    strings: [
      "title", "intro", "emailLabel", "passwordLabel", "turnstileHint",
      "humanVerificationRequired", "loginFailed", "loginBusy", "loginSubmit",
      "setupNeededPrefix", "setupLink", "setupNeededSuffix", "backToSite",
      "mfaTitle", "mfaAccount", "mfaDescMain", "mfaDescRecovery", "mfaDescCode",
      "mfaCodeLabel", "mfaRecoveryLabel", "mfaVerifyFailed", "mfaVerifying",
      "mfaVerifySubmit", "mfaUseCode", "mfaUseRecovery", "mfaBackToLogin",
      "mfaTokenNote",
    ],
    functions: [] as const,
  } as const;

  it("login 分区中英文键齐全、字符串条目非空", () => {
    for (const locale of ["zh", "en"] as const) {
      // 经 unknown 中转：分区含函数值时直接 as Record 会触发 TS2352（wave ② 块同款报错）。
      const s = ADMIN_I18N[locale][SEC.key] as unknown as Record<string, unknown>;
      expect(s, `${locale}.${SEC.key}`).toBeTruthy();
      expect(Object.keys(s).length, `${locale}.${SEC.key} 键数`).toBe(27);
      for (const k of SEC.strings) {
        expect(typeof s[k], `${locale}.${SEC.key}.${k}`).toBe("string");
        expect((s[k] as string).length, `${locale}.${SEC.key}.${k}`).toBeGreaterThan(0);
      }
    }
  });

  it("英文字符串与中文不同（不是中文复制）", () => {
    for (const k of SEC.strings) {
      const zh = (ADMIN_I18N.zh[SEC.key] as unknown as Record<string, string>)[k];
      const en = (ADMIN_I18N.en[SEC.key] as unknown as Record<string, string>)[k];
      expect(en, `${SEC.key}.${k}`).not.toBe(zh);
    }
  });

  it("中文文案与页面原值一致（抽查关键条目）", () => {
    const zh = ADMIN_I18N.zh.login;
    expect(zh.title).toBe("管理员登录");
    expect(zh.intro).toBe(
      "仅管理员可进入后台；登录状态保存 7 天。已启用 MFA 的账号登录后还需输入 6 位验证码。",
    );
    expect(zh.emailLabel).toBe("邮箱");
    expect(zh.passwordLabel).toBe("密码");
    expect(zh.turnstileHint).toBe("登录需通过人机验证（Cloudflare Turnstile）。");
    expect(zh.humanVerificationRequired).toBe("请先完成人机验证。");
    expect(zh.loginFailed).toBe("登录失败");
    expect(zh.loginBusy).toBe("登录中…");
    expect(zh.loginSubmit).toBe("登录");
    expect(zh.setupNeededPrefix).toBe("尚未创建管理员账号，请先前往");
    expect(zh.setupLink).toBe("首次建号");
    expect(zh.setupNeededSuffix).toBe("。");
    expect(zh.backToSite).toBe("← 返回前台");
    expect(zh.mfaTitle).toBe("两步验证");
    expect(zh.mfaDescMain).toBe("已启用 MFA，请输入 Authenticator App 中的 6 位验证码");
    expect(zh.mfaDescRecovery).toBe("，或使用恢复码登录。");
    expect(zh.mfaDescCode).toBe("（或点下方链接改用恢复码）。");
    expect(zh.mfaCodeLabel).toBe("6 位验证码");
    expect(zh.mfaRecoveryLabel).toBe("恢复码（格式 XXXX-XXXXX）");
    expect(zh.mfaVerifyFailed).toBe("验证失败");
    expect(zh.mfaVerifySubmit).toBe("验证并登录");
    expect(zh.mfaUseCode).toBe("← 改用 6 位验证码");
    expect(zh.mfaUseRecovery).toBe("改用恢复码登录");
    expect(zh.mfaBackToLogin).toBe("返回重新登录");
    expect(zh.mfaTokenNote).toBe("验证 token 15 分钟内有效、仅可使用一次；恢复码使用后立即失效。");
  });

  it("英文文案内容正确", () => {
    const en = ADMIN_I18N.en.login;
    expect(en.title).toBe("Admin Login");
    expect(en.intro).toContain("Admins only");
    expect(en.intro).toContain("7 days");
    expect(en.emailLabel).toBe("Email");
    expect(en.passwordLabel).toBe("Password");
    expect(en.turnstileHint).toContain("Cloudflare Turnstile");
    expect(en.humanVerificationRequired).toBe("Please complete human verification first.");
    expect(en.loginFailed).toBe("Login failed");
    expect(en.loginSubmit).toBe("Sign in");
    expect(en.setupNeededPrefix).toBe("No admin account exists yet. Go to");
    expect(en.setupLink).toBe("First-time setup");
    expect(en.backToSite).toBe("← Back to site");
    expect(en.mfaTitle).toBe("Two-Step Verification");
    expect(en.mfaDescMain).toContain("Authenticator App");
    expect(en.mfaCodeLabel).toBe("6-digit code");
    expect(en.mfaRecoveryLabel).toBe("Recovery code (format XXXX-XXXXX)");
    expect(en.mfaVerifyFailed).toBe("Verification failed");
    expect(en.mfaVerifySubmit).toBe("Verify & Sign In");
    expect(en.mfaUseCode).toBe("← Use 6-digit code instead");
    expect(en.mfaUseRecovery).toBe("Sign in with a recovery code");
    expect(en.mfaBackToLogin).toBe("Back to sign in");
    expect(en.mfaTokenNote).toContain("15 minutes");
  });
});
