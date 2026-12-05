/**
 * POST /api/blockchain/probe — 多链并行探测（自动识别链的服务端接口）。
 *
 * 请求：{ q, type?, chains? }（q 为原始输入，服务端先清洗再校验）。
 * 响应：
 * - 单一候选链：JSON { ok: true, single: chain }（客户端直接跳转，不探测）。
 * - 多候选链：SSE 流，每条链出结果即发一个 chain 事件，最后一个 done 事件
 *   （found / timedOut / skipped 汇总）。先返回的先展示。
 * - 无候选链 / 格式无效：400 { ok: false, error: "invalid", reason }。
 * - 每 IP 每分钟 30 次上限：429。
 *
 * 只读查询，不写库、不改配置；同一输入 45 秒缓存（lib/chains/probe.ts）。
 */
import { NextResponse } from "next/server";
import { listEnabledChains20 } from "@/lib/chains";
import { cleanExplorerInput, validCandidateChains } from "@/lib/chains/validate";
import { ipProbeAllowed, probeChainsStreaming, type ProbeChainResult } from "@/lib/chains/probe";
import { detectQuery20, isChainId20, isQueryType20, type ChainId20, type QueryType20 } from "@/lib/chains/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function clientIp(req: Request): string {
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const xff = req.headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0]?.trim() || "unknown";
  return "unknown";
}

function sseEvent(payload: unknown): string {
  return `data: ${JSON.stringify(payload)}\n\n`;
}

export async function POST(req: Request): Promise<Response> {
  if (!ipProbeAllowed(clientIp(req))) {
    return NextResponse.json(
      { ok: false, error: "rate_limited", reason: "探测请求过于频繁，请稍后再试。" },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "invalid", reason: "请求体不是合法 JSON。" }, { status: 400 });
  }
  const raw = (body as { q?: unknown; type?: unknown; chains?: unknown }) ?? {};
  const q = cleanExplorerInput(typeof raw.q === "string" ? raw.q : "");
  if (!q) {
    return NextResponse.json({ ok: false, error: "invalid", reason: "请输入地址、交易哈希、区块高度或代币合约地址。" }, { status: 400 });
  }

  const rawType = typeof raw.type === "string" ? raw.type : undefined;
  const type: QueryType20 | null = isQueryType20(rawType) ? rawType : (detectQuery20(q)?.type ?? null);
  if (!type || type === "block") {
    // 区块高度不探测：按上次所选链查，结果页可切换（客户端处理）。
    return NextResponse.json(
      { ok: false, error: "invalid", reason: type === "block" ? "区块高度请直接按所选链查询。" : "无法识别该输入的格式。" },
      { status: 400 },
    );
  }

  const enabled = (await listEnabledChains20()).map((m) => m.id);
  let candidates = validCandidateChains(q, type, enabled);
  if (Array.isArray(raw.chains) && raw.chains.length > 0) {
    const wanted = raw.chains.filter((c): c is ChainId20 => typeof c === "string" && isChainId20(c));
    candidates = candidates.filter((c) => wanted.includes(c));
  }
  if (candidates.length === 0) {
    return NextResponse.json(
      { ok: false, error: "invalid", reason: "该输入的格式校验未通过，请检查地址是否输错，或手动选链重试。" },
      { status: 400 },
    );
  }
  if (candidates.length === 1) {
    return NextResponse.json({ ok: true, single: candidates[0], q, type });
  }

  // 多候选链：SSE 流式探测。
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const enc = new TextEncoder();
      const send = (payload: unknown): void => {
        controller.enqueue(enc.encode(sseEvent(payload)));
      };
      send({ event: "start", q, type, chains: candidates, total: candidates.length });
      const settled: ProbeChainResult[] = [];
      try {
        const outcome = await probeChainsStreaming(q, type, candidates, (r) => {
          settled.push(r);
          send({ event: "chain", chain: r.chain, status: r.status, latencyMs: r.latencyMs, detail: r.detail ?? null });
        });
        send({
          event: "done",
          found: outcome.found,
          timedOut: outcome.timedOut,
          skipped: outcome.skipped,
          cached: outcome.cached,
        });
      } catch (e) {
        send({
          event: "done",
          found: settled.filter((r) => r.status === "found").map((r) => r.chain),
          timedOut: settled.filter((r) => r.status === "timeout").map((r) => r.chain),
          skipped: settled.filter((r) => r.status === "skipped" || r.status === "disabled").map((r) => r.chain),
          cached: false,
          error: e instanceof Error ? e.message.slice(0, 200) : "探测中断",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-store",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
