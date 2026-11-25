/**
 * BSC Adapter — 共用 EVM Adapter。
 * RPC 来源优先级：D1 browser_chains（有绑定时）> 服务端环境变量
 * BSC_RPC_URL > 内置公开默认值（bsc-dataseed.binance.org → bsc.publicnode.com），
 * 每个节点 8 秒超时，失败自动换下一个（见 lib/blockchain/evm.ts 与 config.ts）。
 * BscScan（Etherscan V2，chainid 56）补充仅在服务端 env BSCSCAN_API_KEY
 * 存在时启用，不硬编码 key。
 */
import { createEvmAdapter } from './evm';

export const bscAdapter = createEvmAdapter({
  chain: 'bsc',
  chainIdNumber: 56,
  rpcUrl: process.env.BSC_RPC_URL ?? 'https://bsc-dataseed.binance.org',
  explorerApiKey: process.env.BSCSCAN_API_KEY,
  source: 'BSC public RPC',
  symbol: 'BNB',
});

export const { getAddress, getTx, getToken, getBlock } = bscAdapter;
