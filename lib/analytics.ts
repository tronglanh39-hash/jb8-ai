/**
 * lib/analytics.ts — JB8.ai 服务端事件统计（内存占位）
 *
 * 依据：需求书第 14 节（analytics_events 表）。
 *
 * 真实入库替换点（接 Supabase 后）：把内存数组操作换成
 *   INSERT INTO analytics_events (event_name, props, created_at)
 * 并按事件名 / 时间聚合查询。内存记录在进程重启后丢失、
 * 多实例间不共享，仅用于本地演示；不把内存数字当作真实统计对外展示。
 */

export interface AnalyticsEvent {
  id: string;
  name: string;
  props: Record<string, string | number | boolean>;
  createdAt: string;
}

const memoryEvents: AnalyticsEvent[] = [];
const MAX_EVENTS = 1000;

/** 记录一个服务端事件，返回事件对象。 */
export function trackEvent(
  name: string,
  props: Record<string, string | number | boolean> = {},
): AnalyticsEvent {
  const event: AnalyticsEvent = {
    id: crypto.randomUUID(),
    name,
    props,
    createdAt: new Date().toISOString(),
  };
  memoryEvents.unshift(event);
  if (memoryEvents.length > MAX_EVENTS) memoryEvents.length = MAX_EVENTS;
  return event;
}

export function listEvents(limit = 100): AnalyticsEvent[] {
  return memoryEvents.slice(0, limit);
}
