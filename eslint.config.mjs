import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // B 轮（2026-11-28）：生成物目录本来就不该进 lint——.open-next 有
    // 2731 个生成文件（48MB），全量 lint 因此 OOM（默认堆 exit 134）
    // 且 4GB 堆也跑 20 分钟以上；与源码无关。
    ".open-next/**",
    ".wrangler/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
