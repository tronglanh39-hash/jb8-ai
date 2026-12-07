/**
 * Substrate（Polkadot）工具：xxHash64 / Twox128 / Blake2-128 / SS58 编解码 /
 * System Account SCALE 解码。
 *
 * 背景：Polkadot 公开 RPC 没有“查余额”的便捷方法，余额存在 System Account
 * 存储项里，存储键 = Twox128("System") ++ Twox128("Account") ++
 * Blake2_128Concat(pubkey)。Blake2-128 用纯 TS 实现（见 lib/chains/blake2b.ts，
 * 摘要长度 16 字节的 Blake2b，不同于 64 字节摘要截断）。
 *
 * 实测验证（2026-11-25，rpc.polkadot.io）：
 * - Twox128("System") = 26aa394eea5630e07c48ae0c9558cef7
 * - state_getKeysPaged 取首个账户键并解码：free = 25602365886 planck（2.56 DOT）
 * - 示例地址 16P6nQ6oigiaVm3GwvSLsNgDhmVpy23YRU5TiRPeQGShjRsi 对应此账户
 */
import { blake2b, blake2_128 } from "./blake2b";

const B = (v: string | number): bigint => BigInt(v);

export { blake2_128 };

const MASK = B("0xffffffffffffffff");
const P1 = B("0x9e3779b185ebca87");
const P2 = B("0xc2b2ae3d27d4eb4f");
const P3 = B("0x165667b19e3779f9");
const P4 = B("0x85ebca77c2b2ae63");
const P5 = B("0x27d4eb2f165667c5");

const rotl = (x: bigint, r: bigint): bigint => ((x << r) | (x >> (B(64) - r))) & MASK;

function readU64LE(buf: Buffer, off: number): bigint {
  return buf.readBigUInt64LE(off);
}

/** xxHash64（seed 可指定）。 */
export function xxhash64(data: Buffer, seed = B(0)): bigint {
  const len = data.length;
  let p = 0;
  let h: bigint;
  if (len >= 32) {
    let v1 = (seed + P1 + P2) & MASK;
    let v2 = (seed + P2) & MASK;
    let v3 = seed & MASK;
    let v4 = (seed - P1) & MASK;
    while (p + 32 <= len) {
      v1 = (rotl((v1 + readU64LE(data, p) * P2) & MASK, B(31)) * P1) & MASK;
      v2 = (rotl((v2 + readU64LE(data, p + 8) * P2) & MASK, B(31)) * P1) & MASK;
      v3 = (rotl((v3 + readU64LE(data, p + 16) * P2) & MASK, B(31)) * P1) & MASK;
      v4 = (rotl((v4 + readU64LE(data, p + 24) * P2) & MASK, B(31)) * P1) & MASK;
      p += 32;
    }
    h = (rotl(v1, B(1)) + rotl(v2, B(7)) + rotl(v3, B(12)) + rotl(v4, B(18))) & MASK;
    const merge = (v: bigint): void => {
      const r = (rotl((v * P2) & MASK, B(31)) * P1) & MASK;
      h ^= r;
      h = (h * P1 + P4) & MASK;
    };
    merge(v1);
    merge(v2);
    merge(v3);
    merge(v4);
  } else {
    h = (seed + P5) & MASK;
  }
  h = (h + BigInt(len)) & MASK;
  while (p + 8 <= len) {
    const k = (rotl((readU64LE(data, p) * P2) & MASK, B(31)) * P1) & MASK;
    h ^= k;
    h = (rotl(h, B(27)) * P1 + P4) & MASK;
    p += 8;
  }
  if (p + 4 <= len) {
    h ^= (BigInt(data.readUInt32LE(p)) * P1) & MASK;
    h = (rotl(h, B(23)) * P2 + P3) & MASK;
    p += 4;
  }
  while (p < len) {
    h ^= (BigInt(data[p]) * P5) & MASK;
    h = (rotl(h, B(11)) * P1) & MASK;
    p += 1;
  }
  h ^= h >> B(33);
  h = (h * P2) & MASK;
  h ^= h >> B(29);
  h = (h * P3) & MASK;
  h ^= h >> B(32);
  return h;
}

/** Twox128 = xxh64(seed 0) ++ xxh64(seed 1)，各 8 字节小端。 */
export function twox128(input: string): Buffer {
  const buf = Buffer.from(input, "utf8");
  const out = Buffer.alloc(16);
  out.writeBigUInt64LE(xxhash64(buf, B(0)), 0);
  out.writeBigUInt64LE(xxhash64(buf, B(1)), 8);
  return out;
}

const BASE58_ALPHABET =
  "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export function base58Encode(buf: Buffer): string {
  let n = BigInt(`0x${buf.toString("hex") || "0"}`);
  let out = "";
  while (n > B(0)) {
    out = BASE58_ALPHABET[Number(n % B(58))] + out;
    n /= B(58);
  }
  for (const b of buf) {
    if (b === 0) out = `1${out}`;
    else break;
  }
  return out || "1";
}

export function base58Decode(input: string): Buffer {
  let n = B(0);
  for (const ch of input) {
    const idx = BASE58_ALPHABET.indexOf(ch);
    if (idx < 0) throw new Error(`Base58 解码失败：非法字符 ${ch}`);
    n = n * B(58) + BigInt(idx);
  }
  let hex = n.toString(16);
  if (hex.length % 2 === 1) hex = `0${hex}`;
  const body = hex === "00" ? Buffer.alloc(0) : Buffer.from(hex, "hex");
  let leadingOnes = 0;
  for (const ch of input) {
    if (ch === "1") leadingOnes += 1;
    else break;
  }
  return Buffer.concat([Buffer.alloc(leadingOnes), body]);
}

/**
 * SS58 解码（Polkadot 前缀 0，32 字节公钥）：校验 Blake2b("SS58PRE" ++ payload)
 * 前 2 字节校验和。返回公钥；格式错误抛错。
 */
export function ss58DecodeToPubkey(address: string): Buffer {
  const decoded = base58Decode(address.trim());
  // 35 字节：1 字节前缀 + 32 字节公钥 + 2 字节校验和
  if (decoded.length !== 35) {
    throw new Error(`SS58 地址长度无效：${address}（期望 35 字节，实际 ${decoded.length}）`);
  }
  const prefix = decoded[0];
  if (prefix !== 0) {
    throw new Error(`SS58 地址前缀无效：${prefix}（仅支持 Polkadot 前缀 0）`);
  }
  const payload = decoded.subarray(0, 33);
  const checksum = decoded.subarray(33, 35);
  const expected = blake2b(Buffer.concat([Buffer.from("SS58PRE"), payload]), 64).subarray(0, 2);
  if (!checksum.equals(expected)) {
    throw new Error(`SS58 地址校验和无效：${address}`);
  }
  return decoded.subarray(1, 33);
}

/** SS58 编码（Polkadot 前缀 0），用于测试与示例地址生成。 */
export function ss58EncodeFromPubkey(pubkey: Buffer): string {
  if (pubkey.length !== 32) throw new Error("公钥须为 32 字节");
  const payload = Buffer.concat([Buffer.from([0]), pubkey]);
  const checksum = blake2b(Buffer.concat([Buffer.from("SS58PRE"), payload]), 64).subarray(0, 2);
  return base58Encode(Buffer.concat([payload, checksum]));
}

/** System Account 存储键：Twox128("System") ++ Twox128("Account") ++ Blake2_128(pubkey) ++ pubkey。 */
export function systemAccountStorageKey(pubkey: Buffer): string {
  const key = Buffer.concat([
    twox128("System"),
    twox128("Account"),
    blake2_128(pubkey),
    pubkey,
  ]);
  return `0x${key.toString("hex")}`;
}

/** System Account SCALE 解码：nonce u32 + consumers u32 + providers u32 + sufficients u32 + data{free/reserved/frozen/flags 各 u128}。 */
export function decodeSystemAccount(hex: string): { nonce: number; free: bigint; reserved: bigint; frozen: bigint } {
  const buf = Buffer.from(hex.startsWith("0x") ? hex.slice(2) : hex, "hex");
  if (buf.length < 80) {
    throw new Error(`System Account 数据长度无效：${buf.length} 字节（期望 >= 80）`);
  }
  return {
    nonce: buf.readUInt32LE(0),
    free: buf.readBigUInt64LE(16) + (buf.readBigUInt64LE(24) << B(64)),
    reserved: buf.readBigUInt64LE(32) + (buf.readBigUInt64LE(40) << B(64)),
    frozen: buf.readBigUInt64LE(48) + (buf.readBigUInt64LE(56) << B(64)),
  };
}
