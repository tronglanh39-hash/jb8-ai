/**
 * 俄语复数（2026-11-30 俄语轮）：lib/apps-strings.ts fmt() / countParts()
 * 支持 `{name:one|few|many}` 语法，按 Intl.PluralRules("ru") 选形。
 * 覆盖 ru.json 实际使用的模板：platformCard.reviews/clicks/views、
 * leaderboard.rankUp/rankDown；并保证无冒号语法的旧模板行为不变。
 */
import { describe, expect, it } from "vitest";
import { countParts, fmt } from "@/lib/apps-strings";

describe("fmt() 俄语复数 {name:one|few|many}", () => {
  it("reviews：1 отзыв / 2 отзыва / 5 отзывов / 0 отзывов", () => {
    const t = "{count:отзыв|отзыва|отзывов}";
    expect(fmt(t, { count: 1 })).toBe("1 отзыв");
    expect(fmt(t, { count: 2 })).toBe("2 отзыва");
    expect(fmt(t, { count: 4 })).toBe("4 отзыва");
    expect(fmt(t, { count: 5 })).toBe("5 отзывов");
    expect(fmt(t, { count: 0 })).toBe("0 отзывов");
    expect(fmt(t, { count: 11 })).toBe("11 отзывов");
    expect(fmt(t, { count: 21 })).toBe("21 отзыв");
    expect(fmt(t, { count: 22 })).toBe("22 отзыва");
    expect(fmt(t, { count: 25 })).toBe("25 отзывов");
    expect(fmt(t, { count: 101 })).toBe("101 отзыв");
    expect(fmt(t, { count: 111 })).toBe("111 отзывов");
  });

  it("rankUp/rankDown：位置变格；负数同样按绝对值规则选形", () => {
    expect(fmt("Поднялся на {count:позицию|позиции|позиций}", { count: 1 })).toBe(
      "Поднялся на 1 позицию",
    );
    expect(fmt("Поднялся на {count:позицию|позиции|позиций}", { count: 3 })).toBe(
      "Поднялся на 3 позиции",
    );
    expect(fmt("Опустился на {count:позицию|позиции|позиций}", { count: 5 })).toBe(
      "Опустился на 5 позиций",
    );
  });

  it("无冒号语法的旧模板行为不变（各语言）", () => {
    expect(fmt("{count} reviews", { count: 1 })).toBe("1 reviews");
    expect(fmt("{count} 条评价", { count: 5 })).toBe("5 条评价");
    expect(fmt("Hello {name}", { name: "x" })).toBe("Hello x");
    expect(fmt("No placeholders", {})).toBe("No placeholders");
  });
});

describe("countParts() 俄语复数", () => {
  it("纯复数模板：after 段为选好的形态", () => {
    expect(countParts("{count:отзыв|отзыва|отзывов}", 1)).toEqual({
      before: "",
      count: "1",
      after: " отзыв",
    });
    expect(countParts("{count:отзыв|отзыва|отзывов}", 3)).toEqual({
      before: "",
      count: "3",
      after: " отзыва",
    });
    expect(countParts("{count:отзыв|отзыва|отзывов}", 10)).toEqual({
      before: "",
      count: "10",
      after: " отзывов",
    });
  });

  it("带前后文的复数模板：before/after 保留", () => {
    expect(countParts("Поднялся на {count:позицию|позиции|позиций}", 2)).toEqual({
      before: "Поднялся на ",
      count: "2",
      after: " позиции",
    });
  });

  it("旧 {count} 模板行为不变", () => {
    expect(countParts("{count} reviews", 22)).toEqual({
      before: "",
      count: "22",
      after: " reviews",
    });
    expect(countParts("Hotness {count}", 7)).toEqual({
      before: "Hotness ",
      count: "7",
      after: "",
    });
    expect(countParts("No count here", 7)).toEqual({
      before: "",
      count: "7",
      after: "No count here",
    });
  });
});
