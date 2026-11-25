/**
 * BSC Adapter — 共用 EVM Adapter。
 * RPC 默认 https://bsc-dataseed.binance.org（公开节点），可由服务端环境变量
 * BSC_RPC_URL 覆盖；BscScan（Etherscan V2，chainid 56）补充仅在服务端
 * env BSCSCAN_API_KEY 存在时启用（见 lib/blockchain/evm.ts 的降级逻辑），
 * 不硬编码 key。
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
