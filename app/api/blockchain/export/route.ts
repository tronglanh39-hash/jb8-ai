/**
 * GET /api/blockchain/export?chain=tron&q=<address>&tab=txs|token&page=1
 * 导出当前地址页的交易列表为 CSV（2026-11-25 D 组新增，OKLink 式下载）。
 * 只读查询：导出内容与结果页屏幕显示完全一致——同一累计口径
 * （cumulativePages: max(page, 3)，与结果页相同）、同一筛选、同一行切片
 * （sliceDisplayedTxs：第 1 页只导前 25 笔先览，其余页导累计加载的全部行；
 * 文案 csvScopeNote 的 {count} 即实际导出的行数）。总数未知时不在文件里
 * 编造总数。page 须为 1–后台分页上限（默认 10）。
 */
import { NextResponse } from "next/server";
import { queryChain20 } from "@/lib/chains";
import { getExplorerTxConfig } from "@/lib/chains/tx-config";
import { getDb } from "@/lib/d1";
import {
  ChainError,
  detectQuery20,
  isChainId20,
  type TxSummary,
} from "@/lib/chains/types";
import { sliceDisplayedTxs } from "@/app/[locale]/explorer/result/_components/utils";

function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  // 防 CSV 公式注入：以 = + - @ 开头的单元格加前导单引号；含逗号/引号/换行则加引号转义。
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function directionLabel(direction: TxSummary["direction"], isTransfer: boolean | undefined): string {
  if (isTransfer === false) return "";
  if (direction === "in") return "In";
  if (direction === "out") return "Out";
  if (direction === "self") return "Self";
  return "Unknown";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const chain = url.searchParams.get("chain") ?? "";
  const q = (url.searchParams.get("q") ?? "").trim();
  const tab = (url.searchParams.get("tab") ?? "txs").trim();
  const pageParam = Number(url.searchParams.get("page") ?? "1");
  const tokenParam = (url.searchParams.get("token") ?? "all").trim() || "all";
  const fromParam = (url.searchParams.get("from") ?? "").trim() || undefined;
  const toParam = (url.searchParams.get("to") ?? "").trim() || undefined;
  const statusParam = (url.searchParams.get("status") ?? "").trim() || undefined;
  // P2-F E-11：方向筛选（in | out | self），非法值 400（与 tab 的校验口径一致）。
  const directionParam = (url.searchParams.get("direction") ?? "").trim() || undefined;
  const minAmountParam = (() => {
    const raw = url.searchParams.get("minAmount");
    if (raw === null || raw.trim() === "") return undefined;
    const n = Number(raw);
    return Number.isFinite(n) ? n : undefined;
  })();
  const maxAmountParam = (() => {
    const raw = url.searchParams.get("maxAmount");
    if (raw === null || raw.trim() === "") return undefined;
    const n = Number(raw);
    return Number.isFinite(n) ? n : undefined;
  })();
  const dateFromParam = (url.searchParams.get("dateFrom") ?? "").trim() || undefined;
  const dateToParam = (url.searchParams.get("dateTo") ?? "").trim() || undefined;

  if (!isChainId20(chain)) {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_INPUT", message: "参数 chain 无效。" } },
      { status: 400 },
    );
  }
  if (!q) {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_INPUT", message: "参数 q 不能为空。" } },
      { status: 400 },
    );
  }
  if (tab !== "txs" && tab !== "token") {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_INPUT", message: "参数 tab 须为 txs 或 token。" } },
      { status: 400 },
    );
  }
  if (directionParam !== undefined && !["in", "out", "self"].includes(directionParam)) {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_INPUT", message: "参数 direction 须为 in、out 或 self。" } },
      { status: 400 },
    );
  }
  // F1（N15）：page 上限走后台配置（默认 1–10），与结果页一致。
  const txCfg = await getExplorerTxConfig(getDb());
  if (!Number.isInteger(pageParam) || pageParam < 1 || pageParam > txCfg.maxPages) {
    return NextResponse.json(
      { ok: false, error: { code: "INVALID_INPUT", message: `参数 page 须为 1–${txCfg.maxPages} 的整数。` } },
      { status: 400 },
    );
  }
  const detected = detectQuery20(q);
  if (detected?.chain && detected.chain !== chain) {
    return NextResponse.json(
      { ok: false, error: { code: "CHAIN_MISMATCH", message: "查询内容与链不匹配。" } },
      { status: 400 },
    );
  }

  try {
    const data = await queryChain20(chain, "address", q, {
      page: pageParam,
      // 与结果页同一累计口径（P1 E-5）：第 1 页累计取 3 页、其余页累计
      // 取第 1..page 页；不传时接口恒为单页 10 笔，与屏幕显示不一致
      // （2026-11-30 缺陷修复，见 docs/STAGING_DEFECT_FIX_20261130.md §2）。
      cumulativePages: Math.max(pageParam, 3),
      token: tokenParam,
      tab,
      from: fromParam,
      to: toParam,
      status: statusParam,
      direction: directionParam,
      minAmount: minAmountParam,
      maxAmount: maxAmountParam,
      dateFrom: dateFromParam,
      dateTo: dateToParam,
    });
    if (!("txs" in data)) {
      return NextResponse.json(
        { ok: false, error: { code: "INVALID_INPUT", message: "该查询不是地址结果，无法导出。" } },
        { status: 400 },
      );
    }
    const rows = tab === "token" ? (data.tokenTxs ?? []) : data.txs;
    // 与屏幕显示完全一致的行切片（与 AddressResult 的 displayTxs 同一
    // 函数 sliceDisplayedTxs）：第 1 页只导前 25 笔先览，其余页导累计
    // 加载的全部行；文案 csvScopeNote 的 {count} 即本切片的行数。
    const header = [
      "hash",
      "type",
      "block",
      "time",
      "from",
      "to",
      "direction",
      "amount",
      "token",
      "fee",
      "status",
    ];
    const shownRows = sliceDisplayedTxs(rows, pageParam);
    const lines = [header.join(",")];
    for (const tx of shownRows) {
      lines.push(
        [
          csvCell(tx.hash),
          csvCell(tx.txType ?? (tx.isTokenTransfer ? "Token Transfer" : "Transfer")),
          csvCell(tx.blockHeight),
          csvCell(tx.timestamp),
          csvCell(tx.from),
          csvCell(tx.to),
          csvCell(directionLabel(tx.direction, tx.isTransfer)),
          csvCell(tx.amount),
          csvCell(tx.tokenSymbol ?? (tx.isTokenTransfer ? "" : data.symbol)),
          csvCell(tx.fee),
          csvCell(tx.status),
        ].join(","),
      );
    }
    const short = q.length > 12 ? `${q.slice(0, 6)}-${q.slice(-4)}` : q;
    return new NextResponse(`\uFEFF${lines.join("\r\n")}\r\n`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="jb8-explorer-${chain}-${short}-p${pageParam}-${tab}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    if (error instanceof ChainError) {
      const status =
        error.status === 400 || error.status === 404 || error.status === 503 ? error.status : 502;
      return NextResponse.json(
        { ok: false, error: { code: error.code, message: error.message } },
        { status },
      );
    }
    return NextResponse.json(
      { ok: false, error: { code: "UPSTREAM_ERROR", message: "上游查询失败，请稍后重试。" } },
      { status: 502 },
    );
  }
}
