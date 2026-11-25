/**
 * ETH Adapter — 共用 EVM Adapter。
 * RPC 来源优先级：D1 browser_chains（有绑定时）> 服务端环境变量
 * ETH_RPC_URL > 内置公开默认值（ethereum.publicnode.com → rpc.ankr.com/eth），
 * 每个节点 8 秒超时，失败自动换下一个（见 lib/blockchain/evm.ts 与 config.ts）。
 * Etherscan V2 补充仅在服务端 env ETHERSCAN_API_KEY 存在时启用，不硬编码 key。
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
