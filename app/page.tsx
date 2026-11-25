import { redirect } from "next/navigation";

// 根路径默认进入简体中文站。
// 注意：proxy.ts（根目录）同样会把 "/" 重定向到 /zh-CN；
// 两者以 proxy 为准，本文件仅作兜底（例如静态导出或 proxy 未生效时）。
export default function RootPage() {
  redirect("/zh-CN");
}
