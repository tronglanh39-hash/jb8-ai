/**
 * 区块链浏览器搜索框 — 输入清洗与地址格式校验（纯 TypeScript，零依赖）。
 *
 * 浏览器、Node、Workers 三端通用：不用 node:crypto、不用 Buffer（客户端
 * bundle 没有 Buffer 兜底，见 lib/chains/substrate.ts 的教训）。SHA-256 /
 * Keccak-256 / Base58 / Bech32 均为本文件内实现，校验向量见
 * tests/explorer-auto-detect.test.ts。
 *
 * 覆盖的校验（需求点名三类）：
 * - EIP-55：0x40 地址；全小写/全大写视为未校验通过（格式有效），大小写
 *   混合时必须符合 Keccak 校验和，否则判定为疑似输错。
 * - base58check：BTC / LTC / DOGE / TRON / XRP 地址，双 SHA-256 校验和
 *   + 版本字节（BTC 0x00/0x05、LTC 0x30/0x32、DOGE 0x1e、TRON 0x41、
 *   XRP 0x00 但用 Ripple 专用字母表）。
 * - bech32 / bech32m：BTC bc1q（bech32）/ bc1p（bech32m）、LTC ltc1、
 *   Cosmos cosmos1、Cardano addr1/stake1 的校验和与 hrp。
 * 其余链（Solana / TON / Sui / Aptos / NEAR / Polkadot / Stellar）无
 * 上述校验和，只做格式判定，链上存在性由探测接口确认。
 */
import {
  matchChainsForQuery,
  resolveKnownToken,
  type ChainId20,
  type QueryType20,
} from "./types";

/** 去掉输入里全部空白字符（空格、换行、制表符等），地址粘贴常带换行。 */
export function cleanExplorerInput(raw: string): string {
  return raw.replace(/\s+/g, "");
}

/* ------------------------------------------------------------------ */
/* SHA-256（FIPS 180-4，纯 TS）                                        */
/* ------------------------------------------------------------------ */

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function rotr32(x: number, n: number): number {
  return (x >>> n) | (x << (32 - n));
}

/** SHA-256 摘要（32 字节）。 */
export function sha256(data: Uint8Array): Uint8Array {
  const h = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ];
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const msg = new Uint8Array(paddedLen);
  msg.set(data);
  msg[data.length] = 0x80;
  const view = new DataView(msg.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0);
  // 64 位长度的高 32 位：输入远小于 2^32 字节，恒为 0（setUint32 默认大端写
  // 入 paddedLen-8 处为 0，上面只写低 32 位即可）。
  const w = new Uint32Array(64);
  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr32(w[i - 15], 7) ^ rotr32(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr32(w[i - 2], 17) ^ rotr32(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i++) {
      const s1 = rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + s1 + ch + SHA256_K[i] + w[i]) | 0;
      const s0 = rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (s0 + maj) | 0;
      hh = g; g = f; f = e; e = (d + t1) | 0;
      d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
    h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + hh) | 0;
  }
  const out = new Uint8Array(32);
  const oview = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) oview.setUint32(i * 4, h[i] >>> 0);
  return out;
}

/* ------------------------------------------------------------------ */
/* Keccak-256（FIPS 202 前身 Keccak 填充 0x01，EIP-55 用）             */
/* ------------------------------------------------------------------ */

const KECCAK_RC: bigint[] = [
  BigInt("0x0000000000000001"), BigInt("0x0000000000008082"), BigInt("0x800000000000808a"), BigInt("0x8000000080008000"),
  BigInt("0x000000000000808b"), BigInt("0x0000000080000001"), BigInt("0x8000000080008081"), BigInt("0x8000000000008009"),
  BigInt("0x000000000000008a"), BigInt("0x0000000000000088"), BigInt("0x0000000080008009"), BigInt("0x000000008000000a"),
  BigInt("0x000000008000808b"), BigInt("0x800000000000008b"), BigInt("0x8000000000008089"), BigInt("0x8000000000008003"),
  BigInt("0x8000000000008002"), BigInt("0x8000000000000080"), BigInt("0x000000000000800a"), BigInt("0x800000008000000a"),
  BigInt("0x8000000080008081"), BigInt("0x8000000000008080"), BigInt("0x0000000080000001"), BigInt("0x8000000080008008"),
];
const KECCAK_R: number[][] = [
  [0, 36, 3, 41, 18],
  [1, 44, 10, 45, 2],
  [62, 6, 43, 15, 61],
  [28, 55, 25, 21, 56],
  [27, 20, 39, 8, 14],
];
const MASK64 = BigInt("0xffffffffffffffff");

function rotl64(x: bigint, n: number): bigint {
  if (n === 0) return x;
  const b = BigInt(n);
  return ((x << b) | (x >> (BigInt(64) - b))) & MASK64;
}

function keccakF1600(s: bigint[]): void {
  for (let round = 0; round < 24; round++) {
    // Theta
    const c: bigint[] = [];
    for (let x = 0; x < 5; x++) {
      c[x] = s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20];
    }
    for (let x = 0; x < 5; x++) {
      const d = c[(x + 4) % 5] ^ rotl64(c[(x + 1) % 5], 1);
      for (let y = 0; y < 5; y++) s[x + 5 * y] ^= d;
    }
    // Rho + Pi
    const b: bigint[] = new Array<bigint>(25).fill(BigInt(0));
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) {
        b[y + 5 * ((2 * x + 3 * y) % 5)] = rotl64(s[x + 5 * y], KECCAK_R[x][y]);
      }
    }
    // Chi
    for (let x = 0; x < 5; x++) {
      for (let y = 0; y < 5; y++) {
        s[x + 5 * y] = b[x + 5 * y] ^ (~b[(x + 1) % 5 + 5 * y] & b[(x + 2) % 5 + 5 * y]);
      }
    }
    // Iota
    s[0] ^= KECCAK_RC[round];
  }
}

/** Keccak-256 摘要（32 字节 hex 小写）。 */
export function keccak256Hex(data: Uint8Array): string {
  const rate = 136; // 1088 bits
  const state: bigint[] = new Array<bigint>(25).fill(BigInt(0));
  let off = 0;
  while (off + rate <= data.length) {
    for (let i = 0; i < rate / 8; i++) {
      let lane = BigInt(0);
      for (let j = 0; j < 8; j++) lane |= BigInt(data[off + i * 8 + j]) << BigInt(8 * j);
      state[i] ^= lane;
    }
    keccakF1600(state);
    off += rate;
  }
  const block = new Uint8Array(rate);
  block.set(data.subarray(off));
  block[data.length - off] = 0x01;
  block[rate - 1] |= 0x80;
  for (let i = 0; i < rate / 8; i++) {
    let lane = BigInt(0);
    for (let j = 0; j < 8; j++) lane |= BigInt(block[i * 8 + j]) << BigInt(8 * j);
    state[i] ^= lane;
  }
  keccakF1600(state);
  let out = "";
  for (let i = 0; i < 4; i++) {
    let lane = state[i];
    for (let j = 0; j < 8; j++) {
      out += ((lane & BigInt("0xff")).toString(16)).padStart(2, "0");
      lane >>= BigInt(8);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* EIP-55                                                              */
/* ------------------------------------------------------------------ */

export type EvmAddressCheck =
  | { valid: true; checksumVerified: boolean }
  | { valid: false; reason: string };

/**
 * 0x40 地址校验：全小写/全大写视为格式有效但未校验（checksumVerified=false）；
 * 大小写混合时必须符合 EIP-55，否则 valid=false（疑似输错一位）。
 */
export function validateEvmAddress(value: string): EvmAddressCheck {
  if (!/^0x[0-9a-fA-F]{40}$/.test(value)) {
    return { valid: false, reason: "不是 0x 开头的 40 位十六进制地址" };
  }
  const hex = value.slice(2);
  const lower = hex.toLowerCase();
  const upper = hex.toUpperCase();
  if (hex === lower || hex === upper) return { valid: true, checksumVerified: false };
  const hash = keccak256Hex(new TextEncoder().encode(lower));
  for (let i = 0; i < 40; i++) {
    const ch = hex[i];
    if (/[a-fA-F]/.test(ch)) {
      const nibble = parseInt(hash[i], 16);
      const shouldUpper = nibble >= 8;
      if (shouldUpper && ch !== ch.toUpperCase()) {
        return { valid: false, reason: "大小写校验和不符（EIP-55），可能输错了地址" };
      }
      if (!shouldUpper && ch !== ch.toLowerCase()) {
        return { valid: false, reason: "大小写校验和不符（EIP-55），可能输错了地址" };
      }
    }
  }
  return { valid: true, checksumVerified: true };
}

/* ------------------------------------------------------------------ */
/* Base58 / base58check                                                */
/* ------------------------------------------------------------------ */

const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
/** Ripple 专用 Base58 字母表（XRP 地址用它，版本字节仍为 0x00）。 */
const RIPPLE_BASE58_ALPHABET = "rpshnaf39wBUDNEGHJKLM4PQRST7VWXYZ2bcdeCg65jkm8oFqi1tuvAxyz";

export function base58DecodeToBytes(input: string): Uint8Array | null {
  return base58DecodeWithAlphabet(input, BASE58_ALPHABET);
}

function base58DecodeWithAlphabet(input: string, alphabet: string): Uint8Array | null {
  let n = BigInt(0);
  for (const ch of input) {
    const idx = alphabet.indexOf(ch);
    if (idx < 0) return null;
    n = n * BigInt(58) + BigInt(idx);
  }
  let hex = n.toString(16);
  if (hex.length % 2 === 1) hex = `0${hex}`;
  const body = hex === "00" ? new Uint8Array(0) : new Uint8Array(
    (hex.match(/.{2}/g) ?? []).map((b) => parseInt(b, 16)),
  );
  let leadingOnes = 0;
  for (const ch of input) {
    if (ch === alphabet[0]) leadingOnes += 1;
    else break;
  }
  const out = new Uint8Array(leadingOnes + body.length);
  out.set(body, leadingOnes);
  return out;
}

export interface Base58CheckResult {
  valid: boolean;
  /** 版本字节（BTC 0x00/0x05、LTC 0x30/0x32、DOGE 0x1e、TRON 0x41、XRP 0x00）。 */
  version: number | null;
  payload: Uint8Array | null;
}

/** base58check 解码 + 双 SHA-256 校验和验证。alphabet 仅 XRP 用 Ripple 字母表。 */
export function validateBase58Check(
  value: string,
  alphabet: string = BASE58_ALPHABET,
): Base58CheckResult {
  const decoded = base58DecodeWithAlphabet(value, alphabet);
  if (!decoded || decoded.length < 5) return { valid: false, version: null, payload: null };
  const payload = decoded.subarray(0, decoded.length - 4);
  const checksum = decoded.subarray(decoded.length - 4);
  const expect = sha256(sha256(payload)).subarray(0, 4);
  for (let i = 0; i < 4; i++) {
    if (checksum[i] !== expect[i]) return { valid: false, version: null, payload: null };
  }
  return { valid: true, version: payload[0], payload: payload.subarray(1) };
}

/* ------------------------------------------------------------------ */
/* Bech32 / Bech32m（BIP-173 / BIP-350）                               */
/* ------------------------------------------------------------------ */

const BECH32_CHARSET = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";
const BECH32_GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
const BECH32_CONST = 1;
const BECH32M_CONST = 0x2bc830a3;

function bech32Polymod(values: number[]): number {
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) {
      if ((top >> i) & 1) chk ^= BECH32_GEN[i];
    }
  }
  return chk;
}

function bech32HrpExpand(hrp: string): number[] {
  const out: number[] = [];
  for (const c of hrp) out.push(c.charCodeAt(0) >> 5);
  out.push(0);
  for (const c of hrp) out.push(c.charCodeAt(0) & 31);
  return out;
}

export interface Bech32Decoded {
  hrp: string;
  data: number[];
  variant: "bech32" | "bech32m";
}

/**
 * Bech32 / Bech32m 解码并验校验和；大小写混合、分隔符缺失、校验和
 * 不符均返回 null。
 */
export function bech32Decode(value: string): Bech32Decoded | null {
  // BIP-173 规定总长 ≤ 90，但 Cardano 的 bech32 地址可达约 103–108 字符
  //（同一套校验和算法，只是不守 90 上限），故上限放宽到 128。
  if (value.length < 8 || value.length > 128) return null;
  const lower = value.toLowerCase();
  const upper = value.toUpperCase();
  if (value !== lower && value !== upper) return null;
  const s = lower;
  const pos = s.lastIndexOf("1");
  if (pos < 1 || pos + 7 > s.length) return null;
  const hrp = s.slice(0, pos);
  const dataPart = s.slice(pos + 1);
  const data: number[] = [];
  for (const ch of dataPart) {
    const idx = BECH32_CHARSET.indexOf(ch);
    if (idx < 0) return null;
    data.push(idx);
  }
  const polymod = bech32Polymod([...bech32HrpExpand(hrp), ...data]);
  if (polymod === BECH32_CONST) return { hrp, data: data.slice(0, -6), variant: "bech32" };
  if (polymod === BECH32M_CONST) return { hrp, data: data.slice(0, -6), variant: "bech32m" };
  return null;
}

/* ------------------------------------------------------------------ */
/* 按链校验 + 候选链收窄                                                */
/* ------------------------------------------------------------------ */

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]+$/;

/**
 * 某条链的地址格式 + 校验和是否通过（无校验和的链只判格式）。
 * 注意：EVM 的全小写/全大写地址视为通过（未校验大小写）。
 */
export function checksumValidForChain(q: string, chain: ChainId20): boolean {
  switch (chain) {
    case "eth":
    case "bsc":
    case "arbitrum":
    case "optimism":
    case "polygon":
    case "base":
    case "avalanche":
      return validateEvmAddress(q).valid;
    case "btc": {
      if (/^bc1[qp][0-9a-z]{38,58}$/i.test(q)) {
        const d = bech32Decode(q);
        return d !== null && d.hrp === "bc" && (d.variant === "bech32" || d.variant === "bech32m");
      }
      const r = validateBase58Check(q);
      return r.valid && (r.version === 0x00 || r.version === 0x05);
    }
    case "litecoin": {
      if (/^ltc1[0-9a-z]{38,58}$/i.test(q)) {
        const d = bech32Decode(q);
        return d !== null && d.hrp === "ltc";
      }
      const r = validateBase58Check(q);
      return r.valid && (r.version === 0x30 || r.version === 0x32);
    }
    case "dogecoin": {
      const r = validateBase58Check(q);
      return r.valid && r.version === 0x1e;
    }
    case "tron": {
      const r = validateBase58Check(q);
      return r.valid && r.version === 0x41;
    }
    case "xrp": {
      // XRP 用 Ripple 字母表（r 开头），版本字节 0x00。
      const r = validateBase58Check(q, RIPPLE_BASE58_ALPHABET);
      return r.valid && r.version === 0x00;
    }
    case "cosmos": {
      const d = bech32Decode(q);
      return d !== null && d.hrp === "cosmos";
    }
    case "cardano": {
      const d = bech32Decode(q);
      return d !== null && (d.hrp === "addr" || d.hrp === "stake");
    }
    case "solana":
      return q.length >= 32 && q.length <= 44 && BASE58_RE.test(q);
    case "ton":
      return /^[EU]Q[A-Za-z0-9_-]{46}$/.test(q) || /^0:[0-9a-fA-F]{64}$/.test(q);
    case "sui":
      return /^0x[0-9a-fA-F]{64}$/.test(q);
    case "aptos":
      return /^0x[0-9a-fA-F]{1,63}$/.test(q);
    case "near":
      return q === "near" || /^[a-z0-9._-]+\.near$/.test(q);
    case "polkadot": {
      // SS58 格式判定（不验 Blake2b 校验和，存在性由探测确认）：47–48 位
      // Base58、1 开头、解码后 35 字节且前缀为 0（Polkadot）。
      if (!/^1[1-9A-HJ-NP-Za-km-z]{46,47}$/.test(q)) return false;
      const decoded = base58DecodeToBytes(q);
      return decoded !== null && decoded.length === 35 && decoded[0] === 0;
    }
    case "stellar":
      // Strkey 格式判定（不验 CRC16，存在性由探测确认）：G 开头、56 位 Base32。
      return /^G[A-Z2-7]{55}$/.test(q);
    default:
      return false;
  }
}

/**
 * 候选链收窄：先按 matchChainsForQuery 取格式兼容链，再按各链校验和
 * 过滤（地址 / 代币合约类型）。代币名（USDT 等）不做地址校验，直接
 * 返回格式兼容链；区块高度与交易哈希无地址校验和，原样返回。
 */
export function validCandidateChains(
  q: string,
  type: QueryType20,
  enabled: ChainId20[],
): ChainId20[] {
  const all = matchChainsForQuery(q, type).filter((c) => enabled.includes(c));
  if (type === "block" || type === "tx") return all;
  if (type === "token" && resolveKnownToken(q)) return all;
  return all.filter((c) => checksumValidForChain(q, c));
}
