/**
 * 六维评测后台管理页（/admin/evaluation，直接 URL 访问；导航入口待 SEO 的
 * lib/admin.ts 排期后补——本页不改 lib/admin.ts 与 AdminShell）。
 * 模块切换（Betting/CEX/DEX）/ 品牌列表（评级与状态过滤）/ 逐家编辑 /
 * 权重管理 / JSON 导入 / 审计日志。所有评分内容均可编辑；综合分与评级
 * 永远由后台按权重重算，永不手填。
 */
"use client";

import { useCallback, useEffect, useState } from "react";
import { api, Btn, Err, Ok, SelectField, useErr } from "../client";
import { Card, PageHead, Section, StatusPill, Table, Tabs } from "../ui";
import { DonutChart, HBarList } from "../charts";
import { GradeBadge } from "./_components/GradeBadge";
import type { BrandDetail, BrandListItem, ModuleDef } from "./_components/types";
import { BrandEditor } from "./_components/BrandEditor";
import { WeightsEditor } from "./_components/WeightsEditor";
import { ImportPanel } from "./_components/ImportPanel";
import { UpdatesPanel } from "./_components/UpdatesPanel";
import { AccountsPanel } from "./_components/AccountsPanel";
import { AuditList } from "./_components/AuditList";

type ModuleId = "betting" | "cex" | "dex";

export default function AdminEvaluationPage() {
  const [modules, setModules] = useState<ModuleDef[]>([]);
  const [module, setModule] = useState<ModuleId>("betting");
  const [brands, setBrands] = useState<BrandListItem[]>([]);
  const [gradeFilter, setGradeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedSlug, setSelectedSlug] = useState("");
  const [detail, setDetail] = useState<BrandDetail | null>(null);
  const [auditRefresh, setAuditRefresh] = useState(0);
  const [okMsg, setOkMsg] = useState("");
  const { err, run } = useErr();

  const loadModules = useCallback(async () => {
    const d = await api<{ items: ModuleDef[] }>("/api/admin/evaluation/modules");
    setModules(d.items);
  }, []);

  const loadBrands = useCallback(async () => {
    const qs = new URLSearchParams({ module });
    if (gradeFilter) qs.set("grade", gradeFilter);
    if (statusFilter) qs.set("status", statusFilter);
    const d = await api<{ items: BrandListItem[] }>(`/api/admin/evaluation/brands?${qs}`);
    setBrands(d.items);
  }, [module, gradeFilter, statusFilter]);

  const loadDetail = useCallback(
    async (slug: string) => {
      const d = await api<BrandDetail>(`/api/admin/evaluation/brands/${slug}?module=${module}`);
      setDetail(d);
    },
    [module],
  );

  useEffect(() => {
    run(loadModules);
  }, [run, loadModules]);

  useEffect(() => {
    run(loadBrands);
  }, [run, loadBrands]);

  // 选中被清空时同步清空详情（渲染期调整，避免 effect 内同步 setState）。
  if (!selectedSlug && detail !== null) {
    setDetail(null);
  }

  useEffect(() => {
    if (!selectedSlug) return;
    run(() => loadDetail(selectedSlug));
  }, [run, loadDetail, selectedSlug]);

  const currentModule = modules.find((m) => m.module === module);
  // 图表分布：与下方品牌列表同筛选口径（评级/状态过滤后），全部来自已加载的 brands。
  const gradeOrder = ["A", "A-", "B+", "B", "C+", "C", "D"];
  const gradeDonut = gradeOrder
    .map((g) => ({ label: `${g} 档`, value: brands.filter((b) => b.grade === g).length }))
    .filter((d) => d.value > 0);
  const compositeBuckets = [
    { label: "90+", value: brands.filter((b) => b.composite !== null && b.composite >= 90).length },
    { label: "80–90", value: brands.filter((b) => b.composite !== null && b.composite >= 80 && b.composite < 90).length },
    { label: "70–80", value: brands.filter((b) => b.composite !== null && b.composite >= 70 && b.composite < 80).length },
    { label: "60–70", value: brands.filter((b) => b.composite !== null && b.composite >= 60 && b.composite < 70).length },
    { label: "<60", value: brands.filter((b) => b.composite !== null && b.composite < 60).length },
    { label: "待评分", value: brands.filter((b) => b.composite === null).length },
  ];
  const statusDonut = [
    { label: "已发布", value: brands.filter((b) => b.status === "published").length },
    { label: "草稿", value: brands.filter((b) => b.status !== "published").length },
  ];
  const refreshAll = () => {
    setAuditRefresh((x) => x + 1);
    run(loadBrands);
    if (selectedSlug) run(() => loadDetail(selectedSlug));
  };

  return (
    <div>
      <PageHead
        title="六维评测"
        intro="Betting / CEX / DEX 三模块品牌评测：六维评分、权重、牌照、资金保障、国家列表、导入与发布管理。综合分与评级由后台自动重算，永不手填；每次写操作都记审计。"
        source="公开数据、第三方评测资料及用户反馈（统一框架，广告合作不影响评分）"
      />
      <Err text={err} />
      <Ok text={okMsg} />
      {modules.length === 0 && !err ? (
        <p className="mt-4 text-sm text-zinc-400">加载中…（若持续为空，可能是迁移 063 未应用到当前库。）</p>
      ) : null}

      <div className="mt-6">
        <Tabs<ModuleId>
          tabs={modules.map((m) => ({
            value: m.module as ModuleId,
            label: m.name,
            count: m.module === module ? brands.length : undefined,
          }))}
          value={module}
          onChange={(v) => {
            setModule(v);
            setSelectedSlug("");
            setDetail(null);
          }}
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <h3 className="font-semibold text-white">评级分布</h3>
          <p className="mt-0.5 text-xs text-zinc-500">来源：本模块品牌列表 · 与下方列表同筛选口径</p>
          <div className="mt-4">
            <DonutChart data={gradeDonut} size={160} thickness={24} centerLabel="品牌" />
          </div>
        </Card>
        <Card className="p-5">
          <h3 className="font-semibold text-white">综合分分布</h3>
          <p className="mt-0.5 text-xs text-zinc-500">来源：本模块品牌列表 · 按综合分段统计</p>
          <div className="mt-4">
            <HBarList rows={compositeBuckets} />
          </div>
        </Card>
        <Card className="p-5">
          <h3 className="font-semibold text-white">发布状态</h3>
          <p className="mt-0.5 text-xs text-zinc-500">来源：本模块品牌列表 · 已发布 / 草稿</p>
          <div className="mt-4">
            <DonutChart data={statusDonut} size={160} thickness={24} centerLabel="品牌" />
          </div>
        </Card>
      </div>

      <Section
        title={`品牌列表（${brands.length}）`}
        desc="仅 A 档 / 仅低风险等前台筛选由排行榜提供；此处按评级与状态过滤。未上架品牌（无品牌页）显示“待上架”，不可发布。"
        actions={
          <span className="flex items-center gap-2">
            <SelectField
              label=""
              value={gradeFilter}
              onChange={setGradeFilter}
              options={[
                { value: "", label: "全部评级" },
                ...["A", "A-", "B+", "B", "C+", "C", "D"].map((g) => ({ value: g, label: `${g} 档` })),
              ]}
            />
            <SelectField
              label=""
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: "", label: "全部状态" },
                { value: "draft", label: "草稿" },
                { value: "published", label: "已发布" },
              ]}
            />
          </span>
        }
      >
        <Table
          headers={["品牌", "综合分", "评级", "资金风险", "状态", "评测日期", "操作"]}
          rows={brands.map((b) => [
            <span key="n">
              {b.name}
              {!b.onSite ? <span className="block text-xs text-amber-300">待上架（草稿）</span> : null}
              <span className="block text-xs text-zinc-500">{b.slug}</span>
            </span>,
            b.composite === null ? "待评分" : b.composite.toFixed(1),
            <GradeBadge key="g" grade={b.grade} composite={b.composite} />,
            b.fundRisk ?? "—",
            <StatusPill key="s" text={b.status === "published" ? "已发布" : "草稿"} />,
            b.reviewDate,
            <Btn key="e" kind={selectedSlug === b.slug ? "primary" : "subtle"} onClick={() => setSelectedSlug(b.slug)}>
              {selectedSlug === b.slug ? "编辑中" : "编辑"}
            </Btn>,
          ])}
        />
      </Section>

      {detail ? (
        <Section title={`编辑品牌：${detail.slug}`} desc="保存后按当前权重重算（草稿）；已发布品牌锁定综合分/评级，须重新发布才生效。">
          <div className="p-4">
            <BrandEditor
              detail={detail}
              onSaved={() => {
                setOkMsg("品牌已保存。");
                refreshAll();
              }}
            />
          </div>
        </Section>
      ) : null}

      {currentModule ? (
        <Section
          title={`${currentModule.name} 权重管理`}
          desc="六维权重合计必须为 100；保存即重算该模块全部草稿品牌综合分与评级，并写审计。"
        >
          <div className="p-4">
            <WeightsEditor moduleDef={currentModule} onSaved={refreshAll} />
          </div>
        </Section>
      ) : null}

      <Section title="导入数据" desc="上传评测 JSON 文档（格式见设计文档 §10）。先校验（dryRun），确认统计无误后再确认导入；导入落库全部为草稿，需逐家审核后发布。">
        <div className="p-4">
          <ImportPanel onImported={refreshAll} />
        </div>
      </Section>

      <Section
        title="最新动态"
        desc="各平台官方动态 + 网络热帖：审核 / 发布 / 下架 / 置顶 / 排序 / 批量导入与官方账号登记。自动发布仅对已登记官方账号 + 已核实 + 自动发布开启的条目生效；热帖与未核实项一律先入草稿。动态只做内容流，不参与、不影响任何评分。"
      >
        <div className="p-4">
          <UpdatesPanel onChanged={() => setAuditRefresh((x) => x + 1)} />
          <div className="mt-8 border-t border-white/10 pt-6">
            <h4 className="text-sm font-semibold text-white">官方账号登记</h4>
            <p className="mt-1 text-xs text-zinc-500">
              43 家品牌的官方账号（渠道、handle、URL、是否官方、自动发布开关）。v1 先导 349 条，赌场 15 家与补充批次随后同样走批量导入。
            </p>
            <div className="mt-4">
              <AccountsPanel onChanged={() => setAuditRefresh((x) => x + 1)} />
            </div>
          </div>
        </div>
      </Section>

      <Section title="审计日志" desc="每次保存、发布、下架、改权重、导入都记一行，最新在前。">
        <div className="p-4">
          <AuditList refreshKey={auditRefresh} />
        </div>
      </Section>
    </div>
  );
}
