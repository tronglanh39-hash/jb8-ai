/**
 * 顶栏会话状态纯函数用例（lib/header-auth.ts）。
 * 只测解析与显示名回退，不挂载 React（vitest 默认 node 环境）。
 */
import { describe, expect, it } from "vitest";
import { accountLabel, parseMeResponse } from "@/lib/header-auth";

const okUser = (over: Record<string, unknown> = {}) => ({
  ok: true,
  data: {
    user: {
      id: "user_test123",
      email: "test-user@jb8.ai",
      display_name: "测试用户",
      avatar_url: "https://example.com/a.png",
      ...over,
    },
  },
});

describe("parseMeResponse", () => {
  it("ok 响应返回 displayName 与 avatarUrl", () => {
    expect(parseMeResponse(okUser())).toEqual({
      displayName: "测试用户",
      avatarUrl: "https://example.com/a.png",
    });
  });

  it("未登录（ok false / 401 体）返回 null", () => {
    expect(parseMeResponse({ ok: false, error: { code: "UNAUTHENTICATED" } })).toBeNull();
    expect(parseMeResponse(null)).toBeNull();
    expect(parseMeResponse("nope")).toBeNull();
  });

  it("结构缺失返回 null，不抛错", () => {
    expect(parseMeResponse({ ok: true })).toBeNull();
    expect(parseMeResponse({ ok: true, data: {} })).toBeNull();
    expect(parseMeResponse({ ok: true, data: { user: null } })).toBeNull();
    expect(parseMeResponse({ ok: true, data: { user: "x" } })).toBeNull();
  });

  it("display_name 为空时用邮箱本地部分兜底", () => {
    expect(parseMeResponse(okUser({ display_name: "  " }))?.displayName).toBe("test-user");
  });

  it("avatar_url 非字符串时回退空串", () => {
    expect(parseMeResponse(okUser({ avatar_url: 123 }))?.avatarUrl).toBe("");
  });
});

describe("accountLabel", () => {
  it("优先 display_name 并 trim", () => {
    expect(accountLabel({ display_name: "  阿杰  ", email: "ajie@jb8.ai" })).toBe("阿杰");
  });

  it("display_name 为空时取邮箱 @ 前部分", () => {
    expect(accountLabel({ display_name: "", email: "ajie@jb8.ai" })).toBe("ajie");
    expect(accountLabel({ email: "ajie@jb8.ai" })).toBe("ajie");
  });

  it("邮箱也没有 @ 时原样返回，全部缺失返回空串", () => {
    expect(accountLabel({ email: "plain" })).toBe("plain");
    expect(accountLabel({})).toBe("");
    expect(accountLabel({ display_name: 1, email: null })).toBe("");
  });
});
