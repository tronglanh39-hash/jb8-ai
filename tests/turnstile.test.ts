/**
 * Turnstile 校验（2026-12-02 管理员登录接入）：未配置密钥时跳过校验；
 * 已配置时 token 缺失/无效/网络异常均不通过。
 */
import { describe, expect, it, vi, afterEach } from "vitest";
import { isTurnstileConfigured, verifyTurnstileToken } from "@/lib/turnstile";

const OLD_SECRET = process.env.TURNSTILE_SECRET_KEY;
const OLD_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

afterEach(() => {
  vi.unstubAllGlobals();
  if (OLD_SECRET === undefined) delete process.env.TURNSTILE_SECRET_KEY;
  else process.env.TURNSTILE_SECRET_KEY = OLD_SECRET;
  if (OLD_SITE_KEY === undefined) delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  else process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = OLD_SITE_KEY;
});

describe("verifyTurnstileToken", () => {
  it("未配置密钥时返回 configured=false 且放行（登录流程不变）", async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
    expect(isTurnstileConfigured()).toBe(false);
    expect(await verifyTurnstileToken("")).toEqual({ configured: false, ok: true });
    expect(await verifyTurnstileToken("any-token")).toEqual({ configured: false, ok: true });
  });

  it("已配置时 token 缺失不通过", async () => {
    process.env.TURNSTILE_SECRET_KEY = "test-secret";
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = "test-site";
    expect(isTurnstileConfigured()).toBe(true);
    expect(await verifyTurnstileToken("")).toEqual({ configured: true, ok: false });
  });

  it("已配置时按 siteverify 结果放行/拒绝；网络异常不降级放行", async () => {
    process.env.TURNSTILE_SECRET_KEY = "test-secret";
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY = "test-site";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ json: async () => ({ success: true }) })),
    );
    expect(await verifyTurnstileToken("good-token")).toEqual({ configured: true, ok: true });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ json: async () => ({ success: false }) })),
    );
    expect(await verifyTurnstileToken("bad-token")).toEqual({ configured: true, ok: false });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("network down");
      }),
    );
    expect(await verifyTurnstileToken("any-token")).toEqual({ configured: true, ok: false });
  });
});
