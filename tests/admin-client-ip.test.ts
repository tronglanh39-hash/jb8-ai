/**
 * clientIp（app/api/admin/_lib.ts）：Cloudflare Workers 下真实客户端 IP
 * 在 cf-connecting-ip，x-forwarded-for 常为空；优先 cf，依次回退
 * x-forwarded-for 首项、x-real-ip，取不到为空字符串。
 */
import { describe, expect, it } from "vitest";
import { clientIp } from "@/app/api/admin/_lib";

const reqWith = (headers: Record<string, string>) =>
  new Request("http://localhost/", { headers });

describe("clientIp", () => {
  it("只有 cf-connecting-ip 时取它", () => {
    expect(clientIp(reqWith({ "cf-connecting-ip": "1.2.3.4" }))).toBe("1.2.3.4");
  });
  it("只有 x-forwarded-for 时取首项", () => {
    expect(clientIp(reqWith({ "x-forwarded-for": "5.6.7.8, 9.9.9.9" }))).toBe("5.6.7.8");
  });
  it("两者都有时 cf-connecting-ip 优先", () => {
    expect(
      clientIp(reqWith({ "cf-connecting-ip": "1.2.3.4", "x-forwarded-for": "5.6.7.8" })),
    ).toBe("1.2.3.4");
  });
  it("cf 为空串/空白时回退 x-forwarded-for；x-real-ip 为第三回退", () => {
    expect(
      clientIp(reqWith({ "cf-connecting-ip": "  ", "x-forwarded-for": "5.6.7.8" })),
    ).toBe("5.6.7.8");
    expect(clientIp(reqWith({ "x-real-ip": "2.3.4.5" }))).toBe("2.3.4.5");
  });
  it("都没有时为空字符串", () => {
    expect(clientIp(reqWith({}))).toBe("");
  });
});
