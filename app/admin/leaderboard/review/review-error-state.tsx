"use client";

import { useRouter } from "next/navigation";
import { ErrorState } from "../../ui";

/**
 * 榜单审核页（服务端组件）无权查看时的可重试错误态。
 * 服务端组件不能直接给 ErrorState 挂 onClick，故包一层最小 client 组件；
 * 重试即 router.refresh()，重新执行服务端组件、重新核验管理员身份
 *（用户在别处登录后点重试即可进入，无需整页刷新）。
 */
export default function ReviewErrorState({ text }: { text: string }) {
  const router = useRouter();
  return <ErrorState text={text} onRetry={() => router.refresh()} />;
}
