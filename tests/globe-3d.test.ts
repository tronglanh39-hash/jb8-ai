/**
 * 地球仪核心 3D lane 定向测试：纯函数（黄金角排布、国家查找、太阳直射点、码表）。
 * 不依赖 WebGL / DOM；GlobeStage 组件本身由 cf:preview 实拍验证。
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  borderLinePositions,
  findCountry,
  topojsonToCountries,
  type CountryFeature,
} from "@/lib/globe/countries";
import { goldenAnglePosition, latLonToVec3, vec3ToLatLon } from "@/lib/globe/geometry";
import { iso2ForTopoId } from "@/lib/globe/iso-codes";
import { subsolarPoint, sunDirection } from "@/lib/globe/sun";

describe("黄金角排布", () => {
  it("angle_i = i × 137.508° + layer.phase", () => {
    expect(goldenAnglePosition(0, 0)).toBeCloseTo(0, 9);
    expect(goldenAnglePosition(1, 0)).toBeCloseTo(137.50776405003785, 9);
    expect(goldenAnglePosition(2, 30)).toBeCloseTo((2 * 137.50776405003785 + 30) % 360, 9);
  });

  it("33 个成员角度互不相同（无重叠）", () => {
    const angles = Array.from({ length: 33 }, (_, i) => goldenAnglePosition(i, 0));
    const rounded = new Set(angles.map((a) => a.toFixed(6)));
    expect(rounded.size).toBe(33);
  });

  it("相位整体平移排布", () => {
    const base = goldenAnglePosition(5, 0);
    expect(goldenAnglePosition(5, 17)).toBeCloseTo((base + 17) % 360, 9);
  });
});

describe("球面坐标换算", () => {
  it("经纬度与向量往返一致", () => {
    for (const [lat, lon] of [
      [0, 0],
      [39.8, -98.5],
      [-33.9, 151.2],
      [78, 15],
      [-23.5, -46.6],
      [51.5, -0.12],
    ] as Array<[number, number]>) {
      const v = latLonToVec3(lat, lon, 5);
      expect(Math.hypot(v.x, v.y, v.z)).toBeCloseTo(5, 9);
      const back = vec3ToLatLon(v.x, v.y, v.z);
      expect(back.lat).toBeCloseTo(lat, 9);
      expect(back.lon).toBeCloseTo(lon, 9);
    }
  });

  it("格林尼治经度 0 朝 +X，经度 -90 朝 +Z", () => {
    const g = latLonToVec3(0, 0, 1);
    expect(g.x).toBeCloseTo(1, 9);
    expect(g.z).toBeCloseTo(0, 9);
    const w = latLonToVec3(0, -90, 1);
    expect(w.z).toBeCloseTo(1, 9);
    expect(w.x).toBeCloseTo(0, 9);
  });
});

describe("太阳直射点", () => {
  it("夏至直射点纬度约 +23.44°，冬至约 -23.44°", () => {
    expect(subsolarPoint(new Date("2026-06-21T12:00:00Z")).lat).toBeCloseTo(23.43, 0);
    expect(subsolarPoint(new Date("2026-12-21T12:00:00Z")).lat).toBeCloseTo(-23.43, 0);
  });

  it("春分直射点纬度约 0°（简化公式精度约 ±1°）", () => {
    const { lat } = subsolarPoint(new Date("2026-03-20T12:00:00Z"));
    expect(Math.abs(lat)).toBeLessThan(1.5);
  });

  it("UTC 正午直射经度在格林尼治附近", () => {
    const { lon } = subsolarPoint(new Date("2026-03-20T12:00:00Z"));
    expect(Math.abs(lon)).toBeLessThan(5);
  });

  it("太阳方向为单位向量", () => {
    const d = sunDirection(new Date("2026-12-04T05:00:00Z"));
    expect(Math.hypot(d.x, d.y, d.z)).toBeCloseTo(1, 9);
  });
});

describe("数字国别码到 ISO alpha-2", () => {
  it("已知码映射", () => {
    expect(iso2ForTopoId(840)).toBe("US");
    expect(iso2ForTopoId(156)).toBe("CN");
    expect(iso2ForTopoId(392)).toBe("JP");
    expect(iso2ForTopoId("076")).toBe("BR");
    expect(iso2ForTopoId(250)).toBe("FR");
  });

  it("未知 / 空码返回 null", () => {
    expect(iso2ForTopoId(999)).toBeNull();
    expect(iso2ForTopoId(null)).toBeNull();
    expect(iso2ForTopoId(undefined)).toBeNull();
  });
});

function squareCountry(): CountryFeature {
  return {
    iso2: "TL",
    name: "Testland",
    feature: {
      type: "Feature",
      properties: { name: "Testland" },
      geometry: {
        type: "Polygon",
        // 注意：d3.geoContains 按球面绕向判定，world-atlas 同款绕向为
        // 经纬平面上的顺时针（与平面直觉相反），反向环会把内外判反。
        coordinates: [
          [
            [-10, -10],
            [-10, 10],
            [10, 10],
            [10, -10],
            [-10, -10],
          ],
        ],
      },
    },
  };
}

describe("国家查找", () => {
  it("多边形内命中，多边形外返回 null", () => {
    const list = [squareCountry()];
    expect(findCountry(list, 0, 0)?.iso2).toBe("TL");
    expect(findCountry(list, 5, -5)?.iso2).toBe("TL");
    expect(findCountry(list, 40, 40)).toBeNull();
    expect(findCountry(list, -30, 0)).toBeNull();
  });

  it("真实 TopoJSON：177 国，码表全覆盖（除 3 个无数字 id 争议地区）", () => {
    const topology = JSON.parse(readFileSync("public/geo/countries-110m.json", "utf8"));
    const list = topojsonToCountries(topology);
    expect(list).toHaveLength(177);
    const byName = new Map(list.map((c) => [c.name, c]));
    expect(byName.get("United States of America")?.iso2).toBe("US");
    expect(byName.get("China")?.iso2).toBe("CN");
    expect(byName.get("Kosovo")?.iso2).toBe("XK");
    expect(byName.get("N. Cyprus")?.iso2).toBeNull();
    expect(byName.get("Somaliland")?.iso2).toBeNull();
    // 其余 174 个均有码。
    expect(list.filter((c) => c.iso2).length).toBe(175);
  });

  it("真实 TopoJSON：美国中部命中 US，太平洋命中 null", () => {
    const topology = JSON.parse(readFileSync("public/geo/countries-110m.json", "utf8"));
    const list = topojsonToCountries(topology);
    expect(findCountry(list, 39.8, -98.5)?.iso2).toBe("US");
    expect(findCountry(list, 35, 104)?.iso2).toBe("CN");
    expect(findCountry(list, 0, -150)).toBeNull();
  });

  it("国界线合并为单一 LineSegments 顶点数组（3 的倍数、非空）", () => {
    const topology = JSON.parse(readFileSync("public/geo/countries-110m.json", "utf8"));
    const list = topojsonToCountries(topology);
    const positions = borderLinePositions(list, 5);
    expect(positions.length).toBeGreaterThan(10000);
    expect(positions.length % 3).toBe(0);
    expect(positions.length % 6).toBe(0);
  });
});
