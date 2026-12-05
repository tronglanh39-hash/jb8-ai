"use client";

/**
 * 六维雷达图（自定义 SVG，不引新依赖）。
 * 六顶点按维度顺序；顶点可点（onVertexClick）；highlightKey 高亮对应顶点；
 * compare 为另一品牌的维度分时以虚线 overlay 呈现。
 * 颜色只用站点原紫色 token（--jb8-primary / lilac / ice / panel / mist / faint），
 * 不写死色值、不引用已废弃的评级变量（换色 revert 已去掉它）。
 * 加载动画用组件内 <style> 的 keyframes（无 JS 状态，避免 setState-in-effect）。
 *
 * 2026-12-03 雷达恢复：去掉 12-03 雷达更新的全部“科技风”效果（绽放动画、
 * 光波、顶点按序点亮、呼吸、扫描光束、激光、渐变数据面），恢复 HEAD 简洁
 * 形态——雷达直接终态渲染。保留标签防裁切修复（viewBox 加宽、移动端短
 * 标签、桌面端标签换行），那是真 bug 修复，不是风格。
 */

export interface RadarPoint {
  key: string;
  name: string;
  score: number;
}

const CX = 200;
const CY = 200;
const R = 132;

/**
 * 手机端短标签（< sm 断点显示）：长维度名缩短，避免 390px 窄屏下左右标签
 * 被 viewBox 边缘裁切。桌面端仍显示全名。
 * viewBox 已加宽为 -56 0 512 400（2026-12-02 二次加宽：真实渲染复核发现
 * 高亮粗体标签仍差 0.3px 边距，见 radarTextWidth 注释）；桌面端全标签
 * 单行放不下时按词换行（wrapRadarLabel：换行后 12px/高亮 13px，行数在
 * 高亮切换时不变），六标签在 13/14px 下左右各留 ≥5px 边距
 * （见 tests/radar-labels.test.ts；另有真实渲染复核见本 lane 报告）。
 */
const SHORT_LABELS: Record<string, string> = {
  depth: "交易深度",
  audit: "合约安全",
  coverage: "资产覆盖",
  kyc: "KYC风控",
};

export function shortRadarLabel(d: RadarPoint, shortNames?: Record<string, string>): string {
  if (shortNames && shortNames[d.key]) return shortNames[d.key];
  const mapped = SHORT_LABELS[d.key];
  if (mapped) return mapped;
  return d.name.length > 5 ? d.name.slice(0, 4) : d.name;
}

/**
 * 从本地化维度名派生移动端短标签（调用方用；不加新词典 key）。
 * 手调中文短名是名字子串时沿用（zh-CN 四键与既有 390px 行为一致）；
 * 其余：CJK 去空格/与后 ≤5 字直接用、>5 字取前 4 字，拉丁/阿拉伯等取首词。
 */
export function deriveShortNames(dimNames: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, name] of Object.entries(dimNames)) {
    out[key] = deriveShortName(key, name);
  }
  return out;
}

function deriveShortName(key: string, name: string): string {
  const tuned = SHORT_LABELS[key];
  if (tuned && name.includes(tuned)) return tuned;
  const compact = name.replace(/[\s与與]/g, "");
  if (/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7a3]/.test(compact)) {
    return compact.length > 5 ? compact.slice(0, 4) : compact;
  }
  // 拉丁/阿拉伯等：取首词；首词过长（>9 字，雷达标签放不下）时改用名内
  // 最短的实词（≥4 字，如 Compliance & Licensing 取 Licensing），再无则截 9 字。
  const words = name.split(" ").filter((w) => w !== "&" && w.length > 0);
  const first = words[0] ?? "";
  if (first.length === 0) return compact.length > 12 ? compact.slice(0, 8) : compact;
  if (first.length <= 9) return first;
  const shorter = words
    .filter((w) => w.length >= 4 && w.length < first.length)
    .sort((a, b) => a.length - b.length)[0];
  if (shorter) return shorter;
  return first.slice(0, 9);
}

/** viewBox 几何（与下方 svg 的 viewBox 属性一致；测试用同一组数）。 */
export const RADAR_VB = { x0: -56, y0: 0, w: 512, h: 400 };
const VB_X1 = RADAR_VB.x0 + RADAR_VB.w;
const LABEL_MARGIN = 5;
const LABEL_LINE_H = 15;

/**
 * 标签文本宽度估算（与 tests/radar-labels.test.ts 同一模型）：
 * 中文 1em，数字 0.55em，空格 0.3em，大写拉丁 0.65em，小写拉丁 0.55em，
 * m/w/M/W 宽体 0.9em（窄体 i/l/t 仍按 0.55em 计，偏保守）。
 * bold=true（高亮态 fontWeight 700）时拉丁字母 ×1.12：真实渲染复核
 * （2026-12-02，Geist 字体 headless Chromium 实测）显示粗体拉丁字母
 * 比常规宽约 6–11%，旧模型不分粗细会低估——"Fund Safety 82" 高亮态
 * 实测 103.0px、模型旧值 96.2px，致右边距只剩 4.7px（差 0.3px）。
 * 数字/空格/&/CJK 不加粗体系数（进位宽基本不受粗体影响）。
 */
const BOLD_LETTER = 1.12;
export function radarTextWidth(s: string, fontSize: number, bold = false): number {
  let w = 0;
  for (const ch of s) {
    if (ch === " ") w += 0.3 * fontSize;
    else if (ch >= "0" && ch <= "9") w += 0.55 * fontSize;
    else if (ch === "m" || ch === "w" || ch === "M" || ch === "W")
      w += 0.9 * fontSize * (bold ? BOLD_LETTER : 1);
    else if (ch >= "A" && ch <= "Z") w += 0.65 * fontSize * (bold ? BOLD_LETTER : 1);
    else if (ch >= "a" && ch <= "z") w += 0.55 * fontSize * (bold ? BOLD_LETTER : 1);
    else w += 1 * fontSize;
  }
  return w;
}

/**
 * 桌面端全标签换行：单行放得下就一行；放不下按词贪心换行（分数挂在
 * 最后一个词上，不单独成行）；无空格（中文）时对半切，分数挂后半。
 * fontSize 为打包字号（调用方传 13 = 换行后高亮字号；单行是否换行由
 * 调用方另按 14px 判定，见下方标签渲染）。
 * 打包一律按粗体（bold=true）宽度算：高亮态是粗体、最宽，行数在高亮
 * 切换时不变，布局不跳动；按常规宽度打包会在高亮时超宽（见上）。
 *
 * 2026-12-04 换行断裂修复：含分数的末 token（"最后词 分数"）是原子，
 * 绝不中切；拉丁词也绝不从中断开——单个 token 单独仍超宽时整行放下，
 * 由 packFullLabel 降字号重试（此前 greedyPack → splitByWidth 按字切分，
 * 把 "Withdrawals 82" 切成 "Withdrawals 8" / "2"，生产复现）。
 * 只有纯 CJK 才按字切分（汉字字间断行正常）。
 */
export function wrapRadarLabel(
  name: string,
  score: number,
  maxWidthPx: number,
  fontSize: number,
): string[] {
  const full = `${name} ${score}`;
  if (radarTextWidth(full, fontSize, true) <= maxWidthPx) return [full];
  const scoreStr = String(score);
  if (name.includes(" ")) {
    const words = name.split(" ");
    const tokens = [...words.slice(0, -1), `${words[words.length - 1]} ${scoreStr}`];
    return greedyPack(tokens, " ", maxWidthPx, fontSize, true);
  }
  const chars = [...name];
  const half = Math.ceil(chars.length / 2);
  const first = chars.slice(0, half).join("");
  const second = `${chars.slice(half).join("")} ${scoreStr}`;
  if (
    radarTextWidth(first, fontSize, true) <= maxWidthPx &&
    radarTextWidth(second, fontSize, true) <= maxWidthPx
  ) {
    return [first, second];
  }
  const tokens = [...chars.slice(0, -1), `${chars[chars.length - 1]} ${scoreStr}`];
  return greedyPack(tokens, "", maxWidthPx, fontSize, true);
}

function greedyPack(
  tokens: string[],
  joiner: string,
  maxWidthPx: number,
  fontSize: number,
  bold: boolean,
): string[] {
  const lines: string[] = [];
  let cur = "";
  const flush = () => {
    if (cur) {
      lines.push(cur);
      cur = "";
    }
  };
  for (const t of tokens) {
    const cand = cur ? `${cur}${joiner}${t}` : t;
    if (radarTextWidth(cand, fontSize, bold) <= maxWidthPx) {
      cur = cand;
      continue;
    }
    flush();
    if (radarTextWidth(t, fontSize, bold) <= maxWidthPx) {
      cur = t;
      continue;
    }
    // 单个 token 仍超宽：只有纯 CJK 才按字切分；含拉丁字母/数字的 token
    // （含分数的末 token 如 "Withdrawals 82"）绝不中切，整行放下——
    // 行宽超限由 packFullLabel 降字号重试，分数不得拆行、词不得中断。
    if (/^[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7a3]+$/.test(t)) {
      lines.push(...splitByWidth(t, maxWidthPx, fontSize, bold));
    } else {
      lines.push(t);
    }
  }
  flush();
  return lines.length > 0 ? lines : [tokens.join(joiner)];
}

/**
 * 桌面端全标签打包（含字号阶梯）：单行在 14px 粗体（高亮最宽态）下放得下
 * 即单行（packSize 13，渲染 13/14，与现行一致）；否则按词换行，字号阶梯
 * 13→12→11→10 重试，取首个全部行宽 ≤ 可用宽的字号。10px 下最长原子 token
 * （"Withdrawals 82" 89.6px）仍小于最窄侧边可用宽 110.7px，阶梯必收敛。
 * wrapped 表示是否走了换行分支（即使换行后只有一行，渲染字号仍按换行态
 * packSize/(packSize-1)，与 12-02 定下的约定一致，高亮切换行数不变）。
 */
export function packFullLabel(
  name: string,
  score: number,
  maxWidthPx: number,
): { lines: string[]; packSize: number; wrapped: boolean } {
  const full = `${name} ${score}`;
  if (radarTextWidth(full, 14, true) <= maxWidthPx) {
    return { lines: [full], packSize: 13, wrapped: false };
  }
  for (const size of [13, 12, 11, 10]) {
    const lines = wrapRadarLabel(name, score, maxWidthPx, size);
    if (lines.every((l) => radarTextWidth(l, size, true) <= maxWidthPx)) {
      return { lines, packSize: size, wrapped: true };
    }
  }
  // 兜底：10px 仍有行超宽时返回未切分的结果（分数不断行、词不断裂优先于贴边）。
  return { lines: wrapRadarLabel(name, score, maxWidthPx, 10), packSize: 10, wrapped: true };
}

function splitByWidth(s: string, maxWidthPx: number, fontSize: number, bold: boolean): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const ch of [...s]) {
    const cand = cur + ch;
    if (radarTextWidth(cand, fontSize, bold) <= maxWidthPx) cur = cand;
    else {
      if (cur) lines.push(cur);
      cur = ch;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function vertex(i: number, n: number, score: number): [number, number] {
  const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
  const r = (R * Math.max(0, Math.min(100, score))) / 100;
  return [CX + r * Math.cos(angle), CY + r * Math.sin(angle)];
}

function pointsString(dims: RadarPoint[]): string {
  return dims.map((d, i) => vertex(i, dims.length, d.score).join(",")).join(" ");
}

export default function RadarChart({
  dimensions,
  highlightKey = null,
  onVertexClick,
  compare = null,
  shortNames,
  ariaLabel,
}: {
  dimensions: RadarPoint[];
  highlightKey?: string | null;
  onVertexClick?: (key: string) => void;
  compare?: RadarPoint[] | null;
  /** 移动端短标签（调用方从 dimNames 派生；不传则回退手调中文短名 + slice）。 */
  shortNames?: Record<string, string>;
  /** svg 无障碍标签（调用方传本地化 radarTitle；不传回退中文）。 */
  ariaLabel?: string;
}) {
  const n = dimensions.length;
  if (n === 0) return null;
  const rings = [0.25, 0.5, 0.75, 1];
  return (
    <div className="w-full">
      <style>{`@keyframes eval-radar-in { from { opacity: 0; transform: scale(0.96); } to { opacity: 1; transform: scale(1); } } .eval-radar-in { animation: eval-radar-in 600ms ease both; transform-origin: center; }`}</style>
      <svg
        viewBox="-56 0 512 400"
        role="img"
        aria-label={ariaLabel ?? "六维雷达图"}
        className="eval-radar-in mx-auto w-full max-w-[420px] sm:max-w-[520px]"
      >
        {/* 网格环 + 轴线 */}
        {rings.map((f) => (
          <polygon
            key={f}
            points={dimensions.map((_, i) => vertex(i, n, 100 * f).join(",")).join(" ")}
            fill="none"
            stroke="var(--color-faint)"
            strokeOpacity={0.3}
            strokeWidth={f === 1 ? 1.5 : 1}
          />
        ))}
        {dimensions.map((_, i) => {
          const [x, y] = vertex(i, n, 100);
          return (
            <line
              key={`axis-${i}`}
              x1={CX}
              y1={CY}
              x2={x}
              y2={y}
              stroke="var(--color-faint)"
              strokeOpacity={0.3}
              strokeWidth={1}
            />
          );
        })}
        {/* 对比 overlay（虚线，冰蓝） */}
        {compare && compare.length === n ? (
          <polygon
            points={pointsString(compare)}
            fill="none"
            stroke="var(--color-ice)"
            strokeWidth={1.5}
            strokeDasharray="5 4"
          />
        ) : null}
        {/* 本品牌数据面（主紫） */}
        <polygon
          points={pointsString(dimensions)}
          fill="var(--jb8-primary, var(--color-lilac))"
          fillOpacity={0.22}
          stroke="var(--jb8-primary, var(--color-lilac))"
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {/* 顶点 */}
        {dimensions.map((d, i) => {
          const [x, y] = vertex(i, n, d.score);
          const active = highlightKey === d.key;
          return (
            <g key={d.key}>
              <circle
                cx={x}
                cy={y}
                r={active ? 8 : 5.5}
                fill="var(--jb8-primary, var(--color-lilac))"
                stroke="var(--color-panel)"
                strokeWidth={2}
                style={{ cursor: onVertexClick ? "pointer" : "default" }}
                onClick={onVertexClick ? () => onVertexClick(d.key) : undefined}
              >
                <title>{`${d.name} ${d.score}`}</title>
              </circle>
              {active ? (
                <circle
                  cx={x}
                  cy={y}
                  r={13}
                  fill="none"
                  stroke="var(--jb8-primary, var(--color-lilac))"
                  strokeWidth={1.5}
                />
              ) : null}
            </g>
          );
        })}
        {/* 顶点标签（维度名 + 分数）：同一位置渲染两份，CSS 断点切换——
            手机端短标签（sm:hidden），桌面端全标签（hidden sm:inline）。
            Tailwind display 工具类对 SVG text 有效，同一宽度下只显示一份。 */}
        {dimensions.map((d, i) => {
          const angle = (Math.PI * 2 * i) / n - Math.PI / 2;
          const lx = CX + (R + 30) * Math.cos(angle);
          const ly = CY + (R + 30) * Math.sin(angle);
          const anchor: "start" | "end" | "middle" =
            Math.cos(angle) > 0.35 ? "start" : Math.cos(angle) < -0.35 ? "end" : "middle";
          const active = highlightKey === d.key;
          // 桌面端全标签可用横宽：左右顶点到 viewBox 边缘留 5px；上下顶点居中，整宽可用。
          const fullMaxW =
            anchor === "start"
              ? VB_X1 - LABEL_MARGIN - lx
              : anchor === "end"
                ? lx - (RADAR_VB.x0 + LABEL_MARGIN)
                : RADAR_VB.w - 2 * LABEL_MARGIN;
          // 桌面端全标签打包（packFullLabel）：单行在 14px 粗体（高亮最大字号、
          // 最宽态）下放得下即单行；否则按词换行 + 字号阶梯 13→10 重试——分数
          // token 原子、拉丁词不中切（2026-12-04 修复："Withdrawals 82" 曾被
          // 切成 "Withdrawals 8" / "2"）。行数在高亮切换时不变，布局不跳动。
          // 渲染字号：换行态 packSize/(packSize-1)、单行态 14/13，与 12-02 约定一致。
          const {
            lines: fullLines,
            packSize,
            wrapped: fullWrapped,
          } = packFullLabel(d.name, d.score, fullMaxW);
          const fullFontSize = fullWrapped
            ? active
              ? packSize
              : packSize - 1
            : active
              ? 14
              : 13;
          const common = {
            x: lx,
            y: ly,
            textAnchor: anchor,
            dominantBaseline: "middle" as const,
            fill: active ? "var(--color-mist)" : "var(--color-faint)",
            fontSize: active ? 14 : 13,
            fontWeight: active ? 700 : 500,
            style: { cursor: onVertexClick ? "pointer" : "default" },
            onClick: onVertexClick ? () => onVertexClick(d.key) : undefined,
          };
          return (
            <g key={`label-${d.key}`}>
              <text
                data-testid={`radar-label-full-${d.key}`}
                className="hidden sm:inline"
                {...common}
                fontSize={fullFontSize}
              >
                {fullLines.map((line, li) => (
                  <tspan
                    key={li}
                    x={lx}
                    dy={li === 0 ? -((fullLines.length - 1) / 2) * LABEL_LINE_H : LABEL_LINE_H}
                  >
                    {line}
                  </tspan>
                ))}
              </text>
              <text
                data-testid={`radar-label-short-${d.key}`}
                className="sm:hidden"
                {...common}
              >
                {`${shortRadarLabel(d, shortNames)} ${d.score}`}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
