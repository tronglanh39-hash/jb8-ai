import { PageHead, Section, StatusPill, Table } from "../ui";

/**
 * 用户与登录（需求书第 11、12 节）。
 * 登录方式：Google OAuth、Telegram 登录；真实验证授权；
 * 账号绑定 / 解绑需用户主动确认，禁止仅凭昵称或邮箱自动合并账号。
 */
const USERS = [
  { email: "演示用户 1", method: "Google OAuth", status: "正常", createdAt: "—" },
  { email: "演示用户 2", method: "Telegram 登录", status: "正常", createdAt: "—" },
];

export default function AdminUsersPage() {
  return (
    <div>
      <PageHead
        title="用户与登录"
        intro="查看用户状态、Google / Telegram 登录配置与账号安全。登录按钮只放在独立登录 / 注册页面，不放首页主视觉。"
      />
      <Section title="用户（演示示例）">
        <Table
          headers={["用户", "登录方式", "状态", "注册时间"]}
          rows={USERS.map((u) => [
            u.email,
            u.method,
            <StatusPill key="st" text={u.status} />,
            u.createdAt,
          ])}
        />
      </Section>
      <Section title="登录配置状态">
        <Table
          headers={["登录方式", "配置状态", "说明"]}
          rows={[
            ["Google OAuth", <StatusPill key="a" text="未配置" />, "需 GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET，见 docs/OAUTH.md"],
            ["Telegram 登录", <StatusPill key="b" text="未配置" />, "需 TELEGRAM_BOT_TOKEN / TELEGRAM_BOT_ID，见 docs/OAUTH.md"],
          ]}
        />
      </Section>
      <p className="mt-4 text-sm text-zinc-400">
        接 Supabase 后：用户来自 Supabase Auth + profiles 表；OAuth 未配置时
        /api/auth/google 与 /api/auth/telegram 返回 400，绝不假装登录成功。
      </p>
    </div>
  );
}
