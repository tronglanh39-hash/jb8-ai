import { test, expect } from "playwright/test";
import { E2E_ADMIN } from "./test-admins";

const XSS_TITLE = "E2E XSS 探针帖";
const XSS_BODY = `<script>alert("xss-title")</script><img src=x onerror=alert("xss-img")><a href="javascript:alert(3)">点我</a>正常文字`;

/** 社区发帖：未登录拦截；登录后提交 XSS 载荷，渲染必须转义。 */
test.describe("社区发帖与 XSS", () => {
  test("未登录：发帖页提示登录，未登录调发帖接口 401", async ({ page, request }) => {
    await page.goto("/zh-CN/community/new");
    await expect(page.locator("text=请先登录后再发帖")).toBeVisible();
    const res = await request.post("/api/community/posts", {
      data: { title: "未登录探针", body: "x", category: "daily" },
    });
    expect(res.status()).toBe(401);
  });

  test("登录后发 XSS 载荷：详情页 HTML 不含未转义的 script/onerror", async ({ browser }) => {
    const userCtx = await browser.newContext();
    const email = `e2e-user-${Date.now()}@test.local`;
    const reg = await userCtx.request.post("/api/auth/email/register", {
      data: { email, password: "E2eTest123", display_name: "E2E User" },
    });
    expect(reg.status(), await reg.text()).toBe(201);

    const post = await userCtx.request.post("/api/community/posts", {
      data: { title: XSS_TITLE, body: XSS_BODY, category: "daily", tags: ["e2e"] },
    });
    expect(post.status(), await post.text()).toBe(201);
    const postBody = await post.json();
    // 发帖成功体：{ ok, data: { post, pointsAwarded, blockedWord } }
    const postId = postBody.data.post.id as string;
    expect(postId).toBeTruthy();

    // 详情页 HTML：原始载荷不得原样出现；必须被转义。
    const htmlRes = await userCtx.request.get(`/zh-CN/community/${postId}`);
    expect(htmlRes.status()).toBe(200);
    const html = await htmlRes.text();
    // 判定标准是“不成标签”而非“不见字样”：转义后的正文里仍含 onerror /
    // javascript: 字样是正常的（显示为纯文本）；危险的是形成真实标签/属性。
    expect(html).not.toContain('<script>alert("xss-title")</script>');
    expect(html).not.toMatch(/<img[^>]*\sonerror\s*=/i);
    expect(html).not.toMatch(/<[a-z]+[^>]*\sonerror\s*=/i);
    expect(html).not.toContain('href="javascript:');
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("正常文字");

    // 清理：管理员软删除该帖（须填原因）。
    const adminCtx = await browser.newContext();
    const login = await adminCtx.request.post("/api/admin/auth/login", {
      data: { email: E2E_ADMIN.email, password: E2E_ADMIN.password },
    });
    expect(login.status()).toBe(200);
    const del = await adminCtx.request.post(`/api/admin/community/posts/${postId}/moderate`, {
      data: { action: "delete", reason: "E2E 测试清理" },
    });
    expect(del.status(), await del.text()).toBe(200);
    await userCtx.close();
    await adminCtx.close();
  });
});
