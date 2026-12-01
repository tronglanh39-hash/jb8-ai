/**
 * 纯 TypeScript Blake2b 实现（可变摘要长度）。
 *
 * 为什么不用 node:crypto：Substrate 的 blake2_128 是“摘要长度 16 字节的
 * Blake2b”，不是 64 字节摘要的前 16 字节——Blake2b 的输出依赖参数块里的
 * 摘要长度，二者结果不同。Node 的 createHash('blake2b512') 不支持
 * outputLength 参数，故用纯 TS 实现（无依赖，Workers 与 Node 通用）。
 *
 * 校验向量（python hashlib）：
 * - blake2b(b'', digest_size=64) 前 32 hex = 786a02f742015903c6c6fd852552d272
 * - blake2b(b'', digest_size=16) = cae66941d9efbd404e4d88758ea67670
 */
const B = (v: string | number): bigint => BigInt(v);

const MASK64 = B("0xffffffffffffffff");

const IV: bigint[] = [
  B("0x6a09e667f3bcc908"),
  B("0xbb67ae8584caa73b"),
  B("0x3c6ef372fe94f82b"),
  B("0xa54ff53a5f1d36f1"),
  B("0x510e527fade682d1"),
  B("0x9b05688c2b3e6c1f"),
  B("0x1f83d9abfb41bd6b"),
  B("0x5be0cd19137e2179"),
];

const SIGMA: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3],
  [11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4],
  [7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8],
  [9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13],
  [2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9],
  [12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11],
  [13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10],
  [6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5],
  [10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0],
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
  [14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3],
];

function rotr64(x: bigint, n: bigint): bigint {
  return ((x >> n) | (x << (B(64) - n))) & MASK64;
}

function load64LE(buf: Buffer, off: number): bigint {
  return buf.readBigUInt64LE(off);
}

function compress(h: bigint[], block: Buffer, tLow: bigint, tHigh: bigint, last: boolean): bigint[] {
  const m: bigint[] = [];
  for (let i = 0; i < 16; i++) m.push(load64LE(block, i * 8));
  const v: bigint[] = [...h, ...IV];
  v[12] ^= tLow;
  v[13] ^= tHigh;
  if (last) v[14] = ~v[14] & MASK64;
  const G = (a: number, b: number, c: number, d: number, x: bigint, y: bigint): void => {
    v[a] = (v[a] + v[b] + x) & MASK64;
    v[d] = rotr64(v[d] ^ v[a], B(32));
    v[c] = (v[c] + v[d]) & MASK64;
    v[b] = rotr64(v[b] ^ v[c], B(24));
    v[a] = (v[a] + v[b] + y) & MASK64;
    v[d] = rotr64(v[d] ^ v[a], B(16));
    v[c] = (v[c] + v[d]) & MASK64;
    v[b] = rotr64(v[b] ^ v[c], B(63));
  };
  for (let r = 0; r < 12; r++) {
    const s = SIGMA[r];
    G(0, 4, 8, 12, m[s[0]], m[s[1]]);
    G(1, 5, 9, 13, m[s[2]], m[s[3]]);
    G(2, 6, 10, 14, m[s[4]], m[s[5]]);
    G(3, 7, 11, 15, m[s[6]], m[s[7]]);
    G(0, 5, 10, 15, m[s[8]], m[s[9]]);
    G(1, 6, 11, 12, m[s[10]], m[s[11]]);
    G(2, 7, 8, 13, m[s[12]], m[s[13]]);
    G(3, 4, 9, 14, m[s[14]], m[s[15]]);
  }
  const out: bigint[] = [];
  for (let i = 0; i < 8; i++) out.push((h[i] ^ v[i] ^ v[i + 8]) & MASK64);
  return out;
}

/** Blake2b，digestLength 为 1–64。 */
export function blake2b(data: Buffer, digestLength = 64): Buffer {
  if (digestLength < 1 || digestLength > 64) throw new Error("Blake2b 摘要长度须为 1–64");
  // 参数块：digest_length | key_length(0) | fanout(1) | depth(1) | leaf_length(0) |
  // node_offset(0) | node_depth(0) | inner_length(0) | salt(16×0) | personal(16×0)
  const param = Buffer.alloc(64);
  param[0] = digestLength;
  param[2] = 1;
  param[3] = 1;
  let h: bigint[] = [];
  for (let i = 0; i < 8; i++) h.push((IV[i] ^ load64LE(param, i * 8)) & MASK64);
  const blockLen = 128;
  let offset = 0;
  let total = 0;
  while (data.length - offset > blockLen) {
    total += blockLen;
    h = compress(h, data.subarray(offset, offset + blockLen), BigInt(total), B(0), false);
    offset += blockLen;
  }
  const last = Buffer.alloc(blockLen);
  const remaining = data.length - offset;
  data.copy(last, 0, offset, offset + remaining);
  total += remaining;
  h = compress(h, last, BigInt(total), B(0), true);
  const out = Buffer.alloc(64);
  for (let i = 0; i < 8; i++) out.writeBigUInt64LE(h[i], i * 8);
  return out.subarray(0, digestLength);
}

/** Substrate blake2_128：摘要长度 16 字节的 Blake2b。 */
export function blake2_128(data: Buffer): Buffer {
  return blake2b(data, 16);
}
