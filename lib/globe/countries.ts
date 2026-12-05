/**
 * 国家边界：TopoJSON 转 GeoJSON、国家查找、国界线段。
 * TopoJSON 来自 public/geo/countries-110m.json（world-atlas@2，177 国），
 * 运行时不走任何 CDN。
 */
import { geoCentroid, geoContains } from "d3-geo";
import { feature } from "topojson-client";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { latLonToVec3 } from "./geometry";
import { NAME_TO_ISO2, iso2ForTopoId } from "./iso-codes";

/** @types/topojson-client 不导出 Topology / GeometryObject 类型，取自 feature 的参数类型。 */
export type GlobeTopology = Parameters<typeof feature>[0];
type GlobeGeometryObject = Parameters<typeof feature>[1];

export interface CountryFeature {
  /** ISO 3166-1 alpha-2；无码争议地区（N. Cyprus、Somaliland）为 null。 */
  iso2: string | null;
  /** TopoJSON properties.name（英文）。 */
  name: string;
  feature: Feature<Geometry>;
}

/** TopoJSON Topology 转国家列表（保留原 Feature 供 d3.geoContains 使用）。 */
export function topojsonToCountries(topology: GlobeTopology): CountryFeature[] {
  const objects = topology.objects as Record<string, GlobeGeometryObject | undefined>;
  const countriesObject = objects.countries;
  if (!countriesObject) return [];
  const collection = feature(topology, countriesObject) as unknown as FeatureCollection;
  return collection.features.map((f) => {
    const props = (f.properties ?? {}) as { name?: string };
    const id = (f as { id?: string | number }).id ?? null;
    const name = props.name ?? "";
    return {
      iso2: iso2ForTopoId(id) ?? NAME_TO_ISO2[name] ?? null,
      name,
      feature: f as Feature<Geometry>,
    } as CountryFeature;
  });
}

/** 按经纬度找国家（d3.geoContains）；海洋/无码地区返回 null。 */
export function findCountry(
  countries: CountryFeature[],
  lat: number,
  lon: number,
): CountryFeature | null {
  const point: [number, number] = [lon, lat];
  for (const country of countries) {
    if (geoContains(country.feature, point)) return country;
  }
  return null;
}

/** 国家几何中心 [经度, 纬度]（d3.geoCentroid）。 */
export function countryCentroid(country: CountryFeature): [number, number] {
  return geoCentroid(country.feature);
}

type PositionRing = number[][];
type PositionPolygon = PositionRing[];
type PositionMultiPolygon = PositionPolygon[];

function pushRingPositions(
  ring: PositionRing,
  radius: number,
  out: number[],
): void {
  for (let i = 0; i + 1 < ring.length; i++) {
    const a = ring[i];
    const b = ring[i + 1];
    if (!a || !b) continue;
    const va = latLonToVec3(a[1] ?? 0, a[0] ?? 0, radius);
    const vb = latLonToVec3(b[1] ?? 0, b[0] ?? 0, radius);
    out.push(va.x, va.y, va.z, vb.x, vb.y, vb.z);
  }
}

function geometryPositions(geometry: Geometry, radius: number, out: number[]): void {
  if (geometry.type === "Polygon") {
    for (const ring of (geometry.coordinates as PositionPolygon)) {
      pushRingPositions(ring, radius, out);
    }
  } else if (geometry.type === "MultiPolygon") {
    for (const polygon of (geometry.coordinates as PositionMultiPolygon)) {
      for (const ring of polygon) pushRingPositions(ring, radius, out);
    }
  }
}

/**
 * 177 国边界线合并为单一 LineSegments 的顶点数组（G20：不再逐国建 Line）。
 * 每段两个端点，坐标已按球面贴合在给定半径上。
 */
export function borderLinePositions(countries: CountryFeature[], radius: number): Float32Array {
  const out: number[] = [];
  for (const country of countries) {
    geometryPositions(country.feature.geometry, radius, out);
  }
  return new Float32Array(out);
}

/** 单个国家的高亮边界顶点数组（选中高亮单独建线用）。 */
export function countryBorderPositions(country: CountryFeature, radius: number): Float32Array {
  const out: number[] = [];
  geometryPositions(country.feature.geometry, radius, out);
  return new Float32Array(out);
}
