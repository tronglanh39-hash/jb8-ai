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
import { TranslationsPanel } from "./_components/TranslationsPanel";
import { AuditList } from "./_components/AuditList";
import { getAdminDict, resolveAdminLocale } from "@/lib/admin-i18n";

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
  const t = getAdminDict(resolveAdminLocale()).evaluation;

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
    .map((g) => ({ label: t.page.gradeTier(g), value: brands.filter((b) => b.grade === g).length }))
    .filter((d) => d.value > 0);
  const compositeBuckets = [
    { label: "90+", value: brands.filter((b) => b.composite !== null && b.composite >= 90).length },
    { label: "80–90", value: brands.filter((b) => b.composite !== null && b.composite >= 80 && b.composite < 90).length },
    { label: "70–80", value: brands.filter((b) => b.composite !== null && b.composite >= 70 && b.composite < 80).length },
    { label: "60–70", value: brands.filter((b) => b.composite !== null && b.composite >= 60 && b.composite < 70).length },
    { label: "<60", value: brands.filter((b) => b.composite !== null && b.composite < 60).length },
    { label: t.unscored, value: brands.filter((b) => b.composite === null).length },
  ];
  const statusDonut = [
    { label: t.published, value: brands.filter((b) => b.status === "published").length },
    { label: t.draft, value: brands.filter((b) => b.status !== "published").length },
  ];
  const refreshAll = () => {
    setAuditRefresh((x) => x + 1);
    run(loadBrands);
    if (selectedSlug) run(() => loadDetail(selectedSlug));
  };

  return (
    <div>
      <PageHead
        title={t.page.title}
        intro={t.page.intro}
        source={t.page.source}
      />
      <Err text={err} />
      <Ok text={okMsg} />
      {modules.length === 0 && !err ? (
        <p className="mt-4 text-sm text-zinc-400">{t.page.loading}</p>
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
          <h3 className="font-semibold text-white">{t.page.gradeDist}</h3>
          <p className="mt-0.5 text-xs text-zinc-500">{t.page.gradeDistSrc}</p>
          <div className="mt-4">
            <DonutChart data={gradeDonut} size={160} thickness={24} centerLabel={t.page.brandsCenter} />
          </div>
        </Card>
        <Card className="p-5">
          <h3 className="font-semibold text-white">{t.page.compositeDist}</h3>
          <p className="mt-0.5 text-xs text-zinc-500">{t.page.compositeDistSrc}</p>
          <div className="mt-4">
            <HBarList rows={compositeBuckets} />
          </div>
        </Card>
        <Card className="p-5">
          <h3 className="font-semibold text-white">{t.page.publishStatus}</h3>
          <p className="mt-0.5 text-xs text-zinc-500">{t.page.publishStatusSrc}</p>
          <div className="mt-4">
            <DonutChart data={statusDonut} size={160} thickness={24} centerLabel={t.page.brandsCenter} />
          </div>
        </Card>
      </div>

      <Section
        title={t.page.brandList(brands.length)}
        desc={t.page.brandListDesc}
        actions={
          <span className="flex items-center gap-2">
            <SelectField
              label=""
              value={gradeFilter}
              onChange={setGradeFilter}
              options={[
                { value: "", label: t.page.allGrades },
                ...["A", "A-", "B+", "B", "C+", "C", "D"].map((g) => ({ value: g, label: t.page.gradeTier(g) })),
              ]}
            />
            <SelectField
              label=""
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: "", label: t.allStatuses },
                { value: "draft", label: t.draft },
                { value: "published", label: t.published },
              ]}
            />
          </span>
        }
      >
        <Table
          headers={t.page.tableHeaders}
          rows={brands.map((b) => [
            <span key="n">
              {b.name}
              {!b.onSite ? <span className="block text-xs text-amber-300">{t.page.notListed}</span> : null}
              <span className="block text-xs text-zinc-500">{b.slug}</span>
            </span>,
            b.composite === null ? t.unscored : b.composite.toFixed(1),
            <GradeBadge key="g" grade={b.grade} composite={b.composite} />,
            b.fundRisk ?? "—",
            <StatusPill key="s" text={b.status === "published" ? t.published : t.draft} />,
            b.reviewDate,
            // 再点一次收起编辑表单：selectedSlug 清空后详情区同步收起，按钮回到“编辑”。
            <Btn key="e" kind={selectedSlug === b.slug ? "primary" : "subtle"} onClick={() => setSelectedSlug(selectedSlug === b.slug ? "" : b.slug)}>
              {selectedSlug === b.slug ? t.editing : t.edit}
            </Btn>,
          ])}
        />
      </Section>

      {detail ? (
        <Section title={t.page.editBrand(detail.slug)} desc={t.page.editBrandDesc}>
          <div className="p-4">
            <BrandEditor
              detail={detail}
              onSaved={() => {
                setOkMsg(t.page.brandSaved);
                refreshAll();
              }}
            />
          </div>
        </Section>
      ) : null}

      {currentModule ? (
        <Section
          title={t.page.weightsTitle(currentModule.name)}
          desc={t.page.weightsDesc}
        >
          <div className="p-4">
            <WeightsEditor moduleDef={currentModule} onSaved={refreshAll} />
          </div>
        </Section>
      ) : null}

      <Section title={t.page.importTitle} desc={t.page.importDesc}>
        <div className="p-4">
          <ImportPanel onImported={refreshAll} />
        </div>
      </Section>

      <Section title={t.page.updatesTitle} desc={t.page.updatesDesc}>
        <div className="p-4">
          <UpdatesPanel onChanged={() => setAuditRefresh((x) => x + 1)} />
          <div className="mt-8 border-t border-white/10 pt-6">
            <h4 className="text-sm font-semibold text-white">{t.page.accountsTitle}</h4>
            <p className="mt-1 text-xs text-zinc-500">
              {t.page.accountsDesc}
            </p>
            <div className="mt-4">
              <AccountsPanel onChanged={() => setAuditRefresh((x) => x + 1)} />
            </div>
          </div>
        </div>
      </Section>

      <Section title={t.page.translationsTitle} desc={t.page.translationsDesc}>
        <div className="p-4">
          <TranslationsPanel onChanged={() => setAuditRefresh((x) => x + 1)} />
        </div>
      </Section>

      <Section title={t.page.auditTitle} desc={t.page.auditDesc}>
        <div className="p-4">
          <AuditList refreshKey={auditRefresh} />
        </div>
      </Section>
    </div>
  );
}
