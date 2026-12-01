/**
 * JB8.ai — 用户侧（非 admin）API 统一错误体（F 组 2026-11-26，任务 13）。
 *
 * 背景：此前多条用户侧路由返回裸字符串 `{ ok: false, error: "<中文>" }`，
 * 与全站约定的 `{ ok: false, error: { code, message } }` 不一致——
 * 前端按码取本地化文案的客户端（如 ReviewSection.apiErrorMessage、
 * 后台 api()）读不到 message，只能显示通用失败文案。
 * 本 helper 与 `app/api/admin/_lib.ts` 的 fail() 同形：code 供客户端
 * 映射本地化文案，message 为中文兜底（与社区路由 fail() 的口径一致）；
 * 登录类错误仍走 `lib/auth-errors.ts` 的 9 语言表（见任务 1）。
 * 用法：`return apiFail("VALIDATION", "请求体须为 JSON", 400);`
 * 附加顶层字段（如 signature_verified）经 extra 传入。
 */
import { NextResponse } from "next/server";

export function apiFail(
  code: string,
  message: string,
  status = 400,
  extra?: Record<string, unknown>,
): NextResponse {
  return NextResponse.json({ ok: false, error: { code, message }, ...extra }, { status });
}
