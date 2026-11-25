import { redirect } from "next/navigation";

// 根路径默认进入简体中文站。proxy.ts 已删除（见 [locale]/layout.tsx 注释：
// OpenNext 中间件转换层带 Cookie 即崩溃），根路径重定向由本页承担。
export default function RootPage() {
  redirect("/zh-CN");
}
