/** 内存 D1 替身（node:sqlite），供 tests/admin-api.test.ts 使用。 */
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export const db = new DatabaseSync(":memory:");
db.exec(fs.readFileSync(path.join(process.cwd(), "database/d1-schema.sql"), "utf8"));

export const cookieJar = new Map<string, string>();

export function makeD1(database: DatabaseSync) {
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
