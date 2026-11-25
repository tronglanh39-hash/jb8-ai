import { PageHead, Section, StatusPill, Table } from "../ui";

/**
 * 区块链 API（需求书第 7、12 节）：五链数据源、密钥配置、额度、状态、错误日志。
 * 五条公链使用独立 API Adapter；只做用户主动查询，明确取消钱包地址监控、
 * 余额变化提醒、交易监听、Webhook 和监控后台。
 */
const CHAINS = [
  { chain: "BTC", adapter: "lib/blockchain/btc", source: "待配置（区块链负责人）", status: "待接入", quota: "—", errors: "—" },
  { chain: "ETH", adapter: "lib/blockchain/eth", source: "Etherscan API（需 ETHERSCAN_API_KEY）", status: "待接入", quota: "—", errors: "—" },
  { chain: "TRON", adapter: "lib/blockchain/tron", source: "TronGrid API（需 TRONGRID_API_KEY）", status: "待接入", quota: "—", errors: "—" },
  { chain: "BSC", adapter: "lib/blockchain/bsc", source: "BscScan API（需 BSCSCAN_API_KEY）", status: "待接入", quota: "—", errors: "—" },
  { chain: "Solana", adapter: "lib/blockchain/solana", source: "Solana RPC（SOLANA_RPC_URL）", status: "待接入", quota: "—", errors: "—" },
];

export default function AdminChainsPage() {
  return (
    <div>
      <PageHead
        title="区块链 API"
        intro="管理 BTC、ETH、TRON、BSC、Solana 五链数据源、密钥配置、调用额度、状态与错误日志。API Key 只放服务端环境变量，不得暴露。"
      />
      <Section title="五链数据源 / 状态 / 额度（占位）">
        <Table
          headers={["链", "Adapter", "数据源", "状态", "调用额度", "错误日志"]}
          rows={CHAINS.map((c) => [
            c.chain,
            <code key="ad" className="text-xs text-sky-300">{c.adapter}</code>,
            c.source,
            <StatusPill key="st" text={c.status} />,
            c.quota,
            c.errors,
          ])}
        />
      </Section>
      <p className="mt-4 text-sm text-zinc-400">
        真实链上数据必须标注数据来源 / 更新时间，不可用模拟数据冒充真实结果。
        额度与错误日志由区块链负责人接入真实 Adapter 后提供；密钥见 .env.example，
        由用户提供真实 Key 后填入服务端环境变量。
      </p>
    </div>
  );
}
