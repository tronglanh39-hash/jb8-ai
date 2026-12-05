/**
 * 广告主管理 API（F4 组，2026-11-28，G13 广告主独立表，migration-031）。
 * GET /api/admin/ads/advertisers — 广告主列表（?q、?status、分页；附素材/
 * 活动/曝光/点击计数）。
 * POST /api/admin/ads/advertisers — 新建广告主（名称唯一，大小写不敏感）。
 * 权限：ads。全部写操作记审计。
 */
import {
  asStr,
  audit,
  fail,
  guard,
  isEmail,
  newId,
  nowIso,
  ok,
  pageParams,
  pageResult,
  parseBody,
} from "../../_lib";
import { ADVERTISER_STATUSES, listAdvertisersAdmin } from "@/lib/advertisers";

export const dynamic = "force-dynamic";

function isTableMissing(e: unknown): boolean {
  const msg = e instanceof Error ? e.message : String(e);
  return /no such table: advertisers/i.test(msg);
}

export async function GET(req: Request) {
  const g = await guard("ads");
  if ("res" in g) return g.res;
  const sp = new URL(req.url).searchParams;
  const { page, limit, offset } = pageParams(sp);
  const q = asStr(sp.get("q"));
  const status = asStr(sp.get("status"));
  if (status && !(ADVERTISER_STATUSES as readonly string[]).includes(status)) {
    return fail("VALIDATION", "status 须为 draft/active/suspended", 400);
  }
  try {
    const items = await listAdvertisersAdmin(g.db, { q, status });
    return ok(pageResult(items.slice(offset, offset + limit), items.length, page, limit));
  } catch (e) {
    if (isTableMissing(e)) {
      return fail(
        "ADVERTISERS_TABLE_MISSING",
        "广告主表尚未建立，请先应用 database/migration-031-advertisers.sql",
        500,
      );
    }
    throw e;
  }
}

export async function POST(req: Request) {
  const g = await guard("ads", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const name = asStr(body.name);
  if (!name) return fail("VALIDATION", "广告主名称为必填", 400);
  if (name.length > 100) return fail("VALIDATION", "广告主名称最长 100 字符", 400);
  const contactEmail = asStr(body.contact_email);
  if (contactEmail && !isEmail(contactEmail)) {
    return fail("VALIDATION", "联系邮箱格式不正确", 400);
  }
  const status = asStr(body.status) || "active";
  if (!(ADVERTISER_STATUSES as readonly string[]).includes(status)) {
    return fail("VALIDATION", "status 须为 draft/active/suspended", 400);
  }
  const { db, user } = g;
  const dup = await db.prepare("SELECT id FROM advertisers WHERE name = ?").bind(name).first();
  if (dup) return fail("CONFLICT", `广告主已存在：${name}`, 409);
  const id = newId("adv");
  const now = nowIso();
  try {
    await db
      .prepare(
        `INSERT INTO advertisers (id, name, contact_name, contact_email, contact_im, status, notes, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        id,
        name,
        asStr(body.contact_name),
        contactEmail,
        asStr(body.contact_im),
        status,
        asStr(body.notes),
        now,
        now,
      )
      .run();
  } catch (e) {
    if (isTableMissing(e)) {
      return fail(
        "ADVERTISERS_TABLE_MISSING",
        "广告主表尚未建立，请先应用 database/migration-031-advertisers.sql",
        500,
      );
    }
    return fail("CONFLICT", `广告主已存在：${name}`, 409);
  }
  const created = await db.prepare("SELECT * FROM advertisers WHERE id = ?").bind(id).first<Record<string, unknown>>();
  await audit(db, user, "advertiser.create", "advertisers", id, null, created, req);
  return ok(created, 201);
}
