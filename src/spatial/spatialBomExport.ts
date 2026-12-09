/**
 * Spatial Installation BOM Aggregation, CSV Export, and Validated JSON Import/Export.
 * Pure TS — zero DOM/Three.js dependencies so it runs directly in node:test.
 */

import {
  normalizeYawDeg,
  type BayDimensions,
  type PlacedSpatialAsset,
  type SpatialWorkspaceId,
} from '../core/spatialPhysics3D';
import {
  getSpatialAssetById,
  SPATIAL_ASSET_CATEGORIES,
  type SpatialAssetCategoryId,
} from './spatialAssetCatalog';

export interface SpatialBomRow {
  assetId: string;
  code: string;
  category: SpatialAssetCategoryId;
  categoryLabelKo: string;
  nameKo: string;
  nameEn: string;
  dimensionsText: string;
  unitWeightKg: number;
  quantity: number;
  totalWeightKg: number;
  linkedCodes: string[];
}

export interface SpatialBomSummary {
  totalItems: number;
  uniqueAssetTypes: number;
  totalWeightKg: number;
  totalFootprintAreaM2: number;
  rows: SpatialBomRow[];
}

const CATEGORY_LABEL_MAP = new Map<SpatialAssetCategoryId, string>(
  SPATIAL_ASSET_CATEGORIES.map((c) => [c.id, c.labelKo]),
);

export function computeSpatialBom(
  items: readonly PlacedSpatialAsset[],
  spaceId?: SpatialWorkspaceId,
): SpatialBomSummary {
  const filtered = spaceId ? items.filter((i) => i.spaceId === spaceId) : items;
  const grouped = new Map<string, SpatialBomRow>();
  let totalItems = 0;
  let totalWeightKg = 0;
  let totalFootprintAreaM2 = 0;

  for (const item of filtered) {
    const spec = getSpatialAssetById(item.assetId);
    if (!spec) continue;
    totalItems += 1;
    totalWeightKg += spec.weightKg;
    totalFootprintAreaM2 += spec.widthM * spec.depthM;

    const existing = grouped.get(spec.id);
    if (existing) {
      existing.quantity += 1;
      existing.totalWeightKg += spec.weightKg;
      if (item.linkedItem?.code && !existing.linkedCodes.includes(item.linkedItem.code)) {
        existing.linkedCodes.push(item.linkedItem.code);
      }
    } else {
      grouped.set(spec.id, {
        assetId: spec.id,
        code: spec.code,
        category: spec.category,
        categoryLabelKo: CATEGORY_LABEL_MAP.get(spec.category) ?? spec.category,
        nameKo: spec.nameKo,
        nameEn: spec.nameEn,
        dimensionsText: `${spec.widthM.toFixed(2)}×${spec.depthM.toFixed(2)}×${spec.heightM.toFixed(2)}m`,
        unitWeightKg: spec.weightKg,
        quantity: 1,
        totalWeightKg: spec.weightKg,
        linkedCodes: item.linkedItem?.code ? [item.linkedItem.code] : [],
      });
    }
  }

  const rows = Array.from(grouped.values()).sort((a, b) => a.code.localeCompare(b.code));
  return {
    totalItems,
    uniqueAssetTypes: rows.length,
    totalWeightKg,
    totalFootprintAreaM2: Math.round(totalFootprintAreaM2 * 100) / 100,
    rows,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  // Mitigate spreadsheet formula injection
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Generates an Excel-friendly UTF-8 BOM CSV string for the current installation BOM.
 */
export function buildSpatialBomCsv(
  summary: SpatialBomSummary,
  meta: { projectId: string; spaceId: string },
): string {
  const header = [
    '프로젝트',
    '설치공간',
    '자산코드',
    '카테고리',
    '설비명(국문)',
    '설비명(영문)',
    '규격(W×D×H)',
    '수량',
    '단중(kg)',
    '총중량(kg)',
    '연결 SGW 항목',
  ];
  const lines = [header.map(escapeCsvCell).join(',')];

  for (const row of summary.rows) {
    lines.push(
      [
        meta.projectId,
        meta.spaceId,
        row.code,
        row.categoryLabelKo,
        row.nameKo,
        row.nameEn,
        row.dimensionsText,
        row.quantity,
        row.unitWeightKg,
        row.totalWeightKg,
        row.linkedCodes.join(' / '),
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }

  lines.push(
    [
      meta.projectId,
      meta.spaceId,
      'TOTAL',
      '합계',
      `총 ${summary.uniqueAssetTypes}종`,
      '',
      `${summary.totalFootprintAreaM2.toFixed(1)}m2`,
      summary.totalItems,
      '',
      summary.totalWeightKg,
      '',
    ]
      .map(escapeCsvCell)
      .join(','),
  );

  return `\uFEFF${lines.join('\r\n')}`;
}

export interface SpatialLayoutExportPayload {
  schema: 'metasgw.spatialLayout.v1';
  projectId: string;
  spaceId: SpatialWorkspaceId;
  exportedAt: string;
  bayDims?: BayDimensions;
  items: PlacedSpatialAsset[];
}

export function serializeSpatialLayoutJson(payload: Omit<SpatialLayoutExportPayload, 'schema'>): string {
  const doc: SpatialLayoutExportPayload = {
    schema: 'metasgw.spatialLayout.v1',
    ...payload,
  };
  return JSON.stringify(doc, null, 2);
}

const SAFE_ID_RE = /^[A-Za-z0-9._:-]{1,96}$/;

export function parseSpatialLayoutJson(
  rawJson: string,
  targetSpaceId: SpatialWorkspaceId,
): { ok: true; items: PlacedSpatialAsset[]; bayDims?: BayDimensions } | { ok: false; reasonKo: string } {
  if (typeof rawJson !== 'string' || rawJson.trim().length === 0) {
    return { ok: false, reasonKo: 'JSON 데이터가 비어 있습니다.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, reasonKo: '유효한 JSON 형식이 아닙니다.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reasonKo: '레이아웃 객체 구조가 올바르지 않습니다.' };
  }

  const rec = parsed as Record<string, unknown>;
  if (!Array.isArray(rec.items)) {
    return { ok: false, reasonKo: 'items 배열이 누락되었습니다.' };
  }

  const items: PlacedSpatialAsset[] = [];
  const seenIds = new Set<string>();

  for (const entry of rec.items.slice(0, 500)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const r = entry as Record<string, unknown>;
    const instanceId = typeof r.instanceId === 'string' ? r.instanceId.trim() : '';
    const assetId = typeof r.assetId === 'string' ? r.assetId.trim() : '';
    if (!instanceId || !SAFE_ID_RE.test(instanceId) || seenIds.has(instanceId)) continue;
    if (!assetId || !getSpatialAssetById(assetId)) continue;
    if (
      typeof r.x !== 'number' || !Number.isFinite(r.x) ||
      typeof r.y !== 'number' || !Number.isFinite(r.y) ||
      typeof r.z !== 'number' || !Number.isFinite(r.z)
    ) {
      continue;
    }

    seenIds.add(instanceId);
    const yawDeg = typeof r.yawDeg === 'number' && Number.isFinite(r.yawDeg) ? normalizeYawDeg(r.yawDeg) : 0;
    const customLabel =
      typeof r.customLabel === 'string'
        ? r.customLabel.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 48)
        : undefined;

    let linkedItem: PlacedSpatialAsset['linkedItem'] = null;
    if (r.linkedItem && typeof r.linkedItem === 'object' && !Array.isArray(r.linkedItem)) {
      const li = r.linkedItem as Record<string, unknown>;
      if (typeof li.code === 'string' && li.code.trim() && typeof li.title === 'string') {
        linkedItem = {
          moduleId: typeof li.moduleId === 'string' ? li.moduleId.trim().slice(0, 24) : 'sedms',
          category: typeof li.category === 'string' ? li.category.trim().slice(0, 24) : 'drawing',
          code: li.code.trim().slice(0, 40),
          title: li.title.trim().slice(0, 100),
          deepLinkUrl:
            typeof li.deepLinkUrl === 'string' && (li.deepLinkUrl.startsWith('/') || li.deepLinkUrl.startsWith('https://'))
              ? li.deepLinkUrl.trim().slice(0, 300)
              : null,
        };
      }
    }

    items.push({
      instanceId,
      assetId,
      spaceId: targetSpaceId,
      x: Math.round(r.x * 1000) / 1000,
      y: Math.round(r.y * 1000) / 1000,
      z: Math.round(r.z * 1000) / 1000,
      yawDeg,
      ...(customLabel ? { customLabel } : {}),
      ...(linkedItem ? { linkedItem } : {}),
    });
  }

  let bayDims: BayDimensions | undefined;
  if (rec.bayDims && typeof rec.bayDims === 'object' && !Array.isArray(rec.bayDims)) {
    const bd = rec.bayDims as Record<string, unknown>;
    if (
      typeof bd.widthM === 'number' && bd.widthM >= 16 && bd.widthM <= 64 &&
      typeof bd.depthM === 'number' && bd.depthM >= 12 && bd.depthM <= 48 &&
      typeof bd.heightM === 'number' && bd.heightM >= 8 && bd.heightM <= 24
    ) {
      bayDims = { widthM: bd.widthM, depthM: bd.depthM, heightM: bd.heightM };
    }
  }

  return { ok: true, items, bayDims };
}
