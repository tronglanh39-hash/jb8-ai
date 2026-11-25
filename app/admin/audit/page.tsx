import { listAuditLogs } from "@/lib/admin";
import { PageHead, Section, Table } from "../ui";

/**
 * 权限日志（需求书第 12、15 节）：角色权限、管理员、敏感操作审计日志。
 * 审计日志真实入库点为 admin_audit_logs 表（见 lib/admin.ts auditLog）。
 * 当前内存日志为空是正常状态——演示后台尚未产生真实管理操作，不伪造日志。
 */
export default function AdminAuditPage() {
  const logs = listAuditLogs();
  return (
    <div>
      <PageHead
        title="权限日志"
        intro="查看角色权限、管理员列表与敏感操作审计日志。审计日志只记录真实发生的管理操作，不伪造记录。"
      />
      <Section title="角色权限矩阵">
        <Table
          headers={["角色", "权限范围"]}
          rows={[
            ["admin", "全部权限（含用户与角色管理、系统设置、审计日志）"],
            ["editor", "内容与投放类写操作（平台、社区、趣站资讯、广告、Affiliate、语言 SEO），不可改角色、不可看审计日志"],
            ["viewer", "只读总览与各模块查看，无写操作"],
          ]}
        />
      </Section>
      <p className="mt-4 text-sm text-zinc-400">
        完整权限矩阵见 lib/admin.ts PERMISSIONS；生产由 Supabase admin_roles
        表 + RLS 强制执行，前端菜单隐藏不能代替服务端校验。
      </p>
      <Section title="审计日志（真实记录）">
        {logs.length === 0 ? (
          <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">
            暂无审计日志记录。接 Supabase 后，敏感操作写入 admin_audit_logs
            表并在此展示；演示环境不伪造日志。
          </p>
        ) : (
          <Table
            headers={["时间", "操作", "操作人", "详情"]}
            rows={logs.map((l) => [l.createdAt, l.action, l.actor, l.detail])}
          />
        )}
      </Section>
    </div>
  );
}
