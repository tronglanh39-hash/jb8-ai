/**
 * GET /api/admin/backup/export?format=sql|json — 一键导出全库备份（F3 N14，2026-11-28）。
 *
 * 仅超级管理员（guardSuperAdmin）：导出包含全部业务表与审计日志，
 * 其中可能含管理员账号哈希等敏感字段，下载文件须妥善保管、不得外传。
 * 导出后写入 backup_records 一条记录（格式、表数、行数、字节数、导出人、时间），
 * 列表见 GET /api/admin/backup。
 *
 * - format=sql：建表语句（sqlite_master.sql）+ 全量 INSERT，wrangler d1 execute
 *   --file 可直接回放恢复（先清空目标库再导入；见 docs/BACKUP_RECOVERY.md）。
 * - format=json：{ exported_at, database, tables: { 表名: [行...] } }。
 * 导出时不含本次新增的 backup_records 行本身（先读表、后写记录）。
 * 全自动定时备份未实现：D1 没有原生定时导出，须另行接入 Cloudflare Cron
 * Trigger + R2 自动导出（未立项），不要把手动导出当成自动备份。
 */
import { guardSuperAdmin, fail, audit, newId, nowIso } from "../../_lib";
import type { D1Like } from "@/lib/d1";

export const dynamic = "force-dynamic";

function sqlLiteral(v: unknown): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "NULL";
  if (typeof v === "boolean") return v ? "1" : "0";
  if (v instanceof Uint8Array) return `X'${Buffer.from(v).toString("hex")}'`;
  return `'${String(v).replace(/'/g, "''")}'`;
}

interface TableDef { name: string; sql: string | null }

async function listTables(db: D1Like): Promise<TableDef[]> {
  const { results } = await db
    .prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all<TableDef>();
  return results;
}

export async function GET(req: Request) {
  const g = await guardSuperAdmin();
  if ("res" in g) return g.res;
  const { db, user } = g;
  const format = new URL(req.url).searchParams.get("format") ?? "sql";
  if (format !== "sql" && format !== "json") {
    return fail("VALIDATION", "format 须为 sql 或 json", 400);
  }
  let tables: TableDef[];
  try {
    tables = await listTables(db);
  } catch (e) {
    return fail("NOT_READY", `读取表结构失败：${e instanceof Error ? e.message : String(e)}`, 500);
  }
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15);
  const exportedAt = nowIso();
  let tableCount = 0;
  let rowCount = 0;
  let body = "";

  if (format === "json") {
    const out: Record<string, unknown[]> = {};
    for (const t of tables) {
      const { results } = await db.prepare(`SELECT * FROM "${t.name}"`).all<Record<string, unknown>>();
      out[t.name] = results;
      tableCount += 1;
      rowCount += results.length;
    }
    body = JSON.stringify({ exported_at: exportedAt, database: "jb8-ai", tables: out }, null, 2);
  } else {
    const lines: string[] = [
      `-- JB8.ai 全库备份（SQL）`,
      `-- 导出时间（UTC）：${exportedAt}`,
      `-- 库：jb8-ai；恢复方法见 docs/BACKUP_RECOVERY.md（先清空目标库，再 wrangler d1 execute --file 回放）。`,
      `-- 注意：本文件含管理员账号哈希等敏感字段，妥善保管、不得外传。`,
      `PRAGMA foreign_keys=OFF;`,
      `BEGIN TRANSACTION;`,
    ];
    for (const t of tables) {
      const { results } = await db.prepare(`SELECT * FROM "${t.name}"`).all<Record<string, unknown>>();
      tableCount += 1;
      rowCount += results.length;
      lines.push(`-- 表 ${t.name}（${results.length} 行）`);
      if (t.sql) lines.push(`${t.sql};`);
      if (results.length > 0) {
        const cols = Object.keys(results[0]);
        const colList = cols.map((c) => `"${c.replace(/"/g, '""')}"`).join(", ");
        for (const row of results) {
          lines.push(`INSERT INTO "${t.name}" (${colList}) VALUES (${cols.map((c) => sqlLiteral(row[c])).join(", ")});`);
        }
      }
    }
    lines.push(`COMMIT;`);
    body = `${lines.join("\n")}\n`;
  }

  const byteSize = Buffer.byteLength(body, "utf8");
  const id = newId("backup");
  try {
    await db
      .prepare("INSERT INTO backup_records (id, format, table_count, row_count, byte_size, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(id, format, tableCount, rowCount, byteSize, user.id, exportedAt)
      .run();
  } catch {
    // migration-029 未应用时仍返回文件，只是不记备份记录（不阻塞导出）。
  }
  await audit(db, user, "backup.export", "backup_records", id, null, { format, table_count: tableCount, row_count: rowCount, byte_size: byteSize }, req);
  return new Response(body, {
    headers: {
      "Content-Type": format === "json" ? "application/json; charset=utf-8" : "text/plain; charset=utf-8",
      "Content-Disposition": `attachment; filename="jb8-ai-backup-${stamp}.${format}"`,
    },
  });
}
