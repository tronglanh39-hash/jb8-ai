/**
 * 地球仪后台 API（接线 lane，G10/G11）。
 *
 * GET /api/admin/globe — 轨道层 + 成员 + 国家档案 + 流星配置 + 平台清单。
 * POST /api/admin/globe {action} — 写路径（须 platforms 写权限，有审计）：
 *   addMember / removeMember / upsertLayer / deleteLayer / upsertCountry / saveMeteor。
 * G11 在服务端强制执行：T1+T2+T3 成员总数硬上限 33（第 34 家拒绝写入），
 * 黑名单 coinex、bk8、gmgn、sportsbet 永远不可入轨。写后失效各语言
 * /globe 与首页缓存。
 */
import { revalidatePath } from "next/cache";
import { ADMIN_LOCALES, audit, asInt, asStr, fail, guard, ok, parseBody, revalidateHome } from "../_lib";
import { getGlobeAdminData } from "@/lib/globe/server";
import { GLOBE_COUNTRIES_177 } from "@/lib/globe/countries-177";
import {
  GLOBE_METEOR_SETTINGS_KEY,
  validateMemberInsert,
  validateMeteorConfig,
} from "@/lib/globe/admin";
import type { D1Like } from "@/lib/d1";
import type { AdminUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

function revalidateGlobe(): void {
  for (const l of ADMIN_LOCALES) {
    try {
      revalidatePath(`/${l}/globe`, "page");
    } catch {
      // 缓存失效失败不阻塞保存。
    }
  }
  revalidateHome();
}

export async function GET() {
  const g = await guard("platforms");
  if ("res" in g) return g.res;
  try {
    const data = await getGlobeAdminData(g.db);
    const { results: platforms } = await g.db
      .prepare("SELECT slug, name, category FROM platforms WHERE deleted_at IS NULL ORDER BY slug")
      .all<Record<string, unknown>>();
    return ok({ ...data, platforms });
  } catch (e) {
    return fail("DB_ERROR", e instanceof Error ? e.message : "加载失败", 500);
  }
}

export async function POST(req: Request) {
  const g = await guard("platforms", "write");
  if ("res" in g) return g.res;
  const body = await parseBody(req);
  if (!body) return fail("VALIDATION", "请求体须为 JSON 对象", 400);
  const action = asStr(body.action);
  try {
    switch (action) {
      case "addMember":
        return await addMember(g.db, body, g, req);
      case "removeMember":
        return await removeMember(g.db, body, g, req);
      case "upsertLayer":
        return await upsertLayer(g.db, body, g, req);
      case "deleteLayer":
        return await deleteLayer(g.db, body, g, req);
      case "upsertCountry":
        return await upsertCountry(g.db, body, g, req);
      case "saveMeteor":
        return await saveMeteor(g.db, body, g, req);
      default:
        return fail("VALIDATION", `未知操作：${action}`, 400);
    }
  } catch (e) {
    return fail("DB_ERROR", e instanceof Error ? e.message : "保存失败", 500);
  }
}

async function addMember(
  db: D1Like,
  body: Record<string, unknown>,
  g: { db: D1Like; user: AdminUser },
  req: Request,
) {
  const layerId = asStr(body.layerId);
  const slug = asStr(body.platformSlug).toLowerCase();
  if (!layerId) return fail("VALIDATION", "轨道不能为空", 400);
  const layer = await db
    .prepare("SELECT id, slug FROM globe_orbit_layers WHERE id = ?")
    .bind(layerId)
    .first<{ id: string; slug: string }>();
  if (!layer) return fail("VALIDATION", "轨道不存在", 400);
  const platform = await db
    .prepare("SELECT slug FROM platforms WHERE slug = ? AND deleted_at IS NULL")
    .bind(slug)
    .first<{ slug: string }>();
  if (!platform) return fail("VALIDATION", `平台 ${slug} 不存在`, 400);
  const data = await getGlobeAdminData(db);
  const rejected = validateMemberInsert({
    slug,
    layerSlug: layer.slug,
    currentCappedTotal: data.cappedTotal,
    existingSlugs: data.members.map((m) => String(m.platform_slug)),
  });
  if (rejected) return fail("GLOBE_CAP", rejected, 400);
  const sort =
    asInt(body.sort, 0) ||
    (data.members
      .filter((m) => String(m.layer_id) === layerId)
      .reduce((max, m) => Math.max(max, asInt(m.sort, 0)), 0) + 1);
  await db
    .prepare("INSERT INTO globe_orbit_members (layer_id, platform_slug, sort) VALUES (?, ?, ?)")
    .bind(layerId, slug, sort)
    .run();
  await audit(db, g.user, "globe.member.create", "globe_orbit_members", `${layerId}:${slug}`, null, { layerId, slug, sort }, req);
  revalidateGlobe();
  return ok({ added: slug });
}

async function removeMember(
  db: D1Like,
  body: Record<string, unknown>,
  g: { db: D1Like; user: AdminUser },
  req: Request,
) {
  const id = asInt(body.id, 0);
  if (!id) return fail("VALIDATION", "成员 id 不能为空", 400);
  const before = await db
    .prepare("SELECT id, layer_id, platform_slug FROM globe_orbit_members WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  if (!before) return fail("VALIDATION", "成员不存在", 404);
  await db.prepare("DELETE FROM globe_orbit_members WHERE id = ?").bind(id).run();
  await audit(db, g.user, "globe.member.delete", "globe_orbit_members", String(id), before, null, req);
  revalidateGlobe();
  return ok({ removed: id });
}

async function upsertLayer(
  db: D1Like,
  body: Record<string, unknown>,
  g: { db: D1Like; user: AdminUser },
  req: Request,
) {
  const id = asStr(body.id) || asStr(body.slug);
  const slug = asStr(body.slug).toLowerCase();
  if (!id || !/^[a-z0-9][a-z0-9-]*$/.test(slug)) {
    return fail("VALIDATION", "轨道标识须为小写字母/数字/连字符", 400);
  }
  const label = asStr(body.label);
  if (!label) return fail("VALIDATION", "轨道名称不能为空", 400);
  const row = {
    id,
    slug,
    label,
    radius: Number(body.radius) || 0,
    tiltX: Number(body.tiltX) || 0,
    tiltZ: Number(body.tiltZ) || 0,
    speed: Number(body.speed) || 0,
    color: asStr(body.color) || "#8B6FFF",
    opacity: Math.min(1, Math.max(0, Number(body.opacity) || 0)),
    tube: Number(body.tube) || 0,
    sort: asInt(body.sort, 0),
    active: body.active === false || body.active === 0 || body.active === "0" ? 0 : 1,
  };
  const existing = await db
    .prepare("SELECT id FROM globe_orbit_layers WHERE id = ?")
    .bind(id)
    .first<{ id: string }>();
  if (existing) {
    await db
      .prepare(
        "UPDATE globe_orbit_layers SET slug = ?, label = ?, radius = ?, tilt_x = ?, tilt_z = ?, speed = ?, color = ?, opacity = ?, tube = ?, sort = ?, active = ? WHERE id = ?",
      )
      .bind(row.slug, row.label, row.radius, row.tiltX, row.tiltZ, row.speed, row.color, row.opacity, row.tube, row.sort, row.active, id)
      .run();
    await audit(db, g.user, "globe.layer.update", "globe_orbit_layers", id, existing, row, req);
  } else {
    await db
      .prepare(
        "INSERT INTO globe_orbit_layers (id, slug, label, radius, tilt_x, tilt_z, speed, color, opacity, tube, sort, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(row.id, row.slug, row.label, row.radius, row.tiltX, row.tiltZ, row.speed, row.color, row.opacity, row.tube, row.sort, row.active)
      .run();
    await audit(db, g.user, "globe.layer.create", "globe_orbit_layers", id, null, row, req);
  }
  revalidateGlobe();
  return ok({ id });
}

async function deleteLayer(
  db: D1Like,
  body: Record<string, unknown>,
  g: { db: D1Like; user: AdminUser },
  req: Request,
) {
  const id = asStr(body.id);
  if (!id) return fail("VALIDATION", "轨道 id 不能为空", 400);
  const { results } = await db
    .prepare("SELECT id FROM globe_orbit_members WHERE layer_id = ? LIMIT 1")
    .bind(id)
    .all<Record<string, unknown>>();
  if (results.length > 0) return fail("VALIDATION", "该轨道仍有成员，须先移出成员再删除", 400);
  const before = await db
    .prepare("SELECT id, slug FROM globe_orbit_layers WHERE id = ?")
    .bind(id)
    .first<Record<string, unknown>>();
  if (!before) return fail("VALIDATION", "轨道不存在", 404);
  await db.prepare("DELETE FROM globe_orbit_layers WHERE id = ?").bind(id).run();
  await audit(db, g.user, "globe.layer.delete", "globe_orbit_layers", id, before, null, req);
  revalidateGlobe();
  return ok({ removed: id });
}

async function upsertCountry(
  db: D1Like,
  body: Record<string, unknown>,
  g: { db: D1Like; user: AdminUser },
  req: Request,
) {
  const iso2 = asStr(body.iso2).toUpperCase();
  if (!/^[A-Z]{2}$/.test(iso2)) return fail("VALIDATION", "国家代码须为 2 位大写字母", 400);
  const known = GLOBE_COUNTRIES_177.find((c) => c.iso2 === iso2);
  if (!known) return fail("VALIDATION", `国家 ${iso2} 不在地球仪 177 国名单内`, 400);
  const nameZh = asStr(body.nameZh) || known.nameEn;
  const offlineRaw = body.offline;
  const offline: string[] = Array.isArray(offlineRaw)
    ? offlineRaw.map((v) => String(v).trim()).filter(Boolean)
    : asStr(offlineRaw)
        .split("\n")
        .map((v) => v.trim())
        .filter(Boolean);
  const onlineText = asStr(body.onlineText);
  const existing = await db
    .prepare("SELECT iso2 FROM globe_countries WHERE iso2 = ?")
    .bind(iso2)
    .first<{ iso2: string }>();
  await db
    .prepare(
      "INSERT OR REPLACE INTO globe_countries (iso2, name_en, name_zh, offline_json, online_text, updated_at) VALUES (?, ?, ?, ?, ?, datetime('now'))",
    )
    .bind(iso2, known.nameEn, nameZh, JSON.stringify(offline), onlineText || null)
    .run();
  await audit(
    db,
    g.user,
    existing ? "globe.country.update" : "globe.country.create",
    "globe_countries",
    iso2,
    existing ?? null,
    { iso2, nameZh, offline, onlineText },
    req,
  );
  revalidateGlobe();
  return ok({ iso2 });
}

async function saveMeteor(
  db: D1Like,
  body: Record<string, unknown>,
  g: { db: D1Like; user: AdminUser },
  req: Request,
) {
  const { config } = validateMeteorConfig({
    casinoCadenceSec: body.casinoCadenceSec,
    asianCadenceSec: body.asianCadenceSec,
    asianArticleSlug: body.asianArticleSlug,
  });
  const before = await db
    .prepare("SELECT value FROM system_settings WHERE key = ?")
    .bind(GLOBE_METEOR_SETTINGS_KEY)
    .first<{ value: string }>();
  await db
    .prepare("INSERT OR REPLACE INTO system_settings (key, value) VALUES (?, ?)")
    .bind(GLOBE_METEOR_SETTINGS_KEY, JSON.stringify(config))
    .run();
  await audit(db, g.user, "globe.meteor.update", "system_settings", GLOBE_METEOR_SETTINGS_KEY, before ?? null, config, req);
  revalidateGlobe();
  return ok({ meteor: config });
}
