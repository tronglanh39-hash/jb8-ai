// eslint-disable-next-line @typescript-eslint/triple-slash-reference -- sqlite.d.ts 只含 ambient declare module，无导出可 import；须用三斜杠引用让定向 tsc 也能纳入声明
/// <reference path="./sqlite.d.ts" />
/** 内存 D1 替身（node:sqlite），供 tests/admin-api.test.ts 使用。 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { D1Like } from "../lib/d1";

export const db = new DatabaseSync(":memory:");
db.exec(fs.readFileSync(path.join(process.cwd(), "database/d1-schema.sql"), "utf8"));

export const cookieJar = new Map<string, string>();

/** 返回值显式标注 D1Like：假绑定与真实 D1 绑定类型一致，漂移时在定义处报错而非在使用处静默通过。 */
export function makeD1(database: DatabaseSync): D1Like {
  const wrap = (sql: string) => {
    const stmt = database.prepare(sql);
    const bound = (args: unknown[]) => ({
      first: async <T,>(): Promise<T | null> => {
        const row = stmt.get(...(args as never[])) as T | undefined;
        return row ?? null;
      },
      all: async <T,>(): Promise<{ results: T[] }> => ({
        results: stmt.all(...(args as never[])) as T[],
      }),
      run: async () => {
        const r = stmt.run(...(args as never[]));
        return { success: true, meta: { changes: r.changes } };
      },
    });
    return {
      bind: (...args: unknown[]) => bound(args),
      first: <T,>() => bound([]).first<T>(),
      all: <T,>() => bound([]).all<T>(),
      run: () => bound([]).run(),
    };
  };
  return {
    prepare: wrap,
    batch: async (stmts: unknown[]) => {
      const out = [];
      for (const s of stmts as Array<{ run: () => Promise<unknown> }>) out.push(await s.run());
      return out;
    },
  };
}
