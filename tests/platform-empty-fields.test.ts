/**
 * 删除“暂未提供”类空字段（2026-12-01）：
 * isEmptyDisplayValue 判定 + 三个 builder 的可见行过滤 + 详情三区可见性。
 * 只测 lib/detail-sections.ts 的纯函数，不碰 D1、不碰页面渲染。
 * 注意：builder 本身不改（缺失仍返回 null，W-C 测试不断言渲染）；
 * 本文件测的是渲染层过滤（visible*）的输入输出。
 */
import { describe, expect, it } from "vitest";

const {
  buildAboutQa,
  buildBonusFacts,
  buildPlatformFacts,
  isEmptyDisplayValue,
  isVisibleDetailSection,
  visibleAboutQa,
  visibleBonusFacts,
  visibleFaqs,
  visiblePlatformFacts,
} = await import("@/lib/detail-sections");

describe("isEmptyDisplayValue", () => {
  it("空值：null / undefined / 空白 / 空数组", () => {
    expect(isEmptyDisplayValue(null)).toBe(true);
    expect(isEmptyDisplayValue(undefined)).toBe(true);
    expect(isEmptyDisplayValue("")).toBe(true);
    expect(isEmptyDisplayValue("   ")).toBe(true);
    expect(isEmptyDisplayValue([])).toBe(true);
    expect(isEmptyDisplayValue(["", "  "])).toBe(true);
  });

  it("十语言 factMissing 占位文案", () => {
    for (const s of [
      "暂未提供",
      "暫未提供",
      "Not provided yet",
      "未提供",
      "아직 제공되지 않음",
      "Aún no disponible",
      "Non communiqué pour le moment",
      "Пока не указано",
      "ยังไม่มีข้อมูล",
      "غير متوفر بعد",
    ]) {
      expect(isEmptyDisplayValue(s), s).toBe(true);
    }
  });

  it("十语言 aboutNotAvailable 占位文案（含尾标点与整句）", () => {
    for (const s of [
      "暂无资料，请以官方网站为准。",
      "暫無資料，請以官方網站為準。",
      "Not available yet. Please check the official website.",
      "未提供です。公式サイトをご確認ください。",
      "아직 제공되지 않았습니다. 공식 웹사이트를 확인해 주세요。",
      "Aún no disponible. Consulta el sitio web oficial.",
      "Non disponible pour le moment. Consultez le site officiel.",
      "Пока нет данных. Проверьте официальный сайт.",
      "ยังไม่มีข้อมูล โปรดตรวจสอบเว็บไซต์ทางการ",
      "غير متوفر بعد. يُرجى مراجعة الموقع الرسمي。",
    ]) {
      expect(isEmptyDisplayValue(s), s).toBe(true);
    }
  });

  it("用户点名的四种写法及含短语的整句", () => {
    for (const s of [
      "暂未提供",
      "Not provided yet",
      "Not available yet",
      "请查看官网",
      "该功能暂未提供，请查看官网",
      "Not provided yet — check the official website",
    ]) {
      expect(isEmptyDisplayValue(s), s).toBe(true);
    }
  });

  it("真实内容不受影响", () => {
    for (const s of [
      "18+",
      "Binance",
      "2026/12/31",
      "Welcome bonus 100%",
      "Visit the official website for details.",
      "0",
      "No",
    ]) {
      expect(isEmptyDisplayValue(s), s).toBe(false);
    }
    expect(isEmptyDisplayValue(["Ethereum", "Solana"])).toBe(false);
    expect(isEmptyDisplayValue(["", "English"])).toBe(false);
  });
});

describe("visiblePlatformFacts", () => {
  const base = {
    categoryName: "CEX",
    tags: ["Spot"],
    hasEligibilitySection: true,
    updatedLabel: "2026/11/27",
    rating: null as number | null,
  };

  it("全空时只剩分类行：支持链 / 语言 / 评分 / 更新时间缺失行隐藏，地区行保留锚点", () => {
    const rows = visiblePlatformFacts(
      buildPlatformFacts({ ...base, tags: [], updatedLabel: null }),
    );
    expect(rows.map((r) => r.key)).toEqual(["category", "regions"]);
    expect(rows.find((r) => r.key === "regions")?.pointsToEligibility).toBe(true);
  });

  it("有值时保留：标签 / 评分 / 更新时间行出现，支持链 / 语言仍隐藏", () => {
    const rows = visiblePlatformFacts(
      buildPlatformFacts({ ...base, rating: 4.5 }),
    );
    expect(rows.map((r) => r.key)).toEqual([
      "category",
      "regions",
      "features",
      "rating",
      "updated",
    ]);
    expect(rows.find((r) => r.key === "rating")?.value).toBe("4.5 / 5");
  });

  it("无参与条件区时地区行也隐藏", () => {
    const rows = visiblePlatformFacts(
      buildPlatformFacts({ ...base, tags: [], updatedLabel: null, hasEligibilitySection: false }),
    );
    expect(rows.map((r) => r.key)).toEqual(["category"]);
  });
});

describe("visibleBonusFacts", () => {
  it("六行全空 → 空数组，整块隐藏", () => {
    const rows = visibleBonusFacts(
      buildBonusFacts({ isAdult: false, reward: { expires_at: null, status: "published" }, expiresLabel: null }),
    );
    expect(rows).toEqual([]);
  });

  it("成人 + 有到期日 → 只留适用人群与有效期", () => {
    const rows = visibleBonusFacts(
      buildBonusFacts({ isAdult: true, reward: { expires_at: "2026-12-31", status: "published" }, expiresLabel: "2026/12/31" }),
    );
    expect(rows.map((r) => r.key)).toEqual(["audience", "validUntil"]);
    expect(rows.find((r) => r.key === "audience")?.value).toBe("18+");
  });

  it("奖励已结束 → validUntil 行保留（显示“已结束”）", () => {
    const rows = visibleBonusFacts(
      buildBonusFacts({ isAdult: false, reward: { expires_at: "2026-11-01", status: "ended" }, expiresLabel: "2026/11/1" }),
    );
    expect(rows.map((r) => r.key)).toEqual(["validUntil"]);
    expect(rows[0].ended).toBe(true);
  });
});

describe("visibleAboutQa", () => {
  const base = {
    name: "Example",
    description: "",
    categoryName: "CEX",
    officialUrl: "",
    officialHost: "",
    rewardTitle: null,
    rewardStatus: null,
    hasEligibilitySection: false,
    verifiedLabel: null,
  };

  it("全空时只剩分类问：创始人 / 上线时间 / 费率等暂无资料问隐藏", () => {
    const items = visibleAboutQa(buildAboutQa(base));
    expect(items.map((i) => i.id)).toEqual(["category"]);
  });

  it("有参与条件区时地区问保留（锚点）；有官网时官网问保留（链接）", () => {
    const items = visibleAboutQa(
      buildAboutQa({
        ...base,
        officialUrl: "https://example.com",
        officialHost: "example.com",
        hasEligibilitySection: true,
      }),
    );
    expect(items.map((i) => i.id)).toEqual(["category", "official-website", "regions"]);
    expect(items.find((i) => i.id === "official-website")?.kind).toBe("link");
    expect(items.find((i) => i.id === "regions")?.pointsToEligibility).toBe(true);
  });

  it("奖励已结束 / 无公开活动时奖励问保留（显示状态）；有简介时简介问保留", () => {
    const ended = visibleAboutQa(
      buildAboutQa({ ...base, rewardStatus: "ended" }),
    );
    expect(ended.map((i) => i.id)).toContain("rewards");
    expect(ended.find((i) => i.id === "rewards")?.rewardState).toBe("ended");
    const withDesc = visibleAboutQa(
      buildAboutQa({ ...base, description: "An example exchange." }),
    );
    expect(withDesc.find((i) => i.id === "what-is")?.answer).toBe("An example exchange.");
  });
});

describe("visibleFaqs", () => {
  it("答案为空或占位文案的整条隐藏，真实答案保留", () => {
    const faqs = [
      { id: "1", question: "Q1", answer: "Real answer." },
      { id: "2", question: "Q2", answer: "暂未提供" },
      { id: "3", question: "Q3", answer: "" },
      { id: "4", question: "Q4", answer: "Not available yet. Please check the official website." },
      { id: "5", question: "Q5", answer: null },
      { id: "6", question: "Q6", answer: "  " },
    ];
    expect(visibleFaqs(faqs).map((f) => f.id)).toEqual(["1"]);
  });

  it("全部为空 → 空数组，整区隐藏", () => {
    expect(visibleFaqs([{ id: "1", question: "Q", answer: "暂未提供" }])).toEqual([]);
    expect(visibleFaqs([])).toEqual([]);
  });
});

describe("isVisibleDetailSection", () => {
  it("操作指引与风险披露不渲染，参与条件保留", () => {
    expect(isVisibleDetailSection("eligibility")).toBe(true);
    expect(isVisibleDetailSection("guide")).toBe(false);
    expect(isVisibleDetailSection("risk")).toBe(false);
  });
});
