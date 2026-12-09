/**
 * 660+ Procedural PBR 3D Spatial Asset Catalog (Pure TS — zero Three.js / DOM imports).
 *
 * Expands METASGW from 13 built-in vessels to 660 distinct marine, outfitting,
 * piping, electrical, machinery, harbor logistics, architecture, interior,
 * safety, and scenery 3D assets (50.7x expansion) across 10 domains & 28 builders.
 *
 * COMPLIANCE NOTE:
 *   All asset codes strictly use 3-letter uppercase prefixes + 2-digit numbers
 *   (e.g. `VSL-01`, `PIP-42`) and lowercase dimensions (`200mm`, `440v`) so zero
 *   vessel-hull pattern collisions occur.
 */

export type SpatialAssetCategoryId =
  | 'vessels'
  | 'hull-steel'
  | 'piping'
  | 'electrical'
  | 'machinery'
  | 'harbor-yard'
  | 'architecture'
  | 'interior'
  | 'safety'
  | 'scenery';

export type SpatialZoneKind = 'land' | 'bay' | 'deck' | 'water';

export type SpatialSgwDiscipline =
  | 'hull'
  | 'piping'
  | 'electrical'
  | 'machinery'
  | 'outfitting'
  | 'logistics'
  | 'safety'
  | 'architecture';

export type SpatialAssetBuilderKind =
  | 'vessel_hull'
  | 'offshore_rig'
  | 'steel_block'
  | 'beam_rack'
  | 'bulkhead_panel'
  | 'pipe_spool'
  | 'manifold_skid'
  | 'valve_station'
  | 'pressure_tank'
  | 'cable_tray'
  | 'switchgear_cabinet'
  | 'transformer_unit'
  | 'console_desk'
  | 'diesel_engine'
  | 'pump_skid'
  | 'hvac_ahu'
  | 'crane_gantry'
  | 'cargo_container'
  | 'forklift_carrier'
  | 'bollard_fender'
  | 'modular_cabin'
  | 'stair_platform'
  | 'workstation_desk'
  | 'meeting_table'
  | 'server_rack'
  | 'safety_barrier'
  | 'scaffold_tower'
  | 'site_scenery';

export interface SpatialAssetCategoryInfo {
  id: SpatialAssetCategoryId;
  prefix: string;
  labelKo: string;
  labelEn: string;
  shortKo: string;
  accentHex: string;
}

export interface SpatialAssetSpec {
  id: string;
  code: string;
  category: SpatialAssetCategoryId;
  nameKo: string;
  nameEn: string;
  widthM: number;
  depthM: number;
  heightM: number;
  weightKg: number;
  builderKind: SpatialAssetBuilderKind;
  variantIndex: number;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  metalness: number;
  roughness: number;
  emissiveHex?: string;
  supportsStacking: boolean;
  stackableOnTop: boolean;
  allowedZones: readonly SpatialZoneKind[];
  sgwDiscipline: SpatialSgwDiscipline;
  tags: readonly string[];
}

export const SPATIAL_ASSET_CATEGORIES: readonly SpatialAssetCategoryInfo[] = [
  { id: 'vessels', prefix: 'VSL', labelKo: '선박·해양 플랜트', labelEn: 'Vessels & Offshore', shortKo: '선박·해양', accentHex: '#38bdf8' },
  { id: 'hull-steel', prefix: 'STL', labelKo: '선체 블록·철골', labelEn: 'Hull Blocks & Steel', shortKo: '선체·철골', accentHex: '#94a3b8' },
  { id: 'piping', prefix: 'PIP', labelKo: '배관·밸브·탱크', labelEn: 'Piping, Valves & Tanks', shortKo: '배관·탱크', accentHex: '#22d3ee' },
  { id: 'electrical', prefix: 'ELC', labelKo: '전기·케이블·제어', labelEn: 'Electrical & Control', shortKo: '전기·제어', accentHex: '#facc15' },
  { id: 'machinery', prefix: 'MCH', labelKo: '기계·추진·공조', labelEn: 'Machinery & HVAC', shortKo: '기계·공조', accentHex: '#fb923c' },
  { id: 'harbor-yard', prefix: 'YRD', labelKo: '크레인·물류·야드', labelEn: 'Cranes & Yard Logistics', shortKo: '크레인·야드', accentHex: '#f59e0b' },
  { id: 'architecture', prefix: 'ARC', labelKo: '모듈러 건축·플랫폼', labelEn: 'Modular Architecture', shortKo: '건축·플랫폼', accentHex: '#a78bfa' },
  { id: 'interior', prefix: 'INT', labelKo: '업무·회의·선실 가구', labelEn: 'Workspace & Cabin Interior', shortKo: '실내·선실', accentHex: '#34d399' },
  { id: 'safety', prefix: 'SAF', labelKo: '안전·방화·비계', labelEn: 'Safety, Fire & Scaffolding', shortKo: '안전·비계', accentHex: '#f43f5e' },
  { id: 'scenery', prefix: 'SCN', labelKo: '현장 조경·안내 표지', labelEn: 'Site Scenery & Wayfinding', shortKo: '조경·표지', accentHex: '#4ade80' },
];

interface FamilyTemplate {
  key: string;
  category: SpatialAssetCategoryId;
  builderKind: SpatialAssetBuilderKind;
  nameKoBase: string;
  nameEnBase: string;
  baseW: number;
  baseD: number;
  baseH: number;
  baseWeightKg: number;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
  metalness: number;
  roughness: number;
  emissiveHex?: string;
  supportsStacking: boolean;
  stackableOnTop: boolean;
  allowedZones: readonly SpatialZoneKind[];
  sgwDiscipline: SpatialSgwDiscipline;
  tags: readonly string[];
  variants: readonly {
    slug: string;
    ko: string;
    en: string;
    scaleW: number;
    scaleD: number;
    scaleH: number;
    weightMul: number;
    primaryHex?: string;
    accentHex?: string;
  }[];
}

const STANDARD_6_SIZES: FamilyTemplate['variants'] = [
  { slug: 'compact-s', ko: '소형 경량', en: 'Compact S', scaleW: 0.72, scaleD: 0.75, scaleH: 0.78, weightMul: 0.55 },
  { slug: 'std-m', ko: '표준형', en: 'Standard M', scaleW: 1.0, scaleD: 1.0, scaleH: 1.0, weightMul: 1.0 },
  { slug: 'wide-l', ko: '광폭형', en: 'Wide L', scaleW: 1.32, scaleD: 1.12, scaleH: 1.05, weightMul: 1.48 },
  { slug: 'long-xl', ko: '장축형', en: 'Extended XL', scaleW: 1.15, scaleD: 1.45, scaleH: 1.08, weightMul: 1.75 },
  { slug: 'heavy-hd', ko: '중하중형', en: 'Heavy Duty', scaleW: 1.25, scaleD: 1.28, scaleH: 1.26, weightMul: 2.25 },
  { slug: 'marine-pro', ko: '해양 방폭형', en: 'Marine Spec', scaleW: 1.08, scaleD: 1.15, scaleH: 1.14, weightMul: 1.38 },
];

const PIPING_6_SPECS: FamilyTemplate['variants'] = [
  { slug: '50mm-cs', ko: '50mm 탄소강', en: '50mm CS', scaleW: 0.78, scaleD: 0.85, scaleH: 0.75, weightMul: 0.45, primaryHex: '#64748b' },
  { slug: '100mm-ss', ko: '100mm 스테인리스', en: '100mm SUS', scaleW: 0.92, scaleD: 1.0, scaleH: 0.88, weightMul: 0.75, primaryHex: '#cbd5e1' },
  { slug: '150mm-fw', ko: '150mm 청수계통', en: '150mm Fresh Water', scaleW: 1.0, scaleD: 1.1, scaleH: 1.0, weightMul: 1.0, primaryHex: '#0ea5e9' },
  { slug: '200mm-sw', ko: '200mm 해수냉각', en: '200mm Sea Water', scaleW: 1.15, scaleD: 1.22, scaleH: 1.1, weightMul: 1.38, primaryHex: '#0284c7' },
  { slug: '250mm-fo', ko: '250mm 연료유계통', en: '250mm Fuel Oil', scaleW: 1.24, scaleD: 1.32, scaleH: 1.18, weightMul: 1.78, primaryHex: '#b45309' },
  { slug: '300mm-cryo', ko: '300mm 초저온 보냉', en: '300mm Cryogenic', scaleW: 1.36, scaleD: 1.42, scaleH: 1.28, weightMul: 2.15, primaryHex: '#e2e8f0' },
];

const ELECTRIC_6_SPECS: FamilyTemplate['variants'] = [
  { slug: '220v-aux', ko: '220v 보조전원', en: '220v Aux', scaleW: 0.82, scaleD: 0.85, scaleH: 0.88, weightMul: 0.62 },
  { slug: '440v-main', ko: '440v 주배전', en: '440v Main', scaleW: 1.0, scaleD: 1.0, scaleH: 1.0, weightMul: 1.0 },
  { slug: '690v-drive', ko: '690v 추진구동', en: '690v Drive', scaleW: 1.18, scaleD: 1.08, scaleH: 1.12, weightMul: 1.42 },
  { slug: '3300v-mv', ko: '3300v 고압반', en: '3300v Medium Volt', scaleW: 1.32, scaleD: 1.18, scaleH: 1.22, weightMul: 1.95 },
  { slug: '6600v-hv', ko: '6600v 특고압', en: '6600v High Volt', scaleW: 1.45, scaleD: 1.26, scaleH: 1.3, weightMul: 2.45 },
  { slug: '24v-ctrl', ko: '24v 계장·통신', en: '24v Instrument', scaleW: 0.76, scaleD: 0.78, scaleH: 0.92, weightMul: 0.48 },
];

const LAND_BAY_DECK: readonly SpatialZoneKind[] = ['land', 'bay', 'deck'];
const LAND_BAY: readonly SpatialZoneKind[] = ['land', 'bay'];
const BAY_DECK: readonly SpatialZoneKind[] = ['bay', 'deck'];
const WATER_BAY: readonly SpatialZoneKind[] = ['water', 'bay'];

/**
 * 10 categories × 11 families × 6 variants = 660 distinct 3D assets.
 */
const ASSET_FAMILIES: readonly FamilyTemplate[] = [
  // ==================== 1. VESSELS & OFFSHORE (66) ====================
  {
    key: 'lng-carrier', category: 'vessels', builderKind: 'vessel_hull',
    nameKoBase: 'LNG 운반선 모듈', nameEnBase: 'LNG Carrier Model',
    baseW: 4.8, baseD: 13.5, baseH: 3.4, baseWeightKg: 48000,
    primaryHex: '#1e3a5f', secondaryHex: '#cbd5e1', accentHex: '#38bdf8',
    metalness: 0.45, roughness: 0.48, supportsStacking: false, stackableOnTop: false,
    allowedZones: WATER_BAY, sgwDiscipline: 'hull', tags: ['선박', 'lng', '가스선', '선체'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'container-vessel', category: 'vessels', builderKind: 'vessel_hull',
    nameKoBase: '컨테이너선 모듈', nameEnBase: 'Container Vessel Model',
    baseW: 4.6, baseD: 13.0, baseH: 3.2, baseWeightKg: 42000,
    primaryHex: '#0f766e', secondaryHex: '#d97706', accentHex: '#f8fafc',
    metalness: 0.4, roughness: 0.52, supportsStacking: false, stackableOnTop: false,
    allowedZones: WATER_BAY, sgwDiscipline: 'hull', tags: ['선박', '컨테이너', '화물선'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'bulk-carrier', category: 'vessels', builderKind: 'vessel_hull',
    nameKoBase: '벌크 화물선 모듈', nameEnBase: 'Bulk Carrier Model',
    baseW: 4.4, baseD: 12.2, baseH: 2.8, baseWeightKg: 39000,
    primaryHex: '#7f1d1d', secondaryHex: '#475569', accentHex: '#e2e8f0',
    metalness: 0.42, roughness: 0.56, supportsStacking: false, stackableOnTop: false,
    allowedZones: WATER_BAY, sgwDiscipline: 'hull', tags: ['선박', '벌크선', '건화물'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'crude-tanker', category: 'vessels', builderKind: 'vessel_hull',
    nameKoBase: '원유 운반선 모듈', nameEnBase: 'Crude Oil Tanker Model',
    baseW: 5.0, baseD: 14.0, baseH: 3.1, baseWeightKg: 52000,
    primaryHex: '#991b1b', secondaryHex: '#1e293b', accentHex: '#f59e0b',
    metalness: 0.44, roughness: 0.52, supportsStacking: false, stackableOnTop: false,
    allowedZones: WATER_BAY, sgwDiscipline: 'hull', tags: ['선박', '유조선', '탱커'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'ro-ro-ferry', category: 'vessels', builderKind: 'vessel_hull',
    nameKoBase: '자동차·여객선 모듈', nameEnBase: 'Ro-Ro Ferry Model',
    baseW: 4.5, baseD: 12.6, baseH: 3.8, baseWeightKg: 36000,
    primaryHex: '#1d4ed8', secondaryHex: '#f8fafc', accentHex: '#38bdf8',
    metalness: 0.35, roughness: 0.42, supportsStacking: false, stackableOnTop: false,
    allowedZones: WATER_BAY, sgwDiscipline: 'hull', tags: ['선박', '여객선', '카페리'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'harbor-tugboat', category: 'vessels', builderKind: 'vessel_hull',
    nameKoBase: '항만 예인선', nameEnBase: 'Harbor Tugboat',
    baseW: 3.0, baseD: 7.4, baseH: 2.9, baseWeightKg: 14500,
    primaryHex: '#dc2626', secondaryHex: '#1e293b', accentHex: '#facc15',
    metalness: 0.42, roughness: 0.48, supportsStacking: false, stackableOnTop: false,
    allowedZones: WATER_BAY, sgwDiscipline: 'hull', tags: ['예인선', '항만', '작업선'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'osv-supply', category: 'vessels', builderKind: 'vessel_hull',
    nameKoBase: '해양 작업지원선', nameEnBase: 'Offshore Supply Vessel',
    baseW: 3.8, baseD: 10.6, baseH: 3.1, baseWeightKg: 24000,
    primaryHex: '#ea580c', secondaryHex: '#334155', accentHex: '#f8fafc',
    metalness: 0.44, roughness: 0.48, supportsStacking: false, stackableOnTop: false,
    allowedZones: WATER_BAY, sgwDiscipline: 'hull', tags: ['해양지원선', 'osv', '플랜트'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'research-ship', category: 'vessels', builderKind: 'vessel_hull',
    nameKoBase: '해양 탐사·측량선', nameEnBase: 'Ocean Research Vessel',
    baseW: 3.6, baseD: 9.8, baseH: 3.2, baseWeightKg: 19500,
    primaryHex: '#0284c7', secondaryHex: '#f1f5f9', accentHex: '#f97316',
    metalness: 0.38, roughness: 0.44, supportsStacking: false, stackableOnTop: false,
    allowedZones: WATER_BAY, sgwDiscipline: 'hull', tags: ['탐사선', '측량선', '연구선'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'fpso-topside', category: 'vessels', builderKind: 'offshore_rig',
    nameKoBase: 'FPSO 상부 플랜트 모듈', nameEnBase: 'FPSO Topside Module',
    baseW: 5.4, baseD: 8.6, baseH: 5.2, baseWeightKg: 62000,
    primaryHex: '#334155', secondaryHex: '#eab308', accentHex: '#38bdf8',
    metalness: 0.62, roughness: 0.42, supportsStacking: true, stackableOnTop: false,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'hull', tags: ['해양플랜트', 'fpso', '탑사이드'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'wind-jacket', category: 'vessels', builderKind: 'offshore_rig',
    nameKoBase: '해상풍력 자켓 하부구조', nameEnBase: 'Offshore Wind Jacket',
    baseW: 5.0, baseD: 5.0, baseH: 6.8, baseWeightKg: 44000,
    primaryHex: '#eab308', secondaryHex: '#475569', accentHex: '#f8fafc',
    metalness: 0.65, roughness: 0.38, supportsStacking: true, stackableOnTop: false,
    allowedZones: LAND_BAY, sgwDiscipline: 'hull', tags: ['해상풍력', '자켓', '하부구조'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'floating-pontoon', category: 'vessels', builderKind: 'steel_block',
    nameKoBase: '부유식 작업 바지선', nameEnBase: 'Floating Work Pontoon',
    baseW: 4.8, baseD: 9.2, baseH: 1.6, baseWeightKg: 26000,
    primaryHex: '#475569', secondaryHex: '#f59e0b', accentHex: '#cbd5e1',
    metalness: 0.55, roughness: 0.55, supportsStacking: true, stackableOnTop: false,
    allowedZones: WATER_BAY, sgwDiscipline: 'hull', tags: ['바지선', '폰툰', '부유식'],
    variants: STANDARD_6_SIZES,
  },

  // ==================== 2. HULL BLOCKS & STRUCTURAL STEEL (66) ====================
  {
    key: 'double-bottom-block', category: 'hull-steel', builderKind: 'steel_block',
    nameKoBase: '이중저 선체 블록', nameEnBase: 'Double Bottom Hull Block',
    baseW: 4.4, baseD: 6.2, baseH: 2.2, baseWeightKg: 28000,
    primaryHex: '#64748b', secondaryHex: '#334155', accentHex: '#f59e0b',
    metalness: 0.7, roughness: 0.48, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'hull', tags: ['블록', '이중저', '선각', '철골'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'wing-ballast-block', category: 'hull-steel', builderKind: 'steel_block',
    nameKoBase: '선측 밸러스트 블록', nameEnBase: 'Wing Ballast Block',
    baseW: 3.4, baseD: 5.8, baseH: 3.6, baseWeightKg: 24500,
    primaryHex: '#52525b', secondaryHex: '#71717a', accentHex: '#38bdf8',
    metalness: 0.72, roughness: 0.45, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY, sgwDiscipline: 'hull', tags: ['블록', '선측', '밸러스트'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'bow-bulb-block', category: 'hull-steel', builderKind: 'steel_block',
    nameKoBase: '선수 구상선수 블록', nameEnBase: 'Bulbous Bow Block',
    baseW: 3.6, baseD: 5.4, baseH: 3.8, baseWeightKg: 22000,
    primaryHex: '#991b1b', secondaryHex: '#475569', accentHex: '#f8fafc',
    metalness: 0.64, roughness: 0.46, supportsStacking: false, stackableOnTop: false,
    allowedZones: LAND_BAY, sgwDiscipline: 'hull', tags: ['선수', '블록', '선체'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'stern-frame-block', category: 'hull-steel', builderKind: 'steel_block',
    nameKoBase: '선미 타주·축계 블록', nameEnBase: 'Stern Frame Block',
    baseW: 3.8, baseD: 5.6, baseH: 3.4, baseWeightKg: 26500,
    primaryHex: '#475569', secondaryHex: '#1e293b', accentHex: '#fb923c',
    metalness: 0.74, roughness: 0.44, supportsStacking: true, stackableOnTop: false,
    allowedZones: LAND_BAY, sgwDiscipline: 'hull', tags: ['선미', '블록', '추진축'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'h-beam-rack', category: 'hull-steel', builderKind: 'beam_rack',
    nameKoBase: 'H형강 적재 랙', nameEnBase: 'Wide-Flange Beam Rack',
    baseW: 2.6, baseD: 6.0, baseH: 1.8, baseWeightKg: 8400,
    primaryHex: '#475569', secondaryHex: '#94a3b8', accentHex: '#facc15',
    metalness: 0.78, roughness: 0.36, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'hull', tags: ['형강', '철골', '자재랙'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'steel-plate-stack', category: 'hull-steel', builderKind: 'beam_rack',
    nameKoBase: '후판 강재 번들', nameEnBase: 'Marine Steel Plate Stack',
    baseW: 2.8, baseD: 5.6, baseH: 1.1, baseWeightKg: 14200,
    primaryHex: '#3f3f46', secondaryHex: '#a1a1aa', accentHex: '#ef4444',
    metalness: 0.76, roughness: 0.42, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'hull', tags: ['강판', '후판', '자재'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'transverse-bulkhead', category: 'hull-steel', builderKind: 'bulkhead_panel',
    nameKoBase: '횡격벽 파형 패널', nameEnBase: 'Corrugated Bulkhead Panel',
    baseW: 4.8, baseD: 0.9, baseH: 3.6, baseWeightKg: 9800,
    primaryHex: '#64748b', secondaryHex: '#334155', accentHex: '#cbd5e1',
    metalness: 0.68, roughness: 0.46, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'hull', tags: ['격벽', '패널', '방수'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'hatch-cover-panel', category: 'hull-steel', builderKind: 'steel_block',
    nameKoBase: '화물창 해치 커버', nameEnBase: 'Cargo Hatch Cover Panel',
    baseW: 5.2, baseD: 4.2, baseH: 1.0, baseWeightKg: 11200,
    primaryHex: '#7c2d12', secondaryHex: '#475569', accentHex: '#f59e0b',
    metalness: 0.62, roughness: 0.5, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'hull', tags: ['해치커버', '갑판', '화물창'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'deck-foundation-skid', category: 'hull-steel', builderKind: 'beam_rack',
    nameKoBase: '장비 기초 강구조 시트', nameEnBase: 'Equipment Foundation Seat',
    baseW: 2.8, baseD: 3.6, baseH: 0.95, baseWeightKg: 3800,
    primaryHex: '#334155', secondaryHex: '#64748b', accentHex: '#38bdf8',
    metalness: 0.75, roughness: 0.4, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'hull', tags: ['기초대', '시트', '철골'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'truss-girder-span', category: 'hull-steel', builderKind: 'beam_rack',
    nameKoBase: '트러스 거더 프레임', nameEnBase: 'Structural Truss Girder',
    baseW: 2.2, baseD: 7.2, baseH: 2.1, baseWeightKg: 6400,
    primaryHex: '#64748b', secondaryHex: '#cbd5e1', accentHex: '#f59e0b',
    metalness: 0.78, roughness: 0.35, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'hull', tags: ['트러스', '거더', '구조물'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'welding-jig-cradle', category: 'hull-steel', builderKind: 'beam_rack',
    nameKoBase: '블록 용접 지그 정반', nameEnBase: 'Hull Welding Jig Cradle',
    baseW: 3.6, baseD: 4.8, baseH: 1.3, baseWeightKg: 5200,
    primaryHex: '#1e293b', secondaryHex: '#f97316', accentHex: '#cbd5e1',
    metalness: 0.72, roughness: 0.45, supportsStacking: true, stackableOnTop: false,
    allowedZones: LAND_BAY, sgwDiscipline: 'hull', tags: ['지그', '용접', '정반'],
    variants: STANDARD_6_SIZES,
  },

  // ==================== 3. PIPING, VALVES & TANKS (66) ====================
  {
    key: 'straight-pipe-spool', category: 'piping', builderKind: 'pipe_spool',
    nameKoBase: '직관 플랜지 배관 스풀', nameEnBase: 'Flanged Straight Pipe Spool',
    baseW: 1.2, baseD: 4.2, baseH: 1.1, baseWeightKg: 820,
    primaryHex: '#0ea5e9', secondaryHex: '#94a3b8', accentHex: '#facc15',
    metalness: 0.76, roughness: 0.32, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'piping', tags: ['배관', '스풀', '플랜지'],
    variants: PIPING_6_SPECS,
  },
  {
    key: 'elbow-pipe-assembly', category: 'piping', builderKind: 'pipe_spool',
    nameKoBase: '90도 엘보 배관 조립체', nameEnBase: '90deg Elbow Pipe Assembly',
    baseW: 2.0, baseD: 2.4, baseH: 1.2, baseWeightKg: 640,
    primaryHex: '#0284c7', secondaryHex: '#cbd5e1', accentHex: '#fb923c',
    metalness: 0.76, roughness: 0.34, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'piping', tags: ['배관', '엘보', '의장'],
    variants: PIPING_6_SPECS,
  },
  {
    key: 'pipe-rack-module', category: 'piping', builderKind: 'manifold_skid',
    nameKoBase: '다단 파이프랙 모듈', nameEnBase: 'Multi-Tier Pipe Rack Module',
    baseW: 2.8, baseD: 5.4, baseH: 2.6, baseWeightKg: 4200,
    primaryHex: '#475569', secondaryHex: '#38bdf8', accentHex: '#f59e0b',
    metalness: 0.72, roughness: 0.38, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'piping', tags: ['파이프랙', '배관모듈', '유닛'],
    variants: PIPING_6_SPECS,
  },
  {
    key: 'cargo-manifold-skid', category: 'piping', builderKind: 'manifold_skid',
    nameKoBase: '화물 매니폴드 스키드', nameEnBase: 'Cargo Manifold Skid',
    baseW: 3.2, baseD: 4.4, baseH: 2.2, baseWeightKg: 5400,
    primaryHex: '#334155', secondaryHex: '#0ea5e9', accentHex: '#ef4444',
    metalness: 0.75, roughness: 0.36, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'piping', tags: ['매니폴드', '배관', '화물'],
    variants: PIPING_6_SPECS,
  },
  {
    key: 'gate-valve-station', category: 'piping', builderKind: 'valve_station',
    nameKoBase: '게이트 밸브 스테이션', nameEnBase: 'Gate Valve Station',
    baseW: 1.6, baseD: 1.8, baseH: 1.7, baseWeightKg: 950,
    primaryHex: '#0369a1', secondaryHex: '#dc2626', accentHex: '#cbd5e1',
    metalness: 0.72, roughness: 0.34, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'piping', tags: ['밸브', '게이트', '차단'],
    variants: PIPING_6_SPECS,
  },
  {
    key: 'control-valve-skid', category: 'piping', builderKind: 'valve_station',
    nameKoBase: '전동 제어 밸브 유닛', nameEnBase: 'Actuated Control Valve Unit',
    baseW: 1.8, baseD: 2.0, baseH: 1.9, baseWeightKg: 1120,
    primaryHex: '#15803d', secondaryHex: '#cbd5e1', accentHex: '#facc15',
    metalness: 0.7, roughness: 0.36, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'piping', tags: ['밸브', '제어', '액추에이터'],
    variants: PIPING_6_SPECS,
  },
  {
    key: 'horizontal-pressure-tank', category: 'piping', builderKind: 'pressure_tank',
    nameKoBase: '횡형 압력 저장 탱크', nameEnBase: 'Horizontal Pressure Tank',
    baseW: 2.4, baseD: 4.8, baseH: 2.5, baseWeightKg: 6800,
    primaryHex: '#cbd5e1', secondaryHex: '#334155', accentHex: '#0ea5e9',
    metalness: 0.68, roughness: 0.3, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'piping', tags: ['탱크', '압력용기', '저장'],
    variants: PIPING_6_SPECS,
  },
  {
    key: 'vertical-buffer-vessel', category: 'piping', builderKind: 'pressure_tank',
    nameKoBase: '수직 완충·분리 탱크', nameEnBase: 'Vertical Buffer Vessel',
    baseW: 2.2, baseD: 2.2, baseH: 4.0, baseWeightKg: 5900,
    primaryHex: '#94a3b8', secondaryHex: '#1e293b', accentHex: '#22c55e',
    metalness: 0.7, roughness: 0.32, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'piping', tags: ['탱크', '분리기', '수직용기'],
    variants: PIPING_6_SPECS,
  },
  {
    key: 'cryo-lng-fuel-tank', category: 'piping', builderKind: 'pressure_tank',
    nameKoBase: '초저온 연료 가스 탱크', nameEnBase: 'Cryogenic Fuel Gas Tank',
    baseW: 3.0, baseD: 6.4, baseH: 3.2, baseWeightKg: 12500,
    primaryHex: '#e2e8f0', secondaryHex: '#0284c7', accentHex: '#38bdf8',
    metalness: 0.62, roughness: 0.28, supportsStacking: false, stackableOnTop: false,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'piping', tags: ['lng', '초저온', '연료탱크'],
    variants: PIPING_6_SPECS,
  },
  {
    key: 'heat-exchanger-skid', category: 'piping', builderKind: 'pressure_tank',
    nameKoBase: '쉘앤튜브 열교환기', nameEnBase: 'Shell & Tube Heat Exchanger',
    baseW: 2.0, baseD: 4.2, baseH: 2.1, baseWeightKg: 4600,
    primaryHex: '#0f766e', secondaryHex: '#cbd5e1', accentHex: '#fb923c',
    metalness: 0.72, roughness: 0.34, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'piping', tags: ['열교환기', '냉각', '배관'],
    variants: PIPING_6_SPECS,
  },
  {
    key: 'bwts-filter-skid', category: 'piping', builderKind: 'manifold_skid',
    nameKoBase: '선박평형수 처리 유닛', nameEnBase: 'Ballast Water Treatment Skid',
    baseW: 2.6, baseD: 3.4, baseH: 2.4, baseWeightKg: 3900,
    primaryHex: '#0284c7', secondaryHex: '#e2e8f0', accentHex: '#22d3ee',
    metalness: 0.65, roughness: 0.36, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'piping', tags: ['평형수', '필터', '환경설비'],
    variants: PIPING_6_SPECS,
  },

  // ==================== 4. ELECTRICAL, CABLE TRAYS & CONTROL (66) ====================
  {
    key: 'cable-ladder-straight', category: 'electrical', builderKind: 'cable_tray',
    nameKoBase: '직선 케이블 래더 트레이', nameEnBase: 'Straight Cable Ladder Tray',
    baseW: 1.1, baseD: 4.5, baseH: 0.45, baseWeightKg: 340,
    primaryHex: '#94a3b8', secondaryHex: '#facc15', accentHex: '#0ea5e9',
    metalness: 0.78, roughness: 0.32, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'electrical', tags: ['케이블', '트레이', 'secms', '전장'],
    variants: ELECTRIC_6_SPECS,
  },
  {
    key: 'cable-tray-tiered', category: 'electrical', builderKind: 'cable_tray',
    nameKoBase: '3단 주전원 케이블 랙', nameEnBase: '3-Tier Power Cable Rack',
    baseW: 1.5, baseD: 4.8, baseH: 2.1, baseWeightKg: 980,
    primaryHex: '#64748b', secondaryHex: '#eab308', accentHex: '#ef4444',
    metalness: 0.74, roughness: 0.36, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'electrical', tags: ['케이블랙', '주전원', 'secms'],
    variants: ELECTRIC_6_SPECS,
  },
  {
    key: 'main-switchboard', category: 'electrical', builderKind: 'switchgear_cabinet',
    nameKoBase: '선박 주배전반 패널', nameEnBase: 'Main Switchboard Panel',
    baseW: 3.2, baseD: 1.2, baseH: 2.3, baseWeightKg: 2400,
    primaryHex: '#334155', secondaryHex: '#cbd5e1', accentHex: '#22c55e',
    metalness: 0.58, roughness: 0.38, emissiveHex: '#052e16', supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'electrical', tags: ['배전반', '전력', '전기실'],
    variants: ELECTRIC_6_SPECS,
  },
  {
    key: 'emergency-switchboard', category: 'electrical', builderKind: 'switchgear_cabinet',
    nameKoBase: '비상 배전반 캐비닛', nameEnBase: 'Emergency Switchboard Cabinet',
    baseW: 2.4, baseD: 1.1, baseH: 2.2, baseWeightKg: 1750,
    primaryHex: '#7f1d1d', secondaryHex: '#e2e8f0', accentHex: '#facc15',
    metalness: 0.55, roughness: 0.4, emissiveHex: '#450a0a', supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'electrical', tags: ['비상전원', '배전반', '안전'],
    variants: ELECTRIC_6_SPECS,
  },
  {
    key: 'mcc-starter-panel', category: 'electrical', builderKind: 'switchgear_cabinet',
    nameKoBase: '모터 제어반 그룹 시동반', nameEnBase: 'Motor Control Center Panel',
    baseW: 2.8, baseD: 1.0, baseH: 2.2, baseWeightKg: 1920,
    primaryHex: '#475569', secondaryHex: '#94a3b8', accentHex: '#38bdf8',
    metalness: 0.56, roughness: 0.4, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'electrical', tags: ['모터제어', '기동반', '전장'],
    variants: ELECTRIC_6_SPECS,
  },
  {
    key: 'dry-transformer', category: 'electrical', builderKind: 'transformer_unit',
    nameKoBase: '해양 몰드 변압기 유닛', nameEnBase: 'Marine Dry-Type Transformer',
    baseW: 2.0, baseD: 1.8, baseH: 2.2, baseWeightKg: 3400,
    primaryHex: '#475569', secondaryHex: '#d97706', accentHex: '#facc15',
    metalness: 0.68, roughness: 0.4, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'electrical', tags: ['변압기', '고압', '전력'],
    variants: ELECTRIC_6_SPECS,
  },
  {
    key: 'vfd-inverter-drive', category: 'electrical', builderKind: 'switchgear_cabinet',
    nameKoBase: '추진용 인버터 드라이브반', nameEnBase: 'Propulsion VFD Drive Cabinet',
    baseW: 2.6, baseD: 1.2, baseH: 2.4, baseWeightKg: 2150,
    primaryHex: '#1e293b', secondaryHex: '#38bdf8', accentHex: '#facc15',
    metalness: 0.6, roughness: 0.36, emissiveHex: '#082f49', supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'electrical', tags: ['인버터', '드라이브', '추진전력'],
    variants: ELECTRIC_6_SPECS,
  },
  {
    key: 'ess-battery-rack', category: 'electrical', builderKind: 'switchgear_cabinet',
    nameKoBase: '선박용 ESS 배터리 랙', nameEnBase: 'Marine ESS Battery Rack',
    baseW: 2.2, baseD: 1.2, baseH: 2.3, baseWeightKg: 2650,
    primaryHex: '#065f46', secondaryHex: '#cbd5e1', accentHex: '#34d399',
    metalness: 0.55, roughness: 0.38, emissiveHex: '#022c22', supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'electrical', tags: ['배터리', 'ess', '친환경'],
    variants: ELECTRIC_6_SPECS,
  },
  {
    key: 'shore-power-amp', category: 'electrical', builderKind: 'transformer_unit',
    nameKoBase: '육상전원 공급장치 AMP', nameEnBase: 'Shore Power AMP Station',
    baseW: 2.8, baseD: 2.2, baseH: 2.4, baseWeightKg: 4200,
    primaryHex: '#0369a1', secondaryHex: '#e2e8f0', accentHex: '#facc15',
    metalness: 0.62, roughness: 0.4, supportsStacking: false, stackableOnTop: false,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'electrical', tags: ['육상전원', 'amp', '안벽전력'],
    variants: ELECTRIC_6_SPECS,
  },
  {
    key: 'bridge-nav-console', category: 'electrical', builderKind: 'console_desk',
    nameKoBase: '선교 통합 항해 콘솔', nameEnBase: 'Integrated Bridge Console',
    baseW: 3.4, baseD: 1.4, baseH: 1.35, baseWeightKg: 860,
    primaryHex: '#1e293b', secondaryHex: '#0f172a', accentHex: '#38bdf8',
    metalness: 0.45, roughness: 0.35, emissiveHex: '#0c4a6e', supportsStacking: false, stackableOnTop: true,
    allowedZones: BAY_DECK, sgwDiscipline: 'electrical', tags: ['콘솔', '선교', '항해장비'],
    variants: ELECTRIC_6_SPECS,
  },
  {
    key: 'ecr-control-console', category: 'electrical', builderKind: 'console_desk',
    nameKoBase: '기관제어실 감시 콘솔', nameEnBase: 'Engine Control Room Console',
    baseW: 3.6, baseD: 1.4, baseH: 1.4, baseWeightKg: 940,
    primaryHex: '#334155', secondaryHex: '#0f172a', accentHex: '#22c55e',
    metalness: 0.48, roughness: 0.36, emissiveHex: '#052e16', supportsStacking: false, stackableOnTop: true,
    allowedZones: BAY_DECK, sgwDiscipline: 'electrical', tags: ['기관제어', '감시반', '자동화'],
    variants: ELECTRIC_6_SPECS,
  },

  // ==================== 5. MACHINERY, PROPULSION & HVAC (66) ====================
  {
    key: 'main-diesel-engine', category: 'machinery', builderKind: 'diesel_engine',
    nameKoBase: '주추진 디젤 기관 유닛', nameEnBase: 'Main Propulsion Diesel Engine',
    baseW: 3.0, baseD: 6.2, baseH: 3.6, baseWeightKg: 38000,
    primaryHex: '#0f766e', secondaryHex: '#94a3b8', accentHex: '#f59e0b',
    metalness: 0.72, roughness: 0.38, supportsStacking: false, stackableOnTop: false,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'machinery', tags: ['주기관', '엔진', '추진'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'aux-genset-unit', category: 'machinery', builderKind: 'diesel_engine',
    nameKoBase: '선박용 발전기 세트', nameEnBase: 'Auxiliary Generator Set',
    baseW: 2.2, baseD: 4.4, baseH: 2.4, baseWeightKg: 14500,
    primaryHex: '#ca8a04', secondaryHex: '#334155', accentHex: '#e2e8f0',
    metalness: 0.68, roughness: 0.4, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'machinery', tags: ['발전기', '보조기관', '전력'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'centrifugal-pump-skid', category: 'machinery', builderKind: 'pump_skid',
    nameKoBase: '원심 해수·청수 펌프 스키드', nameEnBase: 'Centrifugal Pump Skid',
    baseW: 1.8, baseD: 2.6, baseH: 1.5, baseWeightKg: 1650,
    primaryHex: '#0284c7', secondaryHex: '#475569', accentHex: '#facc15',
    metalness: 0.74, roughness: 0.34, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'machinery', tags: ['펌프', '원심펌프', '냉각'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'hydraulic-power-pack', category: 'machinery', builderKind: 'pump_skid',
    nameKoBase: '유압 파워팩 유닛', nameEnBase: 'Hydraulic Power Pack Unit',
    baseW: 2.0, baseD: 2.8, baseH: 1.8, baseWeightKg: 2350,
    primaryHex: '#ea580c', secondaryHex: '#334155', accentHex: '#f8fafc',
    metalness: 0.7, roughness: 0.36, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'machinery', tags: ['유압', '파워팩', '기계'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'air-compressor-skid', category: 'machinery', builderKind: 'pump_skid',
    nameKoBase: '고압 시동 공기 압축기', nameEnBase: 'Starting Air Compressor Skid',
    baseW: 1.9, baseD: 2.5, baseH: 1.7, baseWeightKg: 1880,
    primaryHex: '#15803d', secondaryHex: '#64748b', accentHex: '#facc15',
    metalness: 0.7, roughness: 0.38, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'machinery', tags: ['압축기', '공기', '기계'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'hvac-air-handling', category: 'machinery', builderKind: 'hvac_ahu',
    nameKoBase: '선실 공조기 AHU 유닛', nameEnBase: 'Marine HVAC Air Handling Unit',
    baseW: 2.4, baseD: 3.8, baseH: 2.2, baseWeightKg: 2800,
    primaryHex: '#cbd5e1', secondaryHex: '#475569', accentHex: '#38bdf8',
    metalness: 0.58, roughness: 0.4, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'machinery', tags: ['공조기', 'hvac', '덕트'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'chiller-cooling-unit', category: 'machinery', builderKind: 'hvac_ahu',
    nameKoBase: '수냉식 냉동기 칠러', nameEnBase: 'Water-Cooled Chiller Unit',
    baseW: 2.2, baseD: 3.6, baseH: 2.1, baseWeightKg: 3600,
    primaryHex: '#0369a1', secondaryHex: '#cbd5e1', accentHex: '#22d3ee',
    metalness: 0.64, roughness: 0.36, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'machinery', tags: ['냉동기', '칠러', '공조'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'exhaust-scrubber-tower', category: 'machinery', builderKind: 'pressure_tank',
    nameKoBase: '배기가스 탈황 스크러버', nameEnBase: 'Exhaust Gas Scrubber Tower',
    baseW: 2.8, baseD: 2.8, baseH: 5.2, baseWeightKg: 9400,
    primaryHex: '#475569', secondaryHex: '#cbd5e1', accentHex: '#10b981',
    metalness: 0.72, roughness: 0.36, supportsStacking: false, stackableOnTop: false,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'machinery', tags: ['스크러버', '탈황', '환경'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'bow-thruster-unit', category: 'machinery', builderKind: 'diesel_engine',
    nameKoBase: '선수 터널 스러스터', nameEnBase: 'Bow Tunnel Thruster Unit',
    baseW: 2.6, baseD: 3.4, baseH: 2.8, baseWeightKg: 7800,
    primaryHex: '#b91c1c', secondaryHex: '#475569', accentHex: '#facc15',
    metalness: 0.74, roughness: 0.36, supportsStacking: false, stackableOnTop: false,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'machinery', tags: ['스러스터', '추진기', '조타'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'anchor-mooring-winch', category: 'machinery', builderKind: 'pump_skid',
    nameKoBase: '계류·양묘 유압 윈치', nameEnBase: 'Anchor & Mooring Winch',
    baseW: 2.8, baseD: 2.4, baseH: 1.9, baseWeightKg: 6200,
    primaryHex: '#334155', secondaryHex: '#f59e0b', accentHex: '#cbd5e1',
    metalness: 0.72, roughness: 0.42, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'machinery', tags: ['윈치', '계류', '갑판기계'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'oil-purifier-module', category: 'machinery', builderKind: 'pump_skid',
    nameKoBase: '연료유 청정기 모듈', nameEnBase: 'Fuel Oil Purifier Module',
    baseW: 2.2, baseD: 2.8, baseH: 2.0, baseWeightKg: 2400,
    primaryHex: '#0f766e', secondaryHex: '#cbd5e1', accentHex: '#f97316',
    metalness: 0.7, roughness: 0.34, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'machinery', tags: ['청정기', '연료유', '기관실'],
    variants: STANDARD_6_SIZES,
  },

  // ==================== 6. HARBOR CRANES & LOGISTICS (66) ====================
  {
    key: 'goliath-portal-crane', category: 'harbor-yard', builderKind: 'crane_gantry',
    nameKoBase: '소형 갠트리 호이스트 크레인', nameEnBase: 'Yard Gantry Hoist Crane',
    baseW: 5.4, baseD: 4.2, baseH: 6.4, baseWeightKg: 18500,
    primaryHex: '#eab308', secondaryHex: '#1e293b', accentHex: '#f8fafc',
    metalness: 0.66, roughness: 0.4, supportsStacking: false, stackableOnTop: false,
    allowedZones: LAND_BAY, sgwDiscipline: 'logistics', tags: ['크레인', '갠트리', '양중'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'jib-pedestal-crane', category: 'harbor-yard', builderKind: 'crane_gantry',
    nameKoBase: '선박·안벽 지브 크레인', nameEnBase: 'Pedestal Jib Crane',
    baseW: 3.2, baseD: 4.8, baseH: 5.8, baseWeightKg: 13200,
    primaryHex: '#f97316', secondaryHex: '#334155', accentHex: '#facc15',
    metalness: 0.66, roughness: 0.4, supportsStacking: false, stackableOnTop: false,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'logistics', tags: ['지브크레인', '갑판크레인', '양중'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'iso-20ft-container', category: 'harbor-yard', builderKind: 'cargo_container',
    nameKoBase: '20ft 해상 화물 컨테이너', nameEnBase: '20ft Cargo Container',
    baseW: 2.44, baseD: 6.06, baseH: 2.59, baseWeightKg: 2300,
    primaryHex: '#0284c7', secondaryHex: '#1e3a8a', accentHex: '#f8fafc',
    metalness: 0.56, roughness: 0.52, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'logistics', tags: ['컨테이너', '화물', '적재'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'reefer-container', category: 'harbor-yard', builderKind: 'cargo_container',
    nameKoBase: '냉동·전원 리퍼 컨테이너', nameEnBase: 'Refrigerated Cargo Container',
    baseW: 2.44, baseD: 6.06, baseH: 2.59, baseWeightKg: 3100,
    primaryHex: '#e2e8f0', secondaryHex: '#0284c7', accentHex: '#22c55e',
    metalness: 0.42, roughness: 0.42, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'logistics', tags: ['냉동컨테이너', '리퍼', '적재'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'tool-workshop-container', category: 'harbor-yard', builderKind: 'cargo_container',
    nameKoBase: '현장 공구·자재 컨테이너', nameEnBase: 'Site Tooling Container',
    baseW: 2.5, baseD: 5.2, baseH: 2.6, baseWeightKg: 2800,
    primaryHex: '#d97706', secondaryHex: '#1e293b', accentHex: '#facc15',
    metalness: 0.54, roughness: 0.5, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'logistics', tags: ['공구함', '컨테이너', '자재창고'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'heavy-forklift', category: 'harbor-yard', builderKind: 'forklift_carrier',
    nameKoBase: '조선소 중량 지게차', nameEnBase: 'Heavy Yard Forklift',
    baseW: 1.9, baseD: 3.8, baseH: 2.4, baseWeightKg: 6400,
    primaryHex: '#f59e0b', secondaryHex: '#1e293b', accentHex: '#ef4444',
    metalness: 0.58, roughness: 0.44, supportsStacking: false, stackableOnTop: false,
    allowedZones: LAND_BAY, sgwDiscipline: 'logistics', tags: ['지게차', '운반', '물류'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'spmt-transporter', category: 'harbor-yard', builderKind: 'forklift_carrier',
    nameKoBase: '블록 트랜스포터 SPMT', nameEnBase: 'Block Transporter SPMT',
    baseW: 3.4, baseD: 6.8, baseH: 1.5, baseWeightKg: 14200,
    primaryHex: '#dc2626', secondaryHex: '#334155', accentHex: '#facc15',
    metalness: 0.62, roughness: 0.45, supportsStacking: true, stackableOnTop: false,
    allowedZones: LAND_BAY, sgwDiscipline: 'logistics', tags: ['트랜스포터', 'spmt', '블록운송'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'pallet-cargo-stack', category: 'harbor-yard', builderKind: 'cargo_container',
    nameKoBase: '의장 자재 목재 크레이트', nameEnBase: 'Outfitting Cargo Crate',
    baseW: 1.6, baseD: 2.2, baseH: 1.35, baseWeightKg: 950,
    primaryHex: '#b45309', secondaryHex: '#78350f', accentHex: '#fde68a',
    metalness: 0.12, roughness: 0.82, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'logistics', tags: ['크레이트', '파렛트', '적재'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'quay-bollard-assembly', category: 'harbor-yard', builderKind: 'bollard_fender',
    nameKoBase: '안벽 계선주 볼라드', nameEnBase: 'Quay Mooring Bollard',
    baseW: 1.1, baseD: 1.1, baseH: 1.05, baseWeightKg: 1200,
    primaryHex: '#eab308', secondaryHex: '#1e293b', accentHex: '#f8fafc',
    metalness: 0.68, roughness: 0.42, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'logistics', tags: ['볼라드', '계선주', '안벽'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'pneumatic-fender', category: 'harbor-yard', builderKind: 'bollard_fender',
    nameKoBase: '안벽 방충재 펜더', nameEnBase: 'Marine Rubber Fender',
    baseW: 1.4, baseD: 2.8, baseH: 1.4, baseWeightKg: 1450,
    primaryHex: '#1e293b', secondaryHex: '#475569', accentHex: '#f59e0b',
    metalness: 0.18, roughness: 0.78, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'logistics', tags: ['방충재', '펜더', '접안'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'gangway-tower', category: 'harbor-yard', builderKind: 'stair_platform',
    nameKoBase: '선박 승선 갱웨이 타워', nameEnBase: 'Ship Boarding Gangway Tower',
    baseW: 2.4, baseD: 5.2, baseH: 3.4, baseWeightKg: 4100,
    primaryHex: '#64748b', secondaryHex: '#facc15', accentHex: '#38bdf8',
    metalness: 0.7, roughness: 0.4, supportsStacking: false, stackableOnTop: false,
    allowedZones: LAND_BAY, sgwDiscipline: 'logistics', tags: ['갱웨이', '승선', '계단'],
    variants: STANDARD_6_SIZES,
  },

  // ==================== 7. MODULAR ARCHITECTURE & PLATFORMS (66) ====================
  {
    key: 'site-office-cabin', category: 'architecture', builderKind: 'modular_cabin',
    nameKoBase: '현장 감리 사무동 모듈', nameEnBase: 'Site Supervision Office Cabin',
    baseW: 3.4, baseD: 6.4, baseH: 3.0, baseWeightKg: 4800,
    primaryHex: '#e2e8f0', secondaryHex: '#1e3a8a', accentHex: '#38bdf8',
    metalness: 0.32, roughness: 0.48, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'architecture', tags: ['사무실', '감리동', '모듈러'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'living-quarter-module', category: 'architecture', builderKind: 'modular_cabin',
    nameKoBase: '선원 거주구 선실 모듈', nameEnBase: 'Crew Living Quarter Module',
    baseW: 3.6, baseD: 6.8, baseH: 3.1, baseWeightKg: 6200,
    primaryHex: '#f1f5f9', secondaryHex: '#0f766e', accentHex: '#38bdf8',
    metalness: 0.34, roughness: 0.46, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'architecture', tags: ['거주구', '선실', '모듈'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'control-booth-glass', category: 'architecture', builderKind: 'modular_cabin',
    nameKoBase: '야드 관제 부스', nameEnBase: 'Yard Control Glass Booth',
    baseW: 2.8, baseD: 3.4, baseH: 2.9, baseWeightKg: 2600,
    primaryHex: '#334155', secondaryHex: '#38bdf8', accentHex: '#f59e0b',
    metalness: 0.45, roughness: 0.32, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'architecture', tags: ['관제실', '부스', '보안'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'cleanroom-lab-pod', category: 'architecture', builderKind: 'modular_cabin',
    nameKoBase: '비파괴 검사·시험실 포드', nameEnBase: 'NDT Inspection Lab Pod',
    baseW: 3.2, baseD: 5.6, baseH: 3.0, baseWeightKg: 4500,
    primaryHex: '#f8fafc', secondaryHex: '#6366f1', accentHex: '#38bdf8',
    metalness: 0.36, roughness: 0.4, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY, sgwDiscipline: 'architecture', tags: ['시험실', '검사동', '품질'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'steel-mezzanine-deck', category: 'architecture', builderKind: 'stair_platform',
    nameKoBase: '철골 작업 메자닌 플랫폼', nameEnBase: 'Steel Mezzanine Work Platform',
    baseW: 4.2, baseD: 4.2, baseH: 2.8, baseWeightKg: 5100,
    primaryHex: '#475569', secondaryHex: '#facc15', accentHex: '#94a3b8',
    metalness: 0.72, roughness: 0.42, supportsStacking: true, stackableOnTop: false,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'architecture', tags: ['플랫폼', '메자닌', '작업대'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'industrial-stair-tower', category: 'architecture', builderKind: 'stair_platform',
    nameKoBase: '공업용 철골 계단 타워', nameEnBase: 'Industrial Steel Stair Tower',
    baseW: 2.2, baseD: 3.8, baseH: 3.2, baseWeightKg: 2900,
    primaryHex: '#64748b', secondaryHex: '#eab308', accentHex: '#e2e8f0',
    metalness: 0.72, roughness: 0.4, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'architecture', tags: ['계단', '통로', '안전난간'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'catwalk-bridge-span', category: 'architecture', builderKind: 'stair_platform',
    nameKoBase: '고소 점검 캣워크 브리지', nameEnBase: 'Inspection Catwalk Bridge',
    baseW: 1.5, baseD: 5.8, baseH: 2.4, baseWeightKg: 2100,
    primaryHex: '#64748b', secondaryHex: '#f59e0b', accentHex: '#cbd5e1',
    metalness: 0.74, roughness: 0.4, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'architecture', tags: ['캣워크', '점검통로', '브리지'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'acoustic-partition-wall', category: 'architecture', builderKind: 'bulkhead_panel',
    nameKoBase: '방음·방화 구획 벽체', nameEnBase: 'Fire & Acoustic Partition Wall',
    baseW: 4.0, baseD: 0.45, baseH: 3.0, baseWeightKg: 1450,
    primaryHex: '#cbd5e1', secondaryHex: '#475569', accentHex: '#ef4444',
    metalness: 0.35, roughness: 0.56, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'architecture', tags: ['벽체', '방화벽', '구획'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'blast-door-frame', category: 'architecture', builderKind: 'bulkhead_panel',
    nameKoBase: '방폭·수밀 도어 프레임', nameEnBase: 'Watertight Blast Door Frame',
    baseW: 2.2, baseD: 0.55, baseH: 2.6, baseWeightKg: 1180,
    primaryHex: '#475569', secondaryHex: '#f59e0b', accentHex: '#ef4444',
    metalness: 0.68, roughness: 0.42, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'architecture', tags: ['수밀문', '방폭문', '출입구'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'canopy-shelter-bay', category: 'architecture', builderKind: 'crane_gantry',
    nameKoBase: '우천 대비 작업 캐노피', nameEnBase: 'Weatherproof Work Canopy',
    baseW: 5.0, baseD: 6.0, baseH: 3.8, baseWeightKg: 3800,
    primaryHex: '#334155', secondaryHex: '#0284c7', accentHex: '#e2e8f0',
    metalness: 0.58, roughness: 0.44, supportsStacking: false, stackableOnTop: false,
    allowedZones: LAND_BAY, sgwDiscipline: 'architecture', tags: ['캐노피', '쉘터', '작업장'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'raised-floor-deck', category: 'architecture', builderKind: 'steel_block',
    nameKoBase: '전산·제어실 이중마루 데크', nameEnBase: 'Raised Access Floor Deck',
    baseW: 3.6, baseD: 3.6, baseH: 0.45, baseWeightKg: 1200,
    primaryHex: '#64748b', secondaryHex: '#cbd5e1', accentHex: '#38bdf8',
    metalness: 0.48, roughness: 0.45, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'architecture', tags: ['이중마루', '바닥데크', '플로어'],
    variants: STANDARD_6_SIZES,
  },

  // ==================== 8. WORKSPACE & CABIN INTERIOR (66) ====================
  {
    key: 'cad-engineer-desk', category: 'interior', builderKind: 'workstation_desk',
    nameKoBase: '설계 CAD 워크스테이션 데스크', nameEnBase: 'CAD Engineering Workstation',
    baseW: 1.8, baseD: 0.95, baseH: 1.25, baseWeightKg: 145,
    primaryHex: '#334155', secondaryHex: '#e2e8f0', accentHex: '#38bdf8',
    metalness: 0.32, roughness: 0.46, emissiveHex: '#0c4a6e', supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'outfitting', tags: ['책상', '설계', '워크스테이션', '사무실'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'dual-workstation-pod', category: 'interior', builderKind: 'workstation_desk',
    nameKoBase: '2인 협업 엔지니어링 데스크', nameEnBase: 'Dual Collaboration Desk Pod',
    baseW: 2.6, baseD: 1.5, baseH: 1.3, baseWeightKg: 240,
    primaryHex: '#475569', secondaryHex: '#f1f5f9', accentHex: '#10b981',
    metalness: 0.28, roughness: 0.48, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'outfitting', tags: ['협업책상', '사무가구', '실내'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'drawing-review-table', category: 'interior', builderKind: 'meeting_table',
    nameKoBase: '대형 도면 검토 테이블', nameEnBase: 'Large Drawing Review Table',
    baseW: 2.8, baseD: 1.6, baseH: 0.92, baseWeightKg: 210,
    primaryHex: '#cbd5e1', secondaryHex: '#1e293b', accentHex: '#38bdf8',
    metalness: 0.25, roughness: 0.5, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'outfitting', tags: ['도면테이블', '검토대', '회의'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'conference-table-set', category: 'interior', builderKind: 'meeting_table',
    nameKoBase: '프로젝트 회의 테이블 세트', nameEnBase: 'Project Conference Table Set',
    baseW: 3.4, baseD: 1.9, baseH: 0.88, baseWeightKg: 320,
    primaryHex: '#78350f', secondaryHex: '#1e293b', accentHex: '#e2e8f0',
    metalness: 0.18, roughness: 0.55, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'outfitting', tags: ['회의실', '테이블', '협업'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'sgw-server-rack', category: 'interior', builderKind: 'server_rack',
    nameKoBase: '전산실 42U 서버 랙', nameEnBase: 'Data Center 42U Server Rack',
    baseW: 0.95, baseD: 1.15, baseH: 2.15, baseWeightKg: 620,
    primaryHex: '#0f172a', secondaryHex: '#334155', accentHex: '#22d3ee',
    metalness: 0.62, roughness: 0.34, emissiveHex: '#083344', supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'outfitting', tags: ['서버랙', '전산실', '네트워크'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'drawing-plotter-cabinet', category: 'interior', builderKind: 'server_rack',
    nameKoBase: '도면 출력 플로터 캐비닛', nameEnBase: 'Drawing Plotter & Archive Unit',
    baseW: 1.6, baseD: 0.95, baseH: 1.35, baseWeightKg: 260,
    primaryHex: '#e2e8f0', secondaryHex: '#334155', accentHex: '#38bdf8',
    metalness: 0.35, roughness: 0.42, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'outfitting', tags: ['플로터', '도면보관', '사무장비'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'steel-tool-workbench', category: 'interior', builderKind: 'workstation_desk',
    nameKoBase: '정비 공구 작업대 벤치', nameEnBase: 'Heavy Steel Tool Workbench',
    baseW: 2.1, baseD: 0.95, baseH: 1.45, baseWeightKg: 310,
    primaryHex: '#dc2626', secondaryHex: '#334155', accentHex: '#cbd5e1',
    metalness: 0.66, roughness: 0.4, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'outfitting', tags: ['작업대', '공구함', '정비실'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'parts-storage-rack', category: 'interior', builderKind: 'server_rack',
    nameKoBase: '예비품 다단 보관 랙', nameEnBase: 'Spare Parts Shelving Rack',
    baseW: 2.0, baseD: 0.85, baseH: 2.2, baseWeightKg: 480,
    primaryHex: '#475569', secondaryHex: '#f59e0b', accentHex: '#e2e8f0',
    metalness: 0.65, roughness: 0.42, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'outfitting', tags: ['보관랙', '창고', '예비품'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'crew-bunk-unit', category: 'interior', builderKind: 'workstation_desk',
    nameKoBase: '선실 침대·사물함 유닛', nameEnBase: 'Marine Cabin Bunk & Locker',
    baseW: 2.2, baseD: 1.15, baseH: 1.85, baseWeightKg: 280,
    primaryHex: '#e2e8f0', secondaryHex: '#1d4ed8', accentHex: '#94a3b8',
    metalness: 0.22, roughness: 0.62, supportsStacking: false, stackableOnTop: true,
    allowedZones: BAY_DECK, sgwDiscipline: 'outfitting', tags: ['선실', '침대', '거주구'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'galley-stainless-counter', category: 'interior', builderKind: 'workstation_desk',
    nameKoBase: '선박 조리실 스테인리스 카운터', nameEnBase: 'Marine Galley Stainless Counter',
    baseW: 2.4, baseD: 0.9, baseH: 1.1, baseWeightKg: 290,
    primaryHex: '#cbd5e1', secondaryHex: '#64748b', accentHex: '#38bdf8',
    metalness: 0.8, roughness: 0.25, supportsStacking: true, stackableOnTop: true,
    allowedZones: BAY_DECK, sgwDiscipline: 'outfitting', tags: ['조리실', '스테인리스', '선실'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'hologram-briefing-kiosk', category: 'interior', builderKind: 'console_desk',
    nameKoBase: '디지털 브리핑 디스플레이 스탠드', nameEnBase: 'Digital Briefing Display Kiosk',
    baseW: 2.0, baseD: 0.85, baseH: 2.05, baseWeightKg: 190,
    primaryHex: '#0f172a', secondaryHex: '#334155', accentHex: '#38bdf8',
    metalness: 0.52, roughness: 0.3, emissiveHex: '#0c4a6e', supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'outfitting', tags: ['브리핑', '디스플레이', '키오스크'],
    variants: STANDARD_6_SIZES,
  },

  // ==================== 9. SAFETY, FIRE & SCAFFOLDING (66) ====================
  {
    key: 'modular-scaffold-tower', category: 'safety', builderKind: 'scaffold_tower',
    nameKoBase: '시스템 비계 작업 타워', nameEnBase: 'Modular Scaffold Work Tower',
    baseW: 2.2, baseD: 2.6, baseH: 3.6, baseWeightKg: 680,
    primaryHex: '#94a3b8', secondaryHex: '#eab308', accentHex: '#f8fafc',
    metalness: 0.74, roughness: 0.38, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'safety', tags: ['비계', '고소작업', '안전'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'cantilever-scaffold', category: 'safety', builderKind: 'scaffold_tower',
    nameKoBase: '선체 외판 보수 비계', nameEnBase: 'Hull Maintenance Scaffold',
    baseW: 1.8, baseD: 3.8, baseH: 3.4, baseWeightKg: 740,
    primaryHex: '#cbd5e1', secondaryHex: '#f97316', accentHex: '#334155',
    metalness: 0.72, roughness: 0.4, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'safety', tags: ['비계', '외판', '보수'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'safety-guardrail-run', category: 'safety', builderKind: 'safety_barrier',
    nameKoBase: '추락방지 안전 난간 펜스', nameEnBase: 'Fall-Protection Guardrail Fence',
    baseW: 3.0, baseD: 0.45, baseH: 1.2, baseWeightKg: 140,
    primaryHex: '#eab308', secondaryHex: '#1e293b', accentHex: '#f8fafc',
    metalness: 0.62, roughness: 0.42, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'safety', tags: ['난간', '안전펜스', '추락방지'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'jersey-concrete-barrier', category: 'safety', builderKind: 'safety_barrier',
    nameKoBase: '차량 통제 안전 방호벽', nameEnBase: 'Traffic Safety Concrete Barrier',
    baseW: 3.2, baseD: 0.75, baseH: 1.05, baseWeightKg: 2100,
    primaryHex: '#94a3b8', secondaryHex: '#f59e0b', accentHex: '#1e293b',
    metalness: 0.12, roughness: 0.85, supportsStacking: false, stackableOnTop: false,
    allowedZones: LAND_BAY, sgwDiscipline: 'safety', tags: ['방호벽', '차량통제', '안전'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'fire-hydrant-cabinet', category: 'safety', builderKind: 'switchgear_cabinet',
    nameKoBase: '옥외 소화전·호스 캐비닛', nameEnBase: 'Fire Hydrant & Hose Cabinet',
    baseW: 1.2, baseD: 0.7, baseH: 1.85, baseWeightKg: 320,
    primaryHex: '#dc2626', secondaryHex: '#f8fafc', accentHex: '#facc15',
    metalness: 0.5, roughness: 0.36, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'safety', tags: ['소화전', '방화', '소방'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'foam-fire-monitor', category: 'safety', builderKind: 'valve_station',
    nameKoBase: '포말 방수포 소방 모니터', nameEnBase: 'Foam Fire Monitor Station',
    baseW: 1.4, baseD: 1.4, baseH: 2.0, baseWeightKg: 540,
    primaryHex: '#b91c1c', secondaryHex: '#cbd5e1', accentHex: '#facc15',
    metalness: 0.68, roughness: 0.34, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'safety', tags: ['방수포', '소방', '화재대응'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'lifeboat-davit-set', category: 'safety', builderKind: 'vessel_hull',
    nameKoBase: '자유낙하·대빗 구명정 세트', nameEnBase: 'Lifeboat & Davit Assembly',
    baseW: 2.6, baseD: 5.8, baseH: 2.4, baseWeightKg: 4200,
    primaryHex: '#ea580c', secondaryHex: '#f8fafc', accentHex: '#facc15',
    metalness: 0.28, roughness: 0.38, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'safety', tags: ['구명정', '대빗', '인명안전'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'liferaft-canister-rack', category: 'safety', builderKind: 'pressure_tank',
    nameKoBase: '팽창식 구명뗏목 랙', nameEnBase: 'Inflatable Liferaft Canister Rack',
    baseW: 1.5, baseD: 2.0, baseH: 1.4, baseWeightKg: 420,
    primaryHex: '#f8fafc', secondaryHex: '#ea580c', accentHex: '#334155',
    metalness: 0.25, roughness: 0.42, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'safety', tags: ['구명뗏목', '안전장비', '갑판'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'emergency-eyewash-shower', category: 'safety', builderKind: 'valve_station',
    nameKoBase: '비상 세안·샤워 스테이션', nameEnBase: 'Emergency Eyewash & Shower',
    baseW: 1.1, baseD: 1.1, baseH: 2.35, baseWeightKg: 185,
    primaryHex: '#16a34a', secondaryHex: '#facc15', accentHex: '#e2e8f0',
    metalness: 0.58, roughness: 0.35, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'safety', tags: ['비상샤워', '세안기', '안전'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'gas-cylinder-cage', category: 'safety', builderKind: 'scaffold_tower',
    nameKoBase: '용접 고압가스 봄베 케이지', nameEnBase: 'Welding Gas Cylinder Cage',
    baseW: 1.6, baseD: 1.6, baseH: 2.1, baseWeightKg: 640,
    primaryHex: '#0f766e', secondaryHex: '#facc15', accentHex: '#ef4444',
    metalness: 0.68, roughness: 0.4, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'safety', tags: ['가스케이지', '용접', '위험물'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'spill-containment-bund', category: 'safety', builderKind: 'safety_barrier',
    nameKoBase: '오일 방유제·흡착 키트 스테이션', nameEnBase: 'Oil Spill Containment Station',
    baseW: 2.2, baseD: 1.8, baseH: 1.15, baseWeightKg: 340,
    primaryHex: '#facc15', secondaryHex: '#1e293b', accentHex: '#ef4444',
    metalness: 0.22, roughness: 0.55, supportsStacking: true, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'safety', tags: ['방유제', '환경안전', '방재'],
    variants: STANDARD_6_SIZES,
  },

  // ==================== 10. SITE SCENERY & WAYFINDING (66) ====================
  {
    key: 'floodlight-mast-tower', category: 'scenery', builderKind: 'site_scenery',
    nameKoBase: '야간 작업 투광 조명 타워', nameEnBase: 'Yard Floodlight Mast Tower',
    baseW: 1.3, baseD: 1.3, baseH: 5.4, baseWeightKg: 780,
    primaryHex: '#475569', secondaryHex: '#e2e8f0', accentHex: '#fef08a',
    metalness: 0.68, roughness: 0.36, emissiveHex: '#713f12', supportsStacking: false, stackableOnTop: false,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'architecture', tags: ['조명탑', '투광기', '야간작업'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'wayfinding-sign-totem', category: 'scenery', builderKind: 'site_scenery',
    nameKoBase: '구역 안내 사인 토템', nameEnBase: 'Zone Wayfinding Sign Totem',
    baseW: 1.2, baseD: 0.5, baseH: 2.6, baseWeightKg: 240,
    primaryHex: '#0f172a', secondaryHex: '#38bdf8', accentHex: '#f8fafc',
    metalness: 0.45, roughness: 0.36, emissiveHex: '#082f49', supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'architecture', tags: ['표지판', '안내사인', '동선'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'safety-info-board', category: 'scenery', builderKind: 'site_scenery',
    nameKoBase: '무재해 현황·안전 게시판', nameEnBase: 'Safety Status Bulletin Board',
    baseW: 2.6, baseD: 0.6, baseH: 2.3, baseWeightKg: 310,
    primaryHex: '#15803d', secondaryHex: '#f8fafc', accentHex: '#facc15',
    metalness: 0.4, roughness: 0.42, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY, sgwDiscipline: 'safety', tags: ['게시판', '안전현황', '현장'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'solar-canopy-bench', category: 'scenery', builderKind: 'site_scenery',
    nameKoBase: '태양광 휴게 쉼터 벤치', nameEnBase: 'Solar Rest Canopy & Bench',
    baseW: 2.6, baseD: 1.5, baseH: 2.4, baseWeightKg: 420,
    primaryHex: '#1e3a8a', secondaryHex: '#94a3b8', accentHex: '#38bdf8',
    metalness: 0.52, roughness: 0.38, supportsStacking: false, stackableOnTop: false,
    allowedZones: LAND_BAY, sgwDiscipline: 'architecture', tags: ['쉼터', '벤치', '태양광'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'coastal-planter-box', category: 'scenery', builderKind: 'site_scenery',
    nameKoBase: '해안 조경 플랜터 수목', nameEnBase: 'Coastal Planter & Tree Box',
    baseW: 1.8, baseD: 1.8, baseH: 2.6, baseWeightKg: 680,
    primaryHex: '#475569', secondaryHex: '#15803d', accentHex: '#86efac',
    metalness: 0.14, roughness: 0.82, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY, sgwDiscipline: 'architecture', tags: ['조경', '화단', '나무'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'weather-anemometer-mast', category: 'scenery', builderKind: 'site_scenery',
    nameKoBase: '풍향·풍속 기상 관측 마스트', nameEnBase: 'Wind & Weather Sensor Mast',
    baseW: 1.0, baseD: 1.0, baseH: 4.4, baseWeightKg: 280,
    primaryHex: '#cbd5e1', secondaryHex: '#ef4444', accentHex: '#38bdf8',
    metalness: 0.72, roughness: 0.34, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'architecture', tags: ['기상관측', '풍속계', '센서'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'radar-comms-mast', category: 'scenery', builderKind: 'site_scenery',
    nameKoBase: '항만 통신·레이더 안테나 마스트', nameEnBase: 'Harbor Radar & Comms Mast',
    baseW: 1.6, baseD: 1.6, baseH: 4.8, baseWeightKg: 590,
    primaryHex: '#e2e8f0', secondaryHex: '#334155', accentHex: '#f97316',
    metalness: 0.64, roughness: 0.36, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY_DECK, sgwDiscipline: 'electrical', tags: ['레이더', '통신', '안테나'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'ev-shuttle-charger', category: 'scenery', builderKind: 'site_scenery',
    nameKoBase: '현장 전기차 충전 스테이션', nameEnBase: 'Yard EV Charging Station',
    baseW: 1.2, baseD: 0.85, baseH: 2.1, baseWeightKg: 290,
    primaryHex: '#0284c7', secondaryHex: '#f8fafc', accentHex: '#22c55e',
    metalness: 0.45, roughness: 0.35, emissiveHex: '#052e16', supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY, sgwDiscipline: 'electrical', tags: ['충전기', '전기차', '친환경'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'waste-sorting-bay', category: 'scenery', builderKind: 'cargo_container',
    nameKoBase: '산업 폐기물 분리수거 함', nameEnBase: 'Industrial Waste Sorting Bay',
    baseW: 2.6, baseD: 1.4, baseH: 1.6, baseWeightKg: 490,
    primaryHex: '#15803d', secondaryHex: '#334155', accentHex: '#facc15',
    metalness: 0.5, roughness: 0.5, supportsStacking: false, stackableOnTop: true,
    allowedZones: LAND_BAY, sgwDiscipline: 'safety', tags: ['분리수거', '환경', '현장정리'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'security-gate-arm', category: 'scenery', builderKind: 'safety_barrier',
    nameKoBase: '출입 통제 자동 차단기', nameEnBase: 'Automated Access Barrier Gate',
    baseW: 3.8, baseD: 0.7, baseH: 1.35, baseWeightKg: 220,
    primaryHex: '#f59e0b', secondaryHex: '#f8fafc', accentHex: '#ef4444',
    metalness: 0.55, roughness: 0.4, supportsStacking: false, stackableOnTop: false,
    allowedZones: LAND_BAY, sgwDiscipline: 'safety', tags: ['차단기', '보안게이트', '출입통제'],
    variants: STANDARD_6_SIZES,
  },
  {
    key: 'navigation-buoy-beacon', category: 'scenery', builderKind: 'bollard_fender',
    nameKoBase: '항로 표지 등부표 모듈', nameEnBase: 'Navigation Channel Buoy Beacon',
    baseW: 1.8, baseD: 1.8, baseH: 3.1, baseWeightKg: 1150,
    primaryHex: '#16a34a', secondaryHex: '#dc2626', accentHex: '#fef08a',
    metalness: 0.45, roughness: 0.42, emissiveHex: '#713f12', supportsStacking: false, stackableOnTop: false,
    allowedZones: WATER_BAY, sgwDiscipline: 'logistics', tags: ['부표', '항로표지', '해상안전'],
    variants: STANDARD_6_SIZES,
  },
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function buildSpatialAssetCatalog(): readonly SpatialAssetSpec[] {
  const prefixByCategory = new Map<SpatialAssetCategoryId, string>();
  for (const cat of SPATIAL_ASSET_CATEGORIES) {
    prefixByCategory.set(cat.id, cat.prefix);
  }
  const catCounters = new Map<SpatialAssetCategoryId, number>();
  const out: SpatialAssetSpec[] = [];

  for (const family of ASSET_FAMILIES) {
    const prefix = prefixByCategory.get(family.category) ?? 'AST';
    family.variants.forEach((variant, variantIndex) => {
      const nextNum = (catCounters.get(family.category) ?? 0) + 1;
      catCounters.set(family.category, nextNum);
      const code = `${prefix}-${String(nextNum).padStart(2, '0')}`;
      const id = `${family.category}-${family.key}-${variant.slug}`;

      out.push({
        id,
        code,
        category: family.category,
        nameKo: `${family.nameKoBase} (${variant.ko})`,
        nameEn: `${family.nameEnBase} - ${variant.en}`,
        widthM: Math.max(0.4, round2(family.baseW * variant.scaleW)),
        depthM: Math.max(0.4, round2(family.baseD * variant.scaleD)),
        heightM: Math.max(0.35, round2(family.baseH * variant.scaleH)),
        weightKg: Math.max(15, Math.round(family.baseWeightKg * variant.weightMul)),
        builderKind: family.builderKind,
        variantIndex,
        primaryHex: variant.primaryHex ?? family.primaryHex,
        secondaryHex: family.secondaryHex,
        accentHex: variant.accentHex ?? family.accentHex,
        metalness: family.metalness,
        roughness: family.roughness,
        emissiveHex: family.emissiveHex,
        supportsStacking: family.supportsStacking,
        stackableOnTop: family.stackableOnTop,
        allowedZones: family.allowedZones,
        sgwDiscipline: family.sgwDiscipline,
        tags: [...family.tags, variant.ko, variant.en.toLowerCase(), code.toLowerCase()],
      });
    });
  }

  return out;
}

export const SPATIAL_ASSET_CATALOG: readonly SpatialAssetSpec[] = buildSpatialAssetCatalog();

const ASSET_BY_ID = new Map<string, SpatialAssetSpec>();
for (const spec of SPATIAL_ASSET_CATALOG) {
  ASSET_BY_ID.set(spec.id, spec);
}

export function getSpatialAssetById(id: string): SpatialAssetSpec | null {
  return ASSET_BY_ID.get(id) ?? null;
}

export function getSpatialAssetCategoryCounts(): Record<SpatialAssetCategoryId, number> {
  const counts: Record<SpatialAssetCategoryId, number> = {
    vessels: 0,
    'hull-steel': 0,
    piping: 0,
    electrical: 0,
    machinery: 0,
    'harbor-yard': 0,
    architecture: 0,
    interior: 0,
    safety: 0,
    scenery: 0,
  };
  for (const spec of SPATIAL_ASSET_CATALOG) {
    counts[spec.category] += 1;
  }
  return counts;
}

export interface SpatialAssetSearchParams {
  category?: SpatialAssetCategoryId | 'all';
  query?: string;
  zone?: SpatialZoneKind;
  stackableOnly?: boolean;
}

export function searchSpatialAssets(params: SpatialAssetSearchParams = {}): SpatialAssetSpec[] {
  const category = params.category ?? 'all';
  const rawQuery = (params.query ?? '').trim().toLowerCase();
  const tokens = rawQuery.length > 0 ? rawQuery.split(/\s+/).filter(Boolean) : [];
  const zone = params.zone;
  const stackableOnly = params.stackableOnly === true;

  return SPATIAL_ASSET_CATALOG.filter((asset) => {
    if (category !== 'all' && asset.category !== category) return false;
    if (zone && !asset.allowedZones.includes(zone)) return false;
    if (stackableOnly && !asset.supportsStacking) return false;
    if (tokens.length === 0) return true;
    const haystack = `${asset.code} ${asset.nameKo} ${asset.nameEn} ${asset.tags.join(' ')}`.toLowerCase();
    return tokens.every((t) => haystack.includes(t));
  });
}
