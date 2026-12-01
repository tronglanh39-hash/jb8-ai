"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, useDirtyGuard, useErr, type PageData } from "../client";
import { EmptyState, ErrorState, PageHead, Section, Skeleton, Table } from "../ui";
import { SEARCH_WEIGHT_SETTING_KEYS, DEFAULT_SEARCH_WEIGHTS } from "@/lib/search";

interface Setting { key: string; value: string; updated_at: string }

/** MFA 状态与绑定流程（B 轮 2026-11-28）：自愿启用，默认关闭。 */
interface MfaStatus { enabled: boolean; enabledAt: string | null; recoveryCodesRemaining: number; pendingSetup: boolean }
interface MfaSetup { otpauthUrl: string; qrDataUrl: string; secret: string; account: string }

/** 备份导出记录（F3 N14，migration-029 backup_records）。 */
interface BackupRecord { id: string; format: string; table_count: number; row_count: number; byte_size: number; created_by: string; created_at: string }

/**
 * 币种清单行格式：每行 `id,symbol,name`（如 bitcoin,BTC,Bitcoin）。
 * 与 lib/market.ts parseMarketCoinLines 同口径的客户端预检；
 * 服务端保存时再校验一次（/api/admin/settings），以后端为准。
 */
function coinsToLines(json: string): string {
  try {
    const arr = JSON.parse(json) as Array<{ id: string; symbol: string; name: string }>;
    if (!Array.isArray(arr)) return json;
    return arr.map((c) => `${c.id},${c.symbol},${c.name}`).join("\n");
  } catch {
    return json;
  }
}

function linesToCoins(text: string): { coins: Array<{ id: string; symbol: string; name: string }>; invalidLines: number[] } {
  const coins: Array<{ id: string; symbol: string; name: string }> = [];
  const invalidLines: number[] = [];
  const seen = new Set<string>();
  text.split(/\r?\n/).forEach((line, i) => {
    const t = line.trim();
    if (t === "") return;
    const parts = t.split(",").map((p) => p.trim());
    if (parts.length !== 3 || parts.some((p) => p === "") || !/^[a-z0-9][a-z0-9-]*$/.test(parts[0].toLowerCase())) {
      invalidLines.push(i + 1);
      return;
    }
    const id = parts[0].toLowerCase();
    if (seen.has(id)) {
      invalidLines.push(i + 1);
      return;
    }
    seen.add(id);
    coins.push({ id, symbol: parts[1].toUpperCase(), name: parts[2] });
  });
  return { coins, invalidLines };
}

/** 系统设置：system_settings 键值真实读写（密钥仍只放服务端环境变量）。 */
export default function AdminSettingsPage() {
  const router = useRouter();
  const [items, setItems] = useState<Setting[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [newKey, setNewKey] = useState("");
  const [newValue, setNewValue] = useState("");
  const [okMsg, setOkMsg] = useState("");
  const [savedDrafts, setSavedDrafts] = useState<Record<string, string>>({});
  // 备份导出记录（F3 N14）：最近 5 条，导出后刷新。
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [backupsErr, setBackupsErr] = useState("");
  const { err, run } = useErr();
  // MFA 两步验证（B 轮）：本人自助绑定/解绑/重新生成恢复码/撤销全部会话。
  const [mfaStatus, setMfaStatus] = useState<MfaStatus | null>(null);
  const [mfaSetup, setMfaSetup] = useState<MfaSetup | null>(null);
  const [mfaSetupCode, setMfaSetupCode] = useState("");
  const [mfaRecoveryCodes, setMfaRecoveryCodes] = useState<string[] | null>(null);
  const [mfaRegenCode, setMfaRegenCode] = useState("");
  const [mfaDisableCode, setMfaDisableCode] = useState("");
  const loadMfa = async () => {
    try {
      setMfaStatus(await api<MfaStatus>("/api/admin/auth/mfa/status"));
    } catch {
      setMfaStatus(null); // 迁移未应用时本区显示提示，不阻塞设置页
    }
  };
  // 市场行情（G3）：首页币价清单与刷新间隔，后台可配（system_settings
  // market_coins_default / market_coins_expanded / market_refresh_seconds）。
  // 留空 = 使用内置默认清单（BTC/ETH/SOL/TRX/BNB/TON 等，见 lib/market.ts）。
  const [marketDefault, setMarketDefault] = useState("");
  const [marketExpanded, setMarketExpanded] = useState("");
  const [marketRefresh, setMarketRefresh] = useState("30");
  const [savedMarket, setSavedMarket] = useState({ def: "", exp: "", ref: "30" });
  const marketDirty =
    marketDefault !== savedMarket.def || marketExpanded !== savedMarket.exp || marketRefresh !== savedMarket.ref;
  // 站内搜索（G8）：搜索范围开关与每组结果上限，后台可配（system_settings
  // search_scope_platforms / search_scope_community / search_limit_platforms /
  // search_limit_community；未配时平台与帖子都搜、各 20 条，见 lib/search.ts）。
  const [searchPlatforms, setSearchPlatforms] = useState(true);
  const [searchCommunity, setSearchCommunity] = useState(true);
  const [searchLimitP, setSearchLimitP] = useState("20");
  const [searchLimitC, setSearchLimitC] = useState("20");
  const [savedSearch, setSavedSearch] = useState({ p: true, c: true, lp: "20", lc: "20" });
  // 搜索匹配权重（F3 N12）：字段→字符串值；未配时用 DEFAULT_SEARCH_WEIGHTS。
  const [searchWeights, setSearchWeights] = useState<Record<string, string>>(
    Object.fromEntries(SEARCH_WEIGHT_SETTING_KEYS.map((k) => [k.field, String(DEFAULT_SEARCH_WEIGHTS[k.field])])),
  );
  const [savedSearchWeights, setSavedSearchWeights] = useState<Record<string, string>>(
    Object.fromEntries(SEARCH_WEIGHT_SETTING_KEYS.map((k) => [k.field, String(DEFAULT_SEARCH_WEIGHTS[k.field])])),
  );
  const searchDirty =
    searchPlatforms !== savedSearch.p || searchCommunity !== savedSearch.c ||
    searchLimitP !== savedSearch.lp || searchLimitC !== savedSearch.lc ||
    JSON.stringify(searchWeights) !== JSON.stringify(savedSearchWeights);
  // 区块链浏览器（F1，N15）：地址交易分页上限与带筛选时的服务端扫描页数，
  // 后台可配（system_settings explorer_tx_max_pages /
  // explorer_tx_filter_scan_pages；未配时各 10 页，每页 10 笔，
  // 见 lib/chains/tx-config.ts）。
  const [explorerMaxPages, setExplorerMaxPages] = useState("10");
  const [explorerScanPages, setExplorerScanPages] = useState("10");
  const [savedExplorer, setSavedExplorer] = useState({ max: "10", scan: "10" });
  const explorerDirty =
    explorerMaxPages !== savedExplorer.max || explorerScanPages !== savedExplorer.scan;
  // 图片上传（A 组，R2）：单文件上限、允许类型、每小时/每日上限，后台可配
  // （system_settings.upload_config JSON；缺键时读 lib/uploads.ts 默认值）。
  // 存储用量读 /api/admin/uploads/stats（只读统计，不含任何密钥）。
  const UPLOAD_MIME_OPTIONS = [
    { mime: "image/jpeg", label: "JPEG" },
    { mime: "image/png", label: "PNG" },
    { mime: "image/webp", label: "WebP" },
    { mime: "image/gif", label: "GIF" },
  ] as const;
  const [uploadMaxMB, setUploadMaxMB] = useState("5");
  const [uploadHour, setUploadHour] = useState("20");
  const [uploadDay, setUploadDay] = useState("100");
  const [uploadMimes, setUploadMimes] = useState<string[]>(["image/jpeg", "image/png", "image/webp", "image/gif"]);
  const [savedUpload, setSavedUpload] = useState({ max: "5", hour: "20", day: "100", mimes: ["image/jpeg", "image/png", "image/webp", "image/gif"] });
  const [uploadStats, setUploadStats] = useState<{ totalBytes: number; totalCount: number; byPurpose: Array<{ purpose: string; bytes: number; count: number }> } | null>(null);
  const uploadDirty =
    uploadMaxMB !== savedUpload.max || uploadHour !== savedUpload.hour || uploadDay !== savedUpload.day ||
    JSON.stringify([...uploadMimes].sort()) !== JSON.stringify([...savedUpload.mimes].sort());
  const dirty =
    (JSON.stringify(drafts) !== JSON.stringify(savedDrafts) && Object.keys(savedDrafts).length > 0) || marketDirty || searchDirty || explorerDirty || uploadDirty;
  useDirtyGuard(dirty);

  const load = async () => {
    setLoadErr("");
    let d: { items: Setting[] };
    try {
      d = await api<{ items: Setting[] }>("/api/admin/settings");
    } catch (e) {
      setLoadErr(e instanceof Error ? e.message : "加载失败");
      setLoading(false);
      return;
    }
    setItems(d.items);
    try {
      const b = await api<PageData<BackupRecord>>("/api/admin/backup?limit=5");
      setBackups(b.items);
      setBackupsErr("");
    } catch (e) {
      setBackups([]);
      setBackupsErr(e instanceof Error ? e.message : "加载失败");
    }
    const next = Object.fromEntries(d.items.map((s) => [s.key, s.value]));
    setDrafts(next);
    setSavedDrafts(next);
    const def = next.market_coins_default ?? "";
    const exp = next.market_coins_expanded ?? "";
    const ref = next.market_refresh_seconds ?? "30";
    setMarketDefault(def ? coinsToLines(def) : "");
    setMarketExpanded(exp ? coinsToLines(exp) : "");
    setMarketRefresh(ref);
    setSavedMarket({ def: def ? coinsToLines(def) : "", exp: exp ? coinsToLines(exp) : "", ref });
    const sp = next.search_scope_platforms ?? "1";
    const sc = next.search_scope_community ?? "1";
    const lp = next.search_limit_platforms ?? "20";
    const lc = next.search_limit_community ?? "20";
    setSearchPlatforms(sp !== "0");
    setSearchCommunity(sc !== "0");
    setSearchLimitP(lp);
    setSearchLimitC(lc);
    setSavedSearch({ p: sp !== "0", c: sc !== "0", lp, lc });
    // F1（N15）：区块链浏览器分页/扫描配置。
    const em = next.explorer_tx_max_pages ?? "10";
    const es = next.explorer_tx_filter_scan_pages ?? "10";
    setExplorerMaxPages(em);
    setExplorerScanPages(es);
    setSavedExplorer({ max: em, scan: es });
    const w: Record<string, string> = {};
    for (const k of SEARCH_WEIGHT_SETTING_KEYS) {
      w[k.field] = next[k.setting] ?? String(DEFAULT_SEARCH_WEIGHTS[k.field]);
    }
    setSearchWeights(w);
    setSavedSearchWeights(w);
    // 图片上传配置（A 组）：upload_config JSON 缺键时回默认值。
    try {
      const up = next.upload_config ? (JSON.parse(next.upload_config) as { maxFileSizeMB?: number; allowedMimes?: string[]; maxUploadsPerHour?: number; maxUploadsPerDay?: number }) : {};
      const max = String(up.maxFileSizeMB ?? 5);
      const hour = String(up.maxUploadsPerHour ?? 20);
      const day = String(up.maxUploadsPerDay ?? 100);
      const mimes = Array.isArray(up.allowedMimes) && up.allowedMimes.length > 0 ? up.allowedMimes : ["image/jpeg", "image/png", "image/webp", "image/gif"];
      setUploadMaxMB(max);
      setUploadHour(hour);
      setUploadDay(day);
      setUploadMimes(mimes);
      setSavedUpload({ max, hour, day, mimes });
    } catch {
      setUploadMaxMB("5");
      setUploadHour("20");
      setUploadDay("100");
      setUploadMimes(["image/jpeg", "image/png", "image/webp", "image/gif"]);
      setSavedUpload({ max: "5", hour: "20", day: "100", mimes: ["image/jpeg", "image/png", "image/webp", "image/gif"] });
    }
    try {
      const s = await api<{ config: unknown; usage: { totalBytes: number; totalCount: number; byPurpose: Array<{ purpose: string; bytes: number; count: number }> } }>("/api/admin/uploads/stats");
      setUploadStats(s.usage);
    } catch {
      setUploadStats(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    run(load);
    run(loadMfa);
  }, [run]);

  async function startMfaSetup() {
    await run(async () => {
      const d = await api<MfaSetup>("/api/admin/auth/mfa/setup/start", { method: "POST" });
      setMfaSetup(d);
      setMfaSetupCode("");
      setMfaRecoveryCodes(null);
      setOkMsg("已生成绑定二维码：请用 Authenticator App 扫码，输入 6 位验证码完成绑定。");
    });
  }

  async function confirmMfaSetup(e: React.FormEvent) {
    e.preventDefault();
    await run(async () => {
      const d = await api<{ recoveryCodes: string[] }>("/api/admin/auth/mfa/setup/confirm", {
        method: "POST",
        body: JSON.stringify({ code: mfaSetupCode }),
      });
      setMfaRecoveryCodes(d.recoveryCodes);
      setMfaSetup(null);
      setMfaSetupCode("");
      setOkMsg("MFA 已启用：请立即保存下方的 10 个恢复码（只显示一次），丢失手机时凭恢复码登录。");
      await loadMfa();
    });
  }

  async function regenMfaCodes(e: React.FormEvent) {
    e.preventDefault();
    await run(async () => {
      const d = await api<{ recoveryCodes: string[] }>("/api/admin/auth/mfa/recovery-codes", {
        method: "POST",
        body: JSON.stringify({ code: mfaRegenCode }),
      });
      setMfaRecoveryCodes(d.recoveryCodes);
      setMfaRegenCode("");
      setOkMsg("恢复码已重新生成，旧码全部作废：请立即保存下方的新恢复码（只显示一次）。");
      await loadMfa();
    });
  }

  async function disableMfa(e: React.FormEvent) {
    e.preventDefault();
    if (!window.confirm("确定解绑 MFA 吗？解绑后该账号恢复仅密码登录。")) return;
    await run(async () => {
      await api("/api/admin/auth/mfa/disable", { method: "POST", body: JSON.stringify({ code: mfaDisableCode }) });
      setMfaDisableCode("");
      setOkMsg("MFA 已解绑，账号恢复仅密码登录。");
      await loadMfa();
    });
  }

  async function revokeOwnSessions() {
    if (!window.confirm("确定撤销自己账号的全部登录会话吗？撤销后须重新登录（含当前会话）。")) return;
    await run(async () => {
      await api("/api/admin/auth/sessions/revoke-all", { method: "POST" });
      router.replace("/admin/login");
    });
  }

  async function saveMarket() {
    await run(async () => {
      const d = linesToCoins(marketDefault);
      const e = linesToCoins(marketExpanded);
      if (d.invalidLines.length > 0) {
        throw new Error(`默认清单第 ${d.invalidLines.join("、")} 行格式错误（每行 id,symbol,name，如 bitcoin,BTC,Bitcoin）。`);
      }
      if (e.invalidLines.length > 0) {
        throw new Error(`展开清单第 ${e.invalidLines.join("、")} 行格式错误（每行 id,symbol,name，如 bitcoin,BTC,Bitcoin）。`);
      }
      if (marketDefault.trim() !== "" && d.coins.length === 0) {
        throw new Error("默认清单为空：至少填一个币种，或留空使用默认清单。");
      }
      const refresh = Number(marketRefresh);
      if (!Number.isFinite(refresh) || refresh < 10 || refresh > 300) {
        throw new Error("刷新间隔须为 10–300 秒。");
      }
      await api("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({
          settings: {
            market_coins_default: marketDefault.trim() === "" ? "" : JSON.stringify(d.coins),
            market_coins_expanded: marketExpanded.trim() === "" ? "" : JSON.stringify(e.coins),
            market_refresh_seconds: String(Math.round(refresh)),
          },
        }),
      });
      setOkMsg("市场行情配置已保存：首页币价与 /api/market 下一请求即按新清单渲染（已记审计日志）。");
      await load();
    });
  }

  async function saveSearch() {
    await run(async () => {
      const lp = Number(searchLimitP);
      const lc = Number(searchLimitC);
      if (!Number.isInteger(lp) || lp < 1 || lp > 50) {
        throw new Error("平台结果上限须为 1–50 的整数。");
      }
      if (!Number.isInteger(lc) || lc < 1 || lc > 50) {
        throw new Error("帖子结果上限须为 1–50 的整数。");
      }
      if (!searchPlatforms && !searchCommunity) {
        throw new Error("至少保留一个搜索范围（平台或帖子），否则站内搜索将无任何结果。");
      }
      // 权重逐项校验（与服务端 validateSearchWeightSetting 同口径）：非法值拒绝保存。
      const weightSettings: Record<string, string> = {};
      for (const k of SEARCH_WEIGHT_SETTING_KEYS) {
        const n = Number((searchWeights[k.field] ?? "").trim());
        if (!Number.isInteger(n) || n < k.min || n > k.max) {
          throw new Error(`搜索权重「${k.label}」须为 ${k.min}–${k.max} 的整数（当前默认值 ${DEFAULT_SEARCH_WEIGHTS[k.field]}）。`);
        }
        weightSettings[k.setting] = String(n);
      }
      await api("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({
          settings: {
            search_scope_platforms: searchPlatforms ? "1" : "0",
            search_scope_community: searchCommunity ? "1" : "0",
            search_limit_platforms: String(lp),
            search_limit_community: String(lc),
            ...weightSettings,
          },
        }),
      });
      setOkMsg("站内搜索配置已保存：站内搜索页下一请求即按新范围、上限与权重渲染（已记审计日志）。");
      await load();
    });
  }

  /** F1（N15）：保存区块链浏览器分页/扫描配置（服务端再校验 1–50）。 */
  async function saveExplorer() {
    await run(async () => {
      const max = Number(explorerMaxPages);
      const scan = Number(explorerScanPages);
      if (!Number.isInteger(max) || max < 1 || max > 50) {
        throw new Error("交易分页上限须为 1–50 的整数。");
      }
      if (!Number.isInteger(scan) || scan < 1 || scan > 50) {
        throw new Error("筛选扫描页数须为 1–50 的整数。");
      }
      await api("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({
          settings: {
            explorer_tx_max_pages: String(max),
            explorer_tx_filter_scan_pages: String(scan),
          },
        }),
      });
      setOkMsg("区块链浏览器配置已保存：浏览器结果页与导出接口下一请求即按新上限渲染（已记审计日志）。");
      await load();
    });
  }

  /** 图片上传（A 组）：保存上传上限与允许类型（服务端再钳制 1–20MB 等范围）。 */
  async function saveUpload() {
    await run(async () => {
      const max = Number(uploadMaxMB);
      const hour = Number(uploadHour);
      const day = Number(uploadDay);
      if (!Number.isInteger(max) || max < 1 || max > 20) {
        throw new Error("单文件上限须为 1–20MB 的整数。");
      }
      if (!Number.isInteger(hour) || hour < 1 || hour > 1000) {
        throw new Error("每小时上限须为 1–1000 的整数。");
      }
      if (!Number.isInteger(day) || day < 1 || day > 10000) {
        throw new Error("每日上限须为 1–10000 的整数。");
      }
      if (uploadMimes.length === 0) {
        throw new Error("至少允许一种图片类型。");
      }
      await api("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify({
          settings: {
            upload_config: JSON.stringify({
              maxFileSizeMB: max,
              allowedMimes: uploadMimes,
              maxUploadsPerHour: hour,
              maxUploadsPerDay: day,
            }),
          },
        }),
      });
      setOkMsg("图片上传配置已保存：发帖/文章/广告上传下一请求即按新上限与类型校验（已记审计日志）。");
      await load();
    });
  }

  /** F3（N14）：一键导出全库备份（SQL/JSON 文件下载，仅超级管理员；失败时显示服务端原因）。 */
  async function exportBackup(format: "sql" | "json") {
    await run(async () => {
      const res = await fetch(`/api/admin/backup/export?format=${format}`);
      if (!res.ok) {
        let msg = `导出失败（HTTP ${res.status}）`;
        try {
          const j = (await res.json()) as { error?: { message?: string } };
          if (j.error?.message) msg = j.error.message;
        } catch { /* 非 JSON 错误体时用默认文案 */ }
        throw new Error(msg);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const disp = res.headers.get("Content-Disposition") ?? "";
      const m = /filename="([^"]+)"/.exec(disp);
      a.download = m?.[1] ?? `jb8-ai-backup.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      setOkMsg(`全库备份（${format.toUpperCase()}）已开始下载：请妥善保管文件，含管理员账号哈希等敏感字段，不得外传；恢复方法见 docs/BACKUP_RECOVERY.md。`);
      await load();
    });
  }

  /** 放弃更改（真重置）：通用配置 drafts + 市场/搜索/浏览器/上传四分区 state 全部回到已保存值，dirty 随之清零。 */
  function discardAll() {
    setDrafts(savedDrafts);
    setMarketDefault(savedMarket.def);
    setMarketExpanded(savedMarket.exp);
    setMarketRefresh(savedMarket.ref);
    setSearchPlatforms(savedSearch.p);
    setSearchCommunity(savedSearch.c);
    setSearchLimitP(savedSearch.lp);
    setSearchLimitC(savedSearch.lc);
    setSearchWeights(savedSearchWeights);
    setExplorerMaxPages(savedExplorer.max);
    setExplorerScanPages(savedExplorer.scan);
    setUploadMaxMB(savedUpload.max);
    setUploadHour(savedUpload.hour);
    setUploadDay(savedUpload.day);
    setUploadMimes([...savedUpload.mimes]);
  }

  async function saveAll() {
    await run(async () => {
      await api("/api/admin/settings", { method: "PUT", body: JSON.stringify({ settings: drafts }) });
      setOkMsg("系统设置已保存（已记审计日志）。");
      await load();
    });
  }

  async function addKey(e: React.FormEvent) {
    e.preventDefault();
    await run(async () => {
      await api("/api/admin/settings", { method: "PUT", body: JSON.stringify({ key: newKey.trim(), value: newValue }) });
      setOkMsg(`配置项 ${newKey.trim()} 已保存。`);
      setNewKey("");
      setNewValue("");
      await load();
    });
  }

  return (
    <div>
      <PageHead title="系统设置" intro="站点与环境配置（system_settings）。保存后即时生效并记审计日志；密钥只放服务端环境变量，绝不在此填写。" />
      <div className="mt-5 grid gap-3 sm:grid-cols-3">
        <Link href="/admin/content" className="rounded-2xl border border-white/10 bg-[#0d1428] px-4 py-3 transition-colors hover:border-[#7C5CFF]/50">
          <span className="block text-sm font-medium text-white">品牌主题与语言 →</span>
          <span className="block text-xs text-zinc-400">Logo、动效、品牌主色、语言自适应在内容编辑页配置</span>
        </Link>
        <Link href="/admin/audit" className="rounded-2xl border border-white/10 bg-[#0d1428] px-4 py-3 transition-colors hover:border-[#7C5CFF]/50">
          <span className="block text-sm font-medium text-white">权限日志 →</span>
          <span className="block text-xs text-zinc-400">角色权限矩阵、管理员、操作审计</span>
        </Link>
        <div className="rounded-2xl border border-white/10 bg-[#0d1428] px-4 py-3">
          <span className="block text-sm font-medium text-white">备份与监控</span>
          <span className="block text-xs text-zinc-400">全库备份导出（F3 N14）：一键下载 D1 全库 SQL 或 JSON，恢复方法见 docs/BACKUP_RECOVERY.md。没有全自动定时备份——定时导出需另行接入 Cloudflare Cron Trigger + R2（未立项），不要把手动导出当成自动备份。恢复演练尚未执行，演练前不要把备份当作已验证。</span>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void exportBackup("sql")}
              className="rounded-xl border border-[#7C5CFF]/50 bg-[#7C5CFF]/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-[#7C5CFF]/25"
            >
              导出全库备份 SQL ↓（仅超级管理员）
            </button>
            <button
              type="button"
              onClick={() => void exportBackup("json")}
              className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
            >
              导出全库备份 JSON ↓（仅超级管理员）
            </button>
            <button
              type="button"
              onClick={() => {
                const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), settings: items ?? [] }, null, 2)], { type: "application/json;charset=utf-8" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `jb8-system-settings-${new Date().toISOString().slice(0, 10)}.json`;
                a.click();
                URL.revokeObjectURL(url);
                setOkMsg(`已导出当前 ${(items ?? []).length} 项系统设置 JSON（仅配置项快照，不是 D1 全库备份）。`);
              }}
              className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
            >
              导出系统设置 JSON ↓
            </button>
          </div>
          {loading ? (
            <Skeleton className="mt-2 h-10" />
          ) : backupsErr ? (
            <p role="alert" className="mt-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">备份记录加载失败：{backupsErr}（请重试导出或检查接口）。</p>
          ) : backups.length > 0 ? (
            <ul className="mt-2 space-y-1 text-xs text-zinc-400">
              {backups.map((b) => (
                <li key={b.id}>
                  {b.created_at.slice(0, 19).replace("T", " ")} · {b.format.toUpperCase()} · {b.table_count} 表 / {b.row_count} 行 / {(b.byte_size / 1024).toFixed(1)} KB
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="暂无备份导出记录" desc="应用 migration-029 后首次导出即产生记录。" />
          )}
        </div>
      </div>
      <Err text={err} />
      <Ok text={okMsg} />
      <Section title="账号安全（MFA 两步验证）" desc="自愿启用，默认关闭；未绑定的账号登录流程不变。TOTP 密钥经服务端密钥 AES-GCM 加密后存库，恢复码只存哈希、明文只显示一次。">
        {mfaStatus === null ? (
          <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">MFA 状态暂不可读（可能尚未应用 migration-043）：请先应用迁移再绑定；未绑定前登录不受影响。</p>
        ) : (
          <>
            <p className="text-sm text-zinc-300">
              当前状态：{mfaStatus.enabled ? `已启用${mfaStatus.enabledAt ? `（${mfaStatus.enabledAt.slice(0, 19).replace("T", " ")}）` : ""}，剩余恢复码 ${mfaStatus.recoveryCodesRemaining} 个` : "未启用"}
            </p>
            {!mfaStatus.enabled && !mfaSetup ? (
              <div className="mt-3">
                <Btn onClick={() => void startMfaSetup()}>开始绑定 MFA</Btn>
                <p className="mt-2 text-xs text-zinc-500">绑定后登录需密码 + Authenticator App 6 位验证码；请先确认服务端已配置 MFA_ENCRYPTION_KEY，否则会返回 503 配置缺失提示。</p>
              </div>
            ) : null}
            {mfaSetup ? (
              <div className="mt-4 grid gap-4 rounded-xl border border-zinc-800 bg-[#0d1428] p-4 sm:grid-cols-2">
                <div>
                  <p className="text-sm font-medium text-zinc-200">1. 用 Authenticator App（Google / Microsoft Authenticator 等）扫码</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={mfaSetup.qrDataUrl} alt="MFA 绑定二维码" width={240} height={240} className="mt-2 rounded-lg bg-white p-2" />
                  <p className="mt-2 text-xs break-all text-zinc-500">无法扫码时手动添加：密钥 <code className="text-sky-300">{mfaSetup.secret}</code>（账号 {mfaSetup.account}，发行方 JB8.ai）</p>
                </div>
                <form onSubmit={confirmMfaSetup} className="space-y-3">
                  <p className="text-sm font-medium text-zinc-200">2. 输入 App 中的 6 位验证码完成绑定</p>
                  <Field label="6 位验证码" value={mfaSetupCode} onChange={setMfaSetupCode} placeholder="123456" required autoComplete="one-time-code" />
                  <div className="flex gap-2">
                    <Btn type="submit">验证并启用 MFA</Btn>
                    <Btn kind="ghost" onClick={() => { setMfaSetup(null); setMfaSetupCode(""); }}>取消</Btn>
                  </div>
                  <p className="text-xs text-zinc-500">绑定二维码 10 分钟内有效；验证通过才算绑定成功。</p>
                </form>
              </div>
            ) : null}
            {mfaRecoveryCodes ? (
              <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
                <p className="text-sm font-medium text-amber-200">恢复码（只显示一次，请立即复制保存到安全位置；每个恢复码只能用一次）</p>
                <ul className="mt-2 grid gap-1 font-mono text-sm text-zinc-100 sm:grid-cols-2">
                  {mfaRecoveryCodes.map((c) => <li key={c}>{c}</li>)}
                </ul>
                <div className="mt-3">
                  <Btn
                    kind="subtle"
                    onClick={() => {
                      void navigator.clipboard?.writeText(mfaRecoveryCodes.join("\n"));
                      setOkMsg("恢复码已复制到剪贴板，请保存到安全位置后关闭本提示。");
                    }}
                  >
                    复制全部恢复码
                  </Btn>
                </div>
              </div>
            ) : null}
            {mfaStatus.enabled ? (
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <form onSubmit={regenMfaCodes} className="space-y-3 rounded-xl border border-zinc-800 bg-[#0d1428] p-4">
                  <p className="text-sm font-medium text-zinc-200">重新生成恢复码（旧码立即作废）</p>
                  <Field label="当前 6 位验证码（确认身份）" value={mfaRegenCode} onChange={setMfaRegenCode} placeholder="123456" required autoComplete="one-time-code" />
                  <Btn type="submit">重新生成恢复码</Btn>
                </form>
                <form onSubmit={disableMfa} className="space-y-3 rounded-xl border border-zinc-800 bg-[#0d1428] p-4">
                  <p className="text-sm font-medium text-zinc-200">解绑 MFA（恢复仅密码登录）</p>
                  <Field label="当前 6 位验证码或恢复码" value={mfaDisableCode} onChange={setMfaDisableCode} placeholder="123456 或 XXXXX-XXXXX" required autoComplete="one-time-code" />
                  <Btn kind="danger" type="submit">解绑 MFA</Btn>
                </form>
              </div>
            ) : null}
            <div className="mt-4">
              <Btn kind="subtle" onClick={() => void revokeOwnSessions()}>撤销自己账号的全部会话</Btn>
              <p className="mt-2 text-xs text-zinc-500">撤销后所有设备（含当前会话）须重新登录；超级管理员可在“用户与登录”页撤销任一账号的全部会话或 MFA。</p>
            </div>
          </>
        )}
      </Section>
      <Section title="市场行情（首页币价）">
        <p className="text-xs text-zinc-400">
          首页币价币种清单与刷新间隔。币种 id 须为 CoinGecko id（如 bitcoin、the-open-network）；未知 id 的币种只会显示“暂无报价”，不会编造价格。
          清单留空时使用内置默认清单（默认 6 币：BTC / ETH / SOL / TRX / BNB / TON；展开 20 币，见 lib/market.ts）。保存后下一请求即生效。
        </p>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-zinc-200">默认清单（首页默认显示，每行 id,symbol,name）</label>
            <textarea
              rows={8}
              value={marketDefault}
              onChange={(e) => setMarketDefault(e.target.value)}
              placeholder={"bitcoin,BTC,Bitcoin\nethereum,ETH,Ethereum\nsolana,SOL,Solana\n…（留空使用默认清单）"}
              className="w-full rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 font-mono text-sm text-zinc-100 outline-none focus:border-sky-500"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-zinc-200">展开清单（点“展开”后显示，每行 id,symbol,name）</label>
            <textarea
              rows={8}
              value={marketExpanded}
              onChange={(e) => setMarketExpanded(e.target.value)}
              placeholder={"bitcoin,BTC,Bitcoin\n…\ntether,USDT,Tether\nusd-coin,USDC,USD Coin\n…（留空使用默认展开清单）"}
              className="w-full rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 font-mono text-sm text-zinc-100 outline-none focus:border-sky-500"
            />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="w-48">
            <Field label="刷新间隔（秒，10–300）" value={marketRefresh} onChange={setMarketRefresh} type="number" />
          </div>
          <Btn disabled={!marketDirty} onClick={saveMarket}>保存市场行情配置{marketDirty ? "（有改动）" : ""}</Btn>
          {marketDirty ? <span className="text-xs text-amber-300">有未保存的改动（离开页面前会提醒）。</span> : null}
        </div>
      </Section>
      <Section title="站内搜索（搜索范围、结果上限与匹配权重）">
        <p className="text-xs text-zinc-400">
          站内搜索页（/[locale]/search）搜哪些内容、每组最多返回多少条，以及各匹配项的排序权重（数值越大越优先；匹配规则：精确 &gt; 前缀 &gt; 子串 &gt; 别名 &gt; 子序列 &gt; 容错，权重默认值见各字段括号）。保存后下一请求即生效；非法值拒绝保存并回默认。
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-200">
            <input type="checkbox" checked={searchPlatforms} onChange={(e) => setSearchPlatforms(e.target.checked)} className="h-4 w-4 accent-[#7C5CFF]" />
            搜平台（Web3 App）
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-200">
            <input type="checkbox" checked={searchCommunity} onChange={(e) => setSearchCommunity(e.target.checked)} className="h-4 w-4 accent-[#7C5CFF]" />
            搜趣社区帖子
          </label>
          <div className="w-40">
            <Field label="平台结果上限（1–50）" value={searchLimitP} onChange={setSearchLimitP} type="number" />
          </div>
          <div className="w-40">
            <Field label="帖子结果上限（1–50）" value={searchLimitC} onChange={setSearchLimitC} type="number" />
          </div>
          <Btn disabled={!searchDirty} onClick={saveSearch}>保存搜索配置{searchDirty ? "（有改动）" : ""}</Btn>
          {searchDirty ? <span className="text-xs text-amber-300">有未保存的改动（离开页面前会提醒）。</span> : null}
        </div>
        <div className="mt-4 rounded-xl border border-zinc-800 bg-[#0d1428] p-3">
          <p className="text-sm font-medium text-zinc-200">搜索权重（F3 N12）</p>
          <p className="mt-1 text-xs text-zinc-400">匹配项权重 0–1000、整串加分 0–10000；数值越大该匹配越靠前。留空或非法值保存时拒绝（不静默回默认）；删除某键可恢复默认值（见括号）。</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SEARCH_WEIGHT_SETTING_KEYS.map((k) => (
              <Field
                key={k.field}
                label={`${k.label}（${k.min}–${k.max}，默认 ${DEFAULT_SEARCH_WEIGHTS[k.field]}）`}
                value={searchWeights[k.field] ?? String(DEFAULT_SEARCH_WEIGHTS[k.field])}
                onChange={(v) => setSearchWeights((x) => ({ ...x, [k.field]: v }))}
                type="number"
              />
            ))}
          </div>
        </div>
      </Section>
      <Section title="区块链浏览器（交易分页与筛选扫描）">
        <p className="text-xs text-zinc-400">
          地址交易列表每页 10 笔。分页上限：结果页与导出接口最多可翻到第几页（默认 10 页，即最新 100 笔；旧上限为 3 页）。
          筛选扫描页数：带筛选（发送方/接收方/金额/状态/日期）或币种筛选时，服务端一次扫描的页数（默认 10 页，即最新 100 笔），筛选在扫描到的窗口内全量生效，超出窗口的更早历史不在筛选范围内、结果页如实标注。
          EVM / TON / NEAR / SUI / Aptos / Cosmos / Stellar / Polkadot 适配器暂只返回单页，其扫描窗口为最新 10 笔，范围说明以实际扫描量为准。保存后下一请求即生效。
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="w-40">
            <Field label="交易分页上限（页，1–50）" value={explorerMaxPages} onChange={setExplorerMaxPages} type="number" />
          </div>
          <div className="w-40">
            <Field label="筛选扫描页数（页，1–50）" value={explorerScanPages} onChange={setExplorerScanPages} type="number" />
          </div>
          <Btn disabled={!explorerDirty} onClick={saveExplorer}>保存浏览器配置{explorerDirty ? "（有改动）" : ""}</Btn>
          {explorerDirty ? <span className="text-xs text-amber-300">有未保存的改动（离开页面前会提醒）。</span> : null}
        </div>
      </Section>
      <Section title="图片上传（R2 对象存储）">
        <p className="text-xs text-zinc-400">
          帖子、文章封面与广告素材的本地直传配置：文件存 R2 桶 jb8-ai-uploads（绑定 UPLOADS），元数据存 D1 uploads 表（migration-042）。
          桶须先在 Cloudflare Dashboard 启用 R2 后创建，未建桶时上传接口报 503；单文件上限与类型以后台此处为准，服务端按文件头魔数校验、不只看扩展名。
          上传限流按用户计数（每小时/每日），不存原始 IP。保存后下一请求即生效。
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="w-40">
            <Field label="单文件上限（MB，1–20）" value={uploadMaxMB} onChange={setUploadMaxMB} type="number" />
          </div>
          <div className="w-40">
            <Field label="每小时上限（次，1–1000）" value={uploadHour} onChange={setUploadHour} type="number" />
          </div>
          <div className="w-40">
            <Field label="每日上限（次，1–10000）" value={uploadDay} onChange={setUploadDay} type="number" />
          </div>
          <Btn disabled={!uploadDirty} onClick={saveUpload}>保存上传配置{uploadDirty ? "（有改动）" : ""}</Btn>
          {uploadDirty ? <span className="text-xs text-amber-300">有未保存的改动（离开页面前会提醒）。</span> : null}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
          {UPLOAD_MIME_OPTIONS.map((o) => (
            <label key={o.mime} className="flex cursor-pointer items-center gap-2 text-sm text-zinc-200">
              <input
                type="checkbox"
                checked={uploadMimes.includes(o.mime)}
                onChange={(e) => setUploadMimes((x) => (e.target.checked ? [...x, o.mime] : x.filter((m) => m !== o.mime)))}
                className="h-4 w-4 accent-[#7C5CFF]"
              />
              {o.label}
            </label>
          ))}
        </div>
        <p className="mt-3 text-xs text-zinc-400">
          存储用量：
          {uploadStats
            ? `共 ${uploadStats.totalCount} 个文件、${(uploadStats.totalBytes / 1024).toFixed(1)} KB` +
              (uploadStats.byPurpose.length > 0
                ? `（${uploadStats.byPurpose.map((p) => `${p.purpose} ${p.count} 个/${(p.bytes / 1024).toFixed(1)} KB`).join("、")}）`
                : "")
            : "暂不可用（请先应用 migration-042，或检查 /api/admin/uploads/stats）。"}
        </p>
      </Section>
      <Section title="底部浮条（关闭记忆与每日上限）">
        <p className="text-xs text-zinc-400">
          关闭浮条后多少天内不再出现、同一用户每天最多看到浮条几次；留空按默认值（关闭记忆 7 天、每天 3 次），非法值同样回落默认值，不报错。
        </p>
        <p className="mt-2 text-xs text-amber-300/90">
          注意：下方按钮保存的是本页全部未保存的配置（通用配置项与市场、搜索、浏览器、上传各分区），不只保存浮条两项；各分区也可点各自的保存按钮单独保存。
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="w-56">
            <Field label="底部浮条关闭记忆天数（1–30，默认 7）" value={drafts["floating_ad_dismiss_days"] ?? ""} onChange={(v) => setDrafts((x) => ({ ...x, floating_ad_dismiss_days: v }))} type="number" hint="关闭浮条后多少天内不再出现；留空/非法值按 7 天" />
          </div>
          <div className="w-56">
            <Field label="底部浮条每日每用户上限（≥1，默认 3）" value={drafts["floating_ad_freq_cap_per_day"] ?? ""} onChange={(v) => setDrafts((x) => ({ ...x, floating_ad_freq_cap_per_day: v }))} type="number" hint="同一用户每天最多看到浮条的次数；留空按 3 次" />
          </div>
          <Btn disabled={!dirty} onClick={saveAll}>保存全部配置{dirty ? "（有改动）" : ""}</Btn>
        </div>
      </Section>
      <Section title="配置项">
        {loadErr ? (
          <ErrorState text={loadErr} onRetry={load} />
        ) : (
          <Table
            loading={loading}
            headers={["配置项", "当前值", "更新时间"]}
            rows={(items ?? []).map((s) => [
            <code key="k" className="text-xs text-sky-300">{s.key}</code>,
            <input
              key="v"
              value={drafts[s.key] ?? ""}
              onChange={(e) => setDrafts((x) => ({ ...x, [s.key]: e.target.value }))}
              className="w-full min-w-64 rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 text-sm text-zinc-100 outline-none focus:border-sky-500"
            />,
            s.updated_at ? s.updated_at.slice(0, 19).replace("T", " ") : "—",
          ])}
          />
        )}
      </Section>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Btn disabled={!dirty} onClick={saveAll}>保存全部修改{dirty ? "（有改动）" : ""}</Btn>
        {dirty ? (
          <Btn kind="ghost" onClick={discardAll}>放弃更改</Btn>
        ) : null}
        {dirty ? <span className="text-xs text-amber-300">有未保存的改动（离开页面前会提醒）。</span> : null}
      </div>
      <form onSubmit={addKey} className="mt-8 grid gap-3 rounded-xl border border-zinc-800 bg-[#111a30] p-4 sm:grid-cols-3">
        <Field label="新增配置键（小写字母/数字/下划线）" value={newKey} onChange={setNewKey} required />
        <Field label="值" value={newValue} onChange={setNewValue} />
        <div className="flex items-end"><Btn type="submit">新增配置项</Btn></div>
      </form>
      <p className="mt-4 text-sm text-zinc-400">
        密钥只放服务端环境变量：SUPABASE_SERVICE_ROLE_KEY、各类 API Key 与 OAuth Secret 绝不写入前端代码或提交到仓库，见 .env.example。
      </p>
    </div>
  );
}
