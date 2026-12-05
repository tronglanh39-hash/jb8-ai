# OAuth 登录配置（Google / Telegram）

依据：需求书第 11 节（登录方式：Google OAuth、Telegram 登录；真实验证授权；账号绑定/解绑需用户主动确认，禁止仅凭昵称或邮箱自动合并账号）。

> 未配置时 `/api/auth/google` 与 `/api/auth/telegram` 返回 400 JSON `{ ok: false, error: "OAuth 未配置，见 docs/OAUTH.md" }`，绝不假装登录成功。
>
> **当前状态（2026-12-02 前端 P1）：回调未实现，登录/绑定入口已下线。**
> `/api/auth/google/callback` 与 `/api/auth/telegram/callback` 目前返回 501，
> 因此即使环境变量已配齐，登录页与用户中心的 Google/Telegram 入口也不渲染
> （只显示“暂不可用”说明），用户点不到 501 死路。恢复开关只有一个：
> 回调真正落地（code 换 token / hash 校验并建立会话）后，把
> `lib/oauth-providers.ts` 里的 `OAUTH_CALLBACK_READY` 翻为 `true`，
> 入口自动恢复——不要只改环境变量或只改文档。

## Google OAuth

### 1. Cloud Console 步骤

1. 打开 [Google Cloud Console](https://console.cloud.google.com/)，新建项目（或使用现有项目）。
2. 「API 和服务」→「OAuth 同意屏幕」：选择 External，用户类型按实际填写应用名称、支持邮箱、开发者联系信息，完成配置。
3. 「API 和服务」→「凭据」→「创建凭据」→「OAuth 客户端 ID」→ 应用类型选择「Web 应用」。
4. 在「已获授权的重定向 URI」中添加：

```text
https://jb8.ai/api/auth/google/callback
```

5. 创建后得到 Client ID 与 Client Secret。

### 2. 环境变量

```bash
GOOGLE_CLIENT_ID=你的 Google Client ID
GOOGLE_CLIENT_SECRET=你的 Google Client Secret
NEXT_PUBLIC_SITE_URL=https://jb8.ai
```

Client Secret 只放服务端环境变量，绝不暴露给前端。

### 3. 登录流程

1. 用户访问独立登录页，点击 Google 登录 → `GET /api/auth/google`。
2. 已配置时重定向到真实授权地址 `https://accounts.google.com/o/oauth2/v2/auth`（带 `client_id`、`redirect_uri`、 `response_type=code`、`scope=openid email profile`）。
3. 用户授权后 Google 回调到 `/api/auth/google/callback`；回调处理（code 换 token、校验用户信息、建立会话）接 Supabase Auth 后实现，当前回调返回 501，不假装登录成功。回调接通前登录/绑定入口已下线（见本文顶“当前状态”），不要把未完成的回调当成可用登录入口放出来。

## Telegram Login

### 1. BotFather 步骤

1. 在 Telegram 中打开 [@BotFather](https://t.me/BotFather)，发送 `/newbot`，按提示创建 Bot，得到 Bot Token。
2. 给 Bot 设置域名：发送 `/setdomain`，选择 Bot，填入 `jb8.ai`。
3. 记下 Bot 的数字 ID（BotFather 回复或通过 `getMe` 接口查询），作为 `TELEGRAM_BOT_ID`（Bot ID 不能由 Token 推导，须单独配置）。

### 2. 环境变量

```bash
TELEGRAM_BOT_TOKEN=你的 Telegram Bot Token
TELEGRAM_BOT_ID=你的 Telegram Bot 数字 ID
NEXT_PUBLIC_SITE_URL=https://jb8.ai
```

Bot Token 只放服务端环境变量，绝不暴露给前端。

### 3. 登录流程

1. 用户访问独立登录页，点击 Telegram 登录 → `GET /api/auth/telegram`。
2. 已配置时重定向到真实授权地址 `https://oauth.telegram.org/auth`（带 `bot_id`、`origin`、`return_to`）。
3. 用户授权后 Telegram 回调到 `/api/auth/telegram/callback`；回调处理（用 Bot Token 校验回传数据的 hash、确认用户身份、建立会话）接 Supabase Auth 后实现，当前回调返回 501，不假装登录成功。回调接通前登录/绑定入口已下线（见本文顶“当前状态”），不要把未完成的回调当成可用登录入口放出来。

## 不自动合并账号

- Google 账号与 Telegram 账号即使昵称或邮箱相同，也**不自动合并**为同一账号。
- 账号绑定 / 解绑必须由用户在用户中心主动确认后执行。
- 合并操作（如需提供）须记录审计日志，并由用户二次确认。
