/**
 * ETH Adapter — 共用 EVM Adapter。
 * RPC 默认 https://ethereum.publicnode.com（公开节点），可由服务端环境变量
 * ETH_RPC_URL 覆盖；Etherscan V2 补充仅在服务端 env ETHERSCAN_API_KEY
 * 存在时启用（见 lib/blockchain/evm.ts 的降级逻辑），不硬编码 key。
 */
import { createEvmAdapter } from './evm';

export const ethAdapter = createEvmAdapter({
  chain: 'eth',
  chainIdNumber: 1,
  rpcUrl: process.env.ETH_RPC_URL ?? 'https://ethereum.publicnode.com',
  explorerApiKey: process.env.ETHERSCAN_API_KEY,
  source: 'Ethereum public RPC',
  symbol: 'ETH',
});

export const { getAddress, getTx, getToken, getBlock } = ethAdapter;
