import { PageHead, Section, Table } from "../ui";

/** 系统设置（需求书第 12 节）：备份、监控、通知、环境配置。表单为占位展示，不做真实写操作。 */
export default function AdminSettingsPage() {
  return (
    <div>
      <PageHead
        title="系统设置"
        intro="备份、监控、通知与环境配置。当前为静态占位表单，接 Supabase 与部署平台后改为真实配置写入，并记录审计日志。"
      />
      <Section title="站点与环境">
        <Table
          headers={["配置项", "当前值", "说明"]}
          rows={[
            ["站点地址", "https://jb8.ai", "NEXT_PUBLIC_SITE_URL"],
            ["Supabase", "未配置", "NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY（仅服务端）"],
            ["部署平台", "Cloudflare Pages / Workers", "见 docs/CLOUDFLARE_DEPLOY.md"],
            ["备份", "未配置", "Supabase 备份与恢复策略，见 docs/ADMIN_INIT.md"],
            ["监控 / 通知", "未配置", "错误日志与额度告警接入后展示"],
          ]}
        />
      </Section>
      <p className="mt-4 text-sm text-zinc-400">
        密钥只放服务端环境变量：SUPABASE_SERVICE_ROLE_KEY、各类 API Key 与
        OAuth Secret 绝不写入前端代码或提交到仓库，见 .env.example。
      </p>
    </div>
  );
}
