/**
 * Gate: admin completeness round-2 high-priority fixes (2026-12-01).
 * ① users: disable/enable/role change must confirm before PATCH.
 * ② community: ban execution + report resolve must confirm before POST.
 * ③ seo/keywords: full keyword CRUD entries must exist on the page.
 * ④ seo/keywords + rankings: target-row generation entry must exist
 *    and the rankings empty state must link to it (not to nothing).
 *
 * Source-level assertions: the confirm dialogs live in client
 * components (window.confirm), so the regression guard checks the
 * confirm is present in the right handler before the write call.
 *
 * NOTE 2026-12-02 (admin English migration, waves ③B/④): the admin
 * pages moved their UI strings into lib/admin-i18n.ts. The assertions
 * below therefore check the dictionary wiring (page uses t.<key>)
 * AND the dictionary's zh value (the user-facing Chinese text),
 * instead of grepping the page source for Chinese literals.
 * The guarded features are unchanged; only the text's home moved.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const src = (rel: string) => readFileSync(join(root, rel), "utf8");
const dict = () => src("lib/admin-i18n.ts");

/** Code between a handler's signature and its first api() call. */
function beforeApiCall(code: string, signature: string): string {
  const start = code.indexOf(signature);
  expect(start, `missing ${signature}`).toBeGreaterThanOrEqual(0);
  const after = code.slice(start + signature.length);
  const apiIdx = after.indexOf("api(");
  expect(apiIdx, `${signature} has no api() call`).toBeGreaterThanOrEqual(0);
  return after.slice(0, apiIdx);
}

describe("admin high-4: double confirm before destructive admin actions", () => {
  it("① users: setRole / setStatus / toggleFrontUser confirm before PATCH", () => {
    const code = src("app/admin/users/page.tsx");
    for (const sig of [
      "async function setRole(u: AdminUser, role: string)",
      "async function setStatus(u: AdminUser, status: string)",
      "async function toggleFrontUser(u: FrontUser)",
    ]) {
      const head = beforeApiCall(code, sig);
      expect(head, `${sig} must confirm`).toContain("window.confirm");
      expect(head, `${sig} confirm must go through the dict`).toContain("t.confirm");
    }
    // the dict's zh confirm texts must state the action (start with 确定)
    const d = dict();
    for (const text of [
      "确定把",
      "确定启用管理员",
      "确定禁用管理员",
      "确定启用注册用户",
      "确定禁用注册用户",
    ]) {
      expect(d, `dict must carry confirm text ${text}`).toContain(text);
    }
  });

  it("② community: resolve / ban / banUser confirm before POST", () => {
    const code = src("app/admin/community/page.tsx");
    for (const sig of [
      'async function resolve(rep: Report, action: "upheld" | "dismissed")',
      "async function ban(e: React.FormEvent)",
      "async function banUser(u: CommunityUser)",
    ]) {
      const head = beforeApiCall(code, sig);
      expect(head, `${sig} must confirm`).toContain("window.confirm");
    }
    // resolve must confirm BOTH branches, not only the "hide target" prompt.
    const resolveHead = beforeApiCall(code, 'async function resolve(rep: Report, action: "upheld" | "dismissed")');
    expect(resolveHead).toContain("t.reportUpheldConfirm");
    expect(resolveHead).toContain("t.reportDismissConfirm");
    // ban / banUser confirm through the dict
    const banHead = beforeApiCall(code, "async function ban(e: React.FormEvent)");
    expect(banHead).toContain("t.banConfirm");
    const banUserHead = beforeApiCall(code, "async function banUser(u: CommunityUser)");
    expect(banUserHead).toContain("t.banUserConfirm");
    // the dict's zh confirm texts must state the action
    const d = dict();
    expect(d).toContain("确定处理该举报（成立）吗");
    expect(d).toContain("确定驳回该举报吗");
    expect(d).toContain("确定封禁");
  });
});

describe("admin high-4: seo keywords management entries", () => {
  it("③ seo/keywords: create / edit / delete / status entries exist", () => {
    const code = src("app/admin/seo/keywords/page.tsx");
    expect(code).toContain('"/api/admin/cms-keywords"');
    expect(code).toContain("t.keywords.addTitle");
    expect(code).toContain("t.keywords.editTitle");
    expect(code).toContain("t.keywords.confirmDelete");
    expect(code).toContain("PATCH");
    expect(code).toContain("DELETE");
    // the dict's zh texts for the entries
    const d = dict();
    expect(d).toContain('addTitle: "新增关键词"');
    expect(d).toContain("编辑关键词：");
    expect(d).toContain("删除关键词「");
  });

  it("④ seo/keywords: target-row generation entry exists (all + per-keyword)", () => {
    const code = src("app/admin/seo/keywords/page.tsx");
    expect(code).toContain('"/api/admin/seo/keyword-targets"');
    expect(code).toContain("t.keywords.generateTargets");
    expect(code).toContain("t.keywords.generateForKeyword");
    expect(code).toContain("t.keywords.confirmGenerateAll");
    expect(code).toContain("keyword_id");
    // the dict's zh texts for the generation entries
    const d = dict();
    expect(d).toContain('generateTargets: "生成目标行"');
    expect(d).toContain('generateForKeyword: "为该词生成目标行"');
    expect(d).toContain("生成监控目标行");
  });

  it("④ rankings: empty state links to the keywords page (real entry)", () => {
    const code = src("app/admin/seo/rankings/page.tsx");
    expect(code).toContain("t.rankings.emptyRankings");
    expect(code).toContain("t.rankings.goKeywords");
    expect(code).toContain('"/admin/seo/keywords"');
    // the dict's zh texts for the empty state
    const d = dict();
    expect(d).toContain('emptyRankings: "暂无排名数据"');
    expect(d).toContain('goKeywords: "去关键词库生成目标行"');
  });
});
