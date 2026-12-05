"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, Btn, Err, Field, Ok, useDirtyGuard, useErr, type PageData } from "../client";
import { EmptyState, ErrorState, PageHead, Section, Skeleton, Table } from "../ui";
import { SEARCH_WEIGHT_SETTING_KEYS, DEFAULT_SEARCH_WEIGHTS } from "@/lib/search";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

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
  const t = getAdminDict(resolveAdminLocale()).settings;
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
  // 当前账号角色与 MFA 强制标记（super_admin 必须启用 MFA）。
  const [meRole, setMeRole] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const loadMfa = async () => {
    try {
      setMfaStatus(await api<MfaStatus>("/api/admin/auth/mfa/status"));
    } catch {
      setMfaStatus(null); // 迁移未应用时本区显示提示，不阻塞设置页
    }
    try {
      const me = await api<{ user: { role: string }; mfaSetupRequired?: boolean }>("/api/admin/auth/me");
      setMeRole(me.user.role);
      setMfaRequired(me.mfaSetupRequired === true);
    } catch {
      setMeRole("");
      setMfaRequired(false);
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
      setLoadErr(e instanceof Error ? e.message : t.loadFailed);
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
      setBackupsErr(e instanceof Error ? e.message : t.loadFailed);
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
      setOkMsg(t.okMfaSetupStarted);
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
      setOkMsg(t.okMfaEnabled);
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
      setOkMsg(t.okMfaRegen);
      await loadMfa();
    });
  }

  async function disableMfa(e: React.FormEvent) {
    e.preventDefault();
    if (!window.confirm(t.confirmDisableMfa)) return;
    await run(async () => {
      await api("/api/admin/auth/mfa/disable", { method: "POST", body: JSON.stringify({ code: mfaDisableCode }) });
      setMfaDisableCode("");
      setOkMsg(t.okMfaDisabled);
      await loadMfa();
    });
  }

  async function revokeOwnSessions() {
    if (!window.confirm(t.confirmRevokeSessions)) return;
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
        throw new Error(t.marketErrDefaultLines(d.invalidLines));
      }
      if (e.invalidLines.length > 0) {
        throw new Error(t.marketErrExpandedLines(e.invalidLines));
      }
      if (marketDefault.trim() !== "" && d.coins.length === 0) {
        throw new Error(t.marketErrDefaultEmpty);
      }
      const refresh = Number(marketRefresh);
      if (!Number.isFinite(refresh) || refresh < 10 || refresh > 300) {
        throw new Error(t.marketErrRefresh);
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
      setOkMsg(t.okMarketSaved);
      await load();
    });
  }

  async function saveSearch() {
    await run(async () => {
      const lp = Number(searchLimitP);
      const lc = Number(searchLimitC);
      if (!Number.isInteger(lp) || lp < 1 || lp > 50) {
        throw new Error(t.searchErrLimitPlatforms);
      }
      if (!Number.isInteger(lc) || lc < 1 || lc > 50) {
        throw new Error(t.searchErrLimitCommunity);
      }
      if (!searchPlatforms && !searchCommunity) {
        throw new Error(t.searchErrNoScope);
      }
      // 权重逐项校验（与服务端 validateSearchWeightSetting 同口径）：非法值拒绝保存。
      const weightSettings: Record<string, string> = {};
      for (const k of SEARCH_WEIGHT_SETTING_KEYS) {
        const n = Number((searchWeights[k.field] ?? "").trim());
        if (!Number.isInteger(n) || n < k.min || n > k.max) {
          throw new Error(t.searchErrWeight(t.weightLabels[k.field] ?? k.label, k.min, k.max, DEFAULT_SEARCH_WEIGHTS[k.field]));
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
      setOkMsg(t.okSearchSaved);
      await load();
    });
  }

  /** F1（N15）：保存区块链浏览器分页/扫描配置（服务端再校验 1–50）。 */
  async function saveExplorer() {
    await run(async () => {
      const max = Number(explorerMaxPages);
      const scan = Number(explorerScanPages);
      if (!Number.isInteger(max) || max < 1 || max > 50) {
        throw new Error(t.explorerErrMax);
      }
      if (!Number.isInteger(scan) || scan < 1 || scan > 50) {
        throw new Error(t.explorerErrScan);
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
      setOkMsg(t.okExplorerSaved);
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
        throw new Error(t.uploadErrMax);
      }
      if (!Number.isInteger(hour) || hour < 1 || hour > 1000) {
        throw new Error(t.uploadErrHour);
      }
      if (!Number.isInteger(day) || day < 1 || day > 10000) {
        throw new Error(t.uploadErrDay);
      }
      if (uploadMimes.length === 0) {
        throw new Error(t.uploadErrNoMime);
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
      setOkMsg(t.okUploadSaved);
      await load();
    });
  }

  /** F3（N14）：一键导出全库备份（SQL/JSON 文件下载，仅超级管理员；失败时显示服务端原因）。 */
  async function exportBackup(format: "sql" | "json") {
    await run(async () => {
      const res = await fetch(`/api/admin/backup/export?format=${format}`);
      if (!res.ok) {
        let msg = t.exportFailed(res.status);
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
      setOkMsg(t.okBackupExported(format.toUpperCase()));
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
      setOkMsg(t.okSettingsSaved);
      await load();
    });
  }

  async function addKey(e: React.FormEvent) {
    e.preventDefault();
    await run(async () => {
      await api("/api/admin/settings", { method: "PUT", body: JSON.stringify({ key: newKey.trim(), value: newValue }) });
      setOkMsg(t.okSettingSaved(newKey.trim()));
      setNewKey("");
      setNewValue("");
      await load();
    });
  }

  return (
    <div>
      <PageHead title={t.title} intro={t.intro} />
      <div className="mt-5 grid items-start gap-3 sm:grid-cols-3">
        <Link href="/admin/content" className="rounded-2xl border border-white/10 bg-[#0d1428] px-4 py-3 transition-colors hover:border-[#7C5CFF]/50">
          <span className="block text-sm font-medium text-white">{t.brandCardTitle}</span>
          <span className="block text-xs text-zinc-400">{t.brandCardDesc}</span>
        </Link>
        <Link href="/admin/audit" className="rounded-2xl border border-white/10 bg-[#0d1428] px-4 py-3 transition-colors hover:border-[#7C5CFF]/50">
          <span className="block text-sm font-medium text-white">{t.auditCardTitle}</span>
          <span className="block text-xs text-zinc-400">{t.auditCardDesc}</span>
        </Link>
        <div className="rounded-2xl border border-white/10 bg-[#0d1428] px-4 py-3">
          <span className="block text-sm font-medium text-white">{t.backupTitle}</span>
          <span className="block text-xs leading-relaxed text-zinc-400">{t.backupDesc}</span>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void exportBackup("sql")}
              className="rounded-xl border border-[#7C5CFF]/50 bg-[#7C5CFF]/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-[#7C5CFF]/25"
            >
              {t.exportSql}
            </button>
            <button
              type="button"
              onClick={() => void exportBackup("json")}
              className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
            >
              {t.exportJson}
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
                setOkMsg(t.okSettingsExported((items ?? []).length));
              }}
              className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
            >
              {t.exportSettingsJson}
            </button>
          </div>
          {loading ? (
            <Skeleton className="mt-2 h-10" />
          ) : backupsErr ? (
            <p role="alert" className="mt-2 rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">{t.backupsLoadFailed(backupsErr)}</p>
          ) : backups.length > 0 ? (
            <ul className="mt-2 space-y-1 text-xs text-zinc-400">
              {backups.map((b) => (
                <li key={b.id}>
                  {t.backupRecordLine(b.created_at.slice(0, 19).replace("T", " "), b.format.toUpperCase(), b.table_count, b.row_count, (b.byte_size / 1024).toFixed(1))}
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title={t.noBackupsTitle} desc={t.noBackupsDesc} />
          )}
        </div>
      </div>
      <Err text={err} />
      <Ok text={okMsg} />
      <Section title={t.mfaTitle} desc={meRole === "super_admin" ? t.mfaDescSuperAdmin : t.mfaDescOther}>
        {mfaRequired ? (
          <p role="alert" className="mb-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            {t.mfaRequiredAlert}
          </p>
        ) : null}
        {mfaStatus === null ? (
          <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">{t.mfaUnavailable}</p>
        ) : (
          <>
            <p className="text-sm text-zinc-300">
              {t.mfaStatusPrefix}{mfaStatus.enabled ? t.mfaEnabled(mfaStatus.enabledAt ? mfaStatus.enabledAt.slice(0, 19).replace("T", " ") : null, mfaStatus.recoveryCodesRemaining) : t.mfaDisabled}
            </p>
            {!mfaStatus.enabled && !mfaSetup ? (
              <div className="mt-3">
                <Btn onClick={() => void startMfaSetup()}>{t.mfaStartBtn}</Btn>
                <p className="mt-2 text-xs text-zinc-500">{t.mfaStartHint}</p>
              </div>
            ) : null}
            {mfaSetup ? (
              <div className="mt-4 grid gap-4 rounded-xl border border-zinc-800 bg-[#0d1428] p-4 sm:grid-cols-2">
                <div>
                  <p className="text-sm font-medium text-zinc-200">{t.mfaStep1}</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={mfaSetup.qrDataUrl} alt={t.mfaQrAlt} width={240} height={240} className="mt-2 rounded-lg bg-white p-2" />
                  <p className="mt-2 text-xs break-all text-zinc-500">{t.mfaManualBefore}<code className="text-sky-300">{mfaSetup.secret}</code>{t.mfaManualAfter(mfaSetup.account)}</p>
                </div>
                <form onSubmit={confirmMfaSetup} className="space-y-3">
                  <p className="text-sm font-medium text-zinc-200">{t.mfaStep2}</p>
                  <Field label={t.mfaCodeLabel} value={mfaSetupCode} onChange={setMfaSetupCode} placeholder="123456" required autoComplete="one-time-code" />
                  <div className="flex gap-2">
                    <Btn type="submit">{t.mfaVerifyBtn}</Btn>
                    <Btn kind="ghost" onClick={() => { setMfaSetup(null); setMfaSetupCode(""); }}>{t.cancel}</Btn>
                  </div>
                  <p className="text-xs text-zinc-500">{t.mfaQrExpiry}</p>
                </form>
              </div>
            ) : null}
            {mfaRecoveryCodes ? (
              <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
                <p className="text-sm font-medium text-amber-200">{t.recoveryTitle}</p>
                <ul className="mt-2 grid gap-1 font-mono text-sm text-zinc-100 sm:grid-cols-2">
                  {mfaRecoveryCodes.map((c) => <li key={c}>{c}</li>)}
                </ul>
                <div className="mt-3">
                  <Btn
                    kind="subtle"
                    onClick={() => {
                      void navigator.clipboard?.writeText(mfaRecoveryCodes.join("\n"));
                      setOkMsg(t.okRecoveryCopied);
                    }}
                  >
                    {t.copyRecoveryCodes}
                  </Btn>
                </div>
              </div>
            ) : null}
            {mfaStatus.enabled ? (
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <form onSubmit={regenMfaCodes} className="space-y-3 rounded-xl border border-zinc-800 bg-[#0d1428] p-4">
                  <p className="text-sm font-medium text-zinc-200">{t.regenTitle}</p>
                  <Field label={t.regenCodeLabel} value={mfaRegenCode} onChange={setMfaRegenCode} placeholder="123456" required autoComplete="one-time-code" />
                  <Btn type="submit">{t.regenBtn}</Btn>
                </form>
                {meRole === "super_admin" ? (
                  <div className="space-y-3 rounded-xl border border-zinc-800 bg-[#0d1428] p-4">
                    <p className="text-sm font-medium text-zinc-200">{t.disableTitleSuperAdmin}</p>
                    <p className="text-sm text-zinc-400">{t.disableNoteSuperAdmin}</p>
                  </div>
                ) : (
                  <form onSubmit={disableMfa} className="space-y-3 rounded-xl border border-zinc-800 bg-[#0d1428] p-4">
                    <p className="text-sm font-medium text-zinc-200">{t.disableTitle}</p>
                    <Field label={t.disableCodeLabel} value={mfaDisableCode} onChange={setMfaDisableCode} placeholder={t.disableCodePlaceholder} required autoComplete="one-time-code" />
                    <Btn kind="danger" type="submit">{t.disableBtn}</Btn>
                  </form>
                )}
              </div>
            ) : null}
            <div className="mt-4">
              <Btn kind="subtle" onClick={() => void revokeOwnSessions()}>{t.revokeSessionsBtn}</Btn>
              <p className="mt-2 text-xs text-zinc-500">{t.revokeSessionsNote}</p>
            </div>
          </>
        )}
      </Section>
      <Section title={t.marketTitle}>
        <div className="p-4">
          <p className="text-xs leading-relaxed text-zinc-400">
          {t.marketDesc}
        </p>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-zinc-200">{t.marketDefaultLabel}</label>
            <textarea
              rows={8}
              value={marketDefault}
              onChange={(e) => setMarketDefault(e.target.value)}
              placeholder="bitcoin,BTC,Bitcoin"
              className="w-full rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 font-mono text-sm text-zinc-100 outline-none focus:border-sky-500"
            />
            <p className="mt-1 font-mono text-xs leading-relaxed text-zinc-500">{t.marketExamplePrefix}<br />bitcoin,BTC,Bitcoin<br />ethereum,ETH,Ethereum<br />solana,SOL,Solana<br />{t.marketExampleDefaultSuffix}</p>
          </div>
          <div>
            <label className="mb-1.5 block text-sm font-medium text-zinc-200">{t.marketExpandedLabel}</label>
            <textarea
              rows={8}
              value={marketExpanded}
              onChange={(e) => setMarketExpanded(e.target.value)}
              placeholder="bitcoin,BTC,Bitcoin"
              className="w-full rounded-lg border border-zinc-700 bg-[#0d1428] px-2 py-1.5 font-mono text-sm text-zinc-100 outline-none focus:border-sky-500"
            />
            <p className="mt-1 font-mono text-xs leading-relaxed text-zinc-500">{t.marketExamplePrefix}<br />bitcoin,BTC,Bitcoin<br />…<br />tether,USDT,Tether<br />usd-coin,USDC,USD Coin<br />{t.marketExampleExpandedSuffix}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="w-48">
            <Field label={t.marketRefreshLabel} value={marketRefresh} onChange={setMarketRefresh} type="number" />
          </div>
          <Btn disabled={!marketDirty} onClick={saveMarket}>{t.saveMarketBtn}{marketDirty ? t.dirtySuffix : ""}</Btn>
          {marketDirty ? <span className="text-xs text-amber-300">{t.dirtyNote}</span> : null}
        </div>
        </div>
      </Section>
      <Section title={t.searchTitle}>
        <div className="p-4">
          <p className="text-xs leading-relaxed text-zinc-400">
          {t.searchDesc}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-200">
            <input type="checkbox" checked={searchPlatforms} onChange={(e) => setSearchPlatforms(e.target.checked)} className="h-4 w-4 accent-[#7C5CFF]" />
            {t.searchPlatformsLabel}
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-200">
            <input type="checkbox" checked={searchCommunity} onChange={(e) => setSearchCommunity(e.target.checked)} className="h-4 w-4 accent-[#7C5CFF]" />
            {t.searchCommunityLabel}
          </label>
          <div className="w-40">
            <Field label={t.searchLimitPlatformsLabel} value={searchLimitP} onChange={setSearchLimitP} type="number" />
          </div>
          <div className="w-40">
            <Field label={t.searchLimitCommunityLabel} value={searchLimitC} onChange={setSearchLimitC} type="number" />
          </div>
          <Btn disabled={!searchDirty} onClick={saveSearch}>{t.saveSearchBtn}{searchDirty ? t.dirtySuffix : ""}</Btn>
          {searchDirty ? <span className="text-xs text-amber-300">{t.dirtyNote}</span> : null}
        </div>
        <div className="mt-4 rounded-xl border border-zinc-800 bg-[#0d1428] p-3">
          <p className="text-sm font-medium text-zinc-200">{t.weightsTitle}</p>
          <p className="mt-1 text-xs text-zinc-400">{t.weightsDesc}</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SEARCH_WEIGHT_SETTING_KEYS.map((k) => (
              <Field
                key={k.field}
                label={t.weightField(t.weightLabels[k.field] ?? k.label, k.min, k.max, DEFAULT_SEARCH_WEIGHTS[k.field])}
                value={searchWeights[k.field] ?? String(DEFAULT_SEARCH_WEIGHTS[k.field])}
                onChange={(v) => setSearchWeights((x) => ({ ...x, [k.field]: v }))}
                type="number"
              />
            ))}
          </div>
        </div>
        </div>
      </Section>
      <Section title={t.explorerTitle}>
        <div className="p-4">
          <p className="text-xs leading-relaxed text-zinc-400">
          {t.explorerDesc}
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="w-40">
            <Field label={t.explorerMaxLabel} value={explorerMaxPages} onChange={setExplorerMaxPages} type="number" />
          </div>
          <div className="w-40">
            <Field label={t.explorerScanLabel} value={explorerScanPages} onChange={setExplorerScanPages} type="number" />
          </div>
          <Btn disabled={!explorerDirty} onClick={saveExplorer}>{t.saveExplorerBtn}{explorerDirty ? t.dirtySuffix : ""}</Btn>
          {explorerDirty ? <span className="text-xs text-amber-300">{t.dirtyNote}</span> : null}
        </div>
        </div>
      </Section>
      <Section title={t.uploadTitle}>
        <p className="text-xs text-zinc-400">
          {t.uploadDesc}
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="w-40">
            <Field label={t.uploadMaxLabel} value={uploadMaxMB} onChange={setUploadMaxMB} type="number" />
          </div>
          <div className="w-40">
            <Field label={t.uploadHourLabel} value={uploadHour} onChange={setUploadHour} type="number" />
          </div>
          <div className="w-40">
            <Field label={t.uploadDayLabel} value={uploadDay} onChange={setUploadDay} type="number" />
          </div>
          <Btn disabled={!uploadDirty} onClick={saveUpload}>{t.saveUploadBtn}{uploadDirty ? t.dirtySuffix : ""}</Btn>
          {uploadDirty ? <span className="text-xs text-amber-300">{t.dirtyNote}</span> : null}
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
          {t.storageUsagePrefix}
          {uploadStats
            ? t.storageUsage(uploadStats.totalCount, (uploadStats.totalBytes / 1024).toFixed(1)) +
              (uploadStats.byPurpose.length > 0
                ? t.storageUsagePurposes(uploadStats.byPurpose.map((p) => t.storageUsagePurposeItem(p.purpose, p.count, (p.bytes / 1024).toFixed(1))))
                : "")
            : t.storageUnavailable}
        </p>
      </Section>
      <Section title={t.floatingTitle}>
        <p className="text-xs text-zinc-400">
          {t.floatingDesc}
        </p>
        <p className="mt-2 text-xs text-amber-300/90">
          {t.floatingNote}
        </p>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="w-56">
            <Field label={t.floatingDismissLabel} value={drafts["floating_ad_dismiss_days"] ?? ""} onChange={(v) => setDrafts((x) => ({ ...x, floating_ad_dismiss_days: v }))} type="number" hint={t.floatingDismissHint} />
          </div>
          <div className="w-56">
            <Field label={t.floatingFreqLabel} value={drafts["floating_ad_freq_cap_per_day"] ?? ""} onChange={(v) => setDrafts((x) => ({ ...x, floating_ad_freq_cap_per_day: v }))} type="number" hint={t.floatingFreqHint} />
          </div>
          <Btn disabled={!dirty} onClick={saveAll}>{t.saveAllConfigBtn}{dirty ? t.dirtySuffix : ""}</Btn>
        </div>
      </Section>
      <Section title={t.configTitle}>
        {loadErr ? (
          <ErrorState text={loadErr} onRetry={load} />
        ) : (
          <Table
            loading={loading}
            headers={[t.configHeaderKey, t.configHeaderValue, t.configHeaderUpdated]}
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
        <Btn disabled={!dirty} onClick={saveAll}>{t.saveAllChangesBtn}{dirty ? t.dirtySuffix : ""}</Btn>
        {dirty ? (
          <Btn kind="ghost" onClick={discardAll}>{t.discardChanges}</Btn>
        ) : null}
        {dirty ? <span className="text-xs text-amber-300">{t.dirtyNote}</span> : null}
      </div>
      <form onSubmit={addKey} className="mt-8 grid gap-3 rounded-xl border border-zinc-800 bg-[#111a30] p-4 sm:grid-cols-3">
        <Field label={t.addKeyLabel} value={newKey} onChange={setNewKey} required />
        <Field label={t.addValueLabel} value={newValue} onChange={setNewValue} />
        <div className="flex items-end"><Btn type="submit">{t.addBtn}</Btn></div>
      </form>
      <p className="mt-4 text-sm text-zinc-400">
        {t.secretsNote}
      </p>
    </div>
  );
}
