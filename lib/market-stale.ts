/**
 * 行情 stale 提示文案（2026-12-05 stale 提示接线 lane）。
 *
 * 后端在上游全空时 5 分钟内返回上次好快照并标记 stale:true（见
 * lib/market.ts 行情韧性回退，保留原 updatedAt）；前台在 stale 时
 * 显示本提示，让用户看见“这是旧价”。stale:false / 无 updatedAt /
 * 旧快照无 stale 字段时一律不显示——不打扰正常行情。
 *
 * 文案模板走词典 market.stale（如 "行情延迟 · 数据截至 {time}"），
 * {time} 由本函数替换为 updatedAt 的本地时间；模板缺 {time} 时把
 * 时间追加在文案后。时间格式与 PriceBoard 既有 "Updated HH:MM:SS"
 * 同口径（toLocaleTimeString + 当前 locale）。
 */
export function formatStaleNote(
  stale: boolean | undefined,
  template: string,
  updatedAt: string | undefined,
  locale: string,
): string | null {
  if (!stale || !updatedAt) return null;
  const at = new Date(updatedAt);
  if (Number.isNaN(at.getTime())) return null;
  const time = at.toLocaleTimeString(locale);
  if (template.includes("{time}")) return template.replace("{time}", time);
  return `${template} ${time}`;
}
