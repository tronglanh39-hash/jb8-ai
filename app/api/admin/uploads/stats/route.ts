/**
 * GET /api/admin/uploads/stats — 上传存储用量（管理员）。
 * 返回：当前上传配置（后台可配）+ 存储总量/总文件数 + 按用途分组。
 * 配置本身走现有 PUT /api/admin/settings（key=upload_config），本接口只读。
 */
import { guard, ok } from "../../_lib";
import { getStorageUsage, getUploadConfig } from "@/lib/uploads";

export const dynamic = "force-dynamic";

export async function GET() {
  const g = await guard();
  if ("res" in g) return g.res;
  const [config, usage] = await Promise.all([getUploadConfig(g.db), getStorageUsage(g.db)]);
  return ok({ config, usage });
}
