import { AD_SLOTS, SAMPLE_ADS, SAMPLE_ADVERTISERS, SAMPLE_CAMPAIGNS, listAdStats } from "@/lib/ads";
import { PageHead, Section, StatusPill, Table } from "../ui";

/**
 * 广告系统（需求书第 8、12 节）：广告位、广告主、广告活动、素材、
 * 排期、轮播、地区 / 语言 / 设备定向、优先级、审核、统计、账单记录。
 * 统计只展示内存中的真实记录（当前为空即为 0 / —），不伪造 CTR 与收入。
 */
export default function AdminAdsPage() {
  const stats = listAdStats();
  return (
    <div>
      <PageHead
        title="广告系统"
        intro="独立一级菜单：广告管理、广告位管理、广告主、广告活动、素材、排期、轮播、定向、优先级、审核、统计、账单记录。广告必须标记 Sponsored / 广告；无广告时隐藏容器，不留空白。"
      />

      <Section title="广告位（A–E）">
        <Table
          headers={["广告位", "名称", "页面位置", "尺寸", "状态"]}
          rows={AD_SLOTS.map((s) => [
            s.id,
            s.name,
            s.placement,
            s.sizes.join("、"),
            <StatusPill key="st" text="可配置" />,
          ])}
        />
      </Section>

      <Section title="广告主">
        <Table
          headers={["广告主", "联系邮箱", "状态"]}
          rows={SAMPLE_ADVERTISERS.map((a) => [
            a.name,
            a.contactEmail ?? "—",
            <StatusPill key="st" text={a.status === "active" ? "启用" : a.status} />,
          ])}
        />
      </Section>

      <Section title="广告活动">
        <Table
          headers={["活动", "广告主", "收费方式", "开始", "结束", "状态"]}
          rows={SAMPLE_CAMPAIGNS.map((c) => [
            c.name,
            c.advertiserId,
            c.pricing === "fixed" ? "固定（按天 / 周 / 月）" : c.pricing === "cpm" ? "CPM（按有效曝光）" : "CPC（按有效点击）",
            c.startAt.slice(0, 10),
            c.endAt.slice(0, 10),
            <StatusPill key="st" text={c.status} />,
          ])}
        />
      </Section>

      <Section title="素材与排期">
        <Table
          headers={["广告", "广告位", "形式", "开始", "结束", "优先级", "审核状态"]}
          rows={SAMPLE_ADS.map((ad) => [
            `${ad.title}${ad.demo ? "（演示）" : ""}`,
            ad.slotIds.join("、"),
            ad.format,
            ad.startAt.slice(0, 10),
            ad.endAt.slice(0, 10),
            String(ad.priority),
            <StatusPill key="st" text={ad.status} />,
          ])}
        />
      </Section>
      <p className="mt-4 text-sm text-zinc-400">
        HTML 广告必须经过安全审核并隔离运行；图片 / 文字 / Banner /
        原生广告按形式分别审核。排期支持开始 / 结束时间、暂停、到期自动下线。
      </p>

      <Section title="统计（仅真实记录）">
        {stats.length === 0 ? (
          <p className="bg-[#111a30] px-4 py-4 text-sm text-zinc-400">
            暂无真实曝光 / 点击记录。CTR = 有效点击 / 有效曝光，仅由 ad_impressions /
            ad_clicks 的真实记录算出；无记录时不展示 CTR，不伪造收入。
          </p>
        ) : (
          <Table
            headers={["广告位", "广告", "曝光", "点击", "CTR"]}
            rows={stats.map((s) => [
              s.slot,
              s.adId,
              String(s.impressions),
              String(s.clicks),
              s.ctr === null ? "—" : `${(s.ctr * 100).toFixed(2)}%`,
            ])}
          />
        )}
      </Section>
      <p className="mt-4 text-sm text-zinc-400">
        统计字段：曝光、有效点击、CTR、地区、设备、语言、广告位、广告主、活动、收入；
        支持 CSV 导出（本页数据接 Supabase 后提供导出）与无效点击识别，详见 docs/ADS.md。
      </p>

      <Section title="账单记录（演示）">
        <Table
          headers={["账单", "广告主", "收费方式", "金额", "状态"]}
          rows={[
            ["演示账单（占位）", "演示广告主 A", "固定", "—（演示数据，不代表真实收入）", <StatusPill key="st" text="待接真实账单" />],
          ]}
        />
      </Section>
      <p className="mt-4 text-sm text-zinc-400">
        广告收入与 Affiliate 佣金分别统计；博彩类广告须遵守目标地区法律、年龄要求和广告平台政策。
      </p>
    </div>
  );
}
