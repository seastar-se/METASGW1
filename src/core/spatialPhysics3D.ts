/**
 * Strict 3D Rigid-Body Non-Clipping Physics Engine (Pure TS — zero Three.js / DOM).
 *
 * Enforces real physical solidity across all 3 installation modeling workspaces:
 *   1. `harbor-quay` — North Quay + West/East Piers
 *   2. `modeling-bay` — Dedicated configurable 3D installation modeling dock bay
 *   3. `project-vessel:<projectId>` — Boarded project vessel deck
 *
 * Guarantees:
 *   - 2D rotated OBB Separating Axis Theorem (SAT) + Minimum Translation Vector (MTV)
 *   - 3D Y-axis non-overlap + verified top-surface stacking (`supportsStacking` / `stackableOnTop`)
 *   - Gravity settling solver when underlying supports are moved or deleted
 *   - Workspace wall/boundary/water-zone enforcement (land-only assets cannot be placed in sea)
 *   - Circle-vs-OBB avatar & colleague movement sliding (no clipping through placed equipment)
 *   - 3D Ray-vs-OBB camera pullback clamp (camera never clips inside placed equipment or bay walls)
 *   - Dynamic 2D NavMesh obstacle projection for click-to-walk detours around placed equipment
 */

import { getSpatialAssetById, type SpatialAssetSpec, type SpatialZoneKind } from '../spatial/spatialAssetCatalog';
import { QUAY_OBSTACLES, sampleQuaySurfaceHeight, type ObstacleBox2D } from './navMeshEngine';

export type SpatialWorkspaceId = 'harbor-quay' | 'modeling-bay' | `project-vessel:${string}`;

export interface BayDimensions {
  widthM: number;
  depthM: number;
  heightM: number;
}

export const MODELING_BAY_CENTER_X = 0;
export const MODELING_BAY_CENTER_Z = -136;
export const MODELING_BAY_FLOOR_Y = 1.61;

export const MODELING_BAY_PRESETS: readonly { id: string; labelKo: string; dims: BayDimensions }[] = [
  { id: 'compact', labelKo: '소형 도크 (24×18m)', dims: { widthM: 24, depthM: 18, heightM: 11 } },
  { id: 'standard', labelKo: '표준 도크 (36×24m)', dims: { widthM: 36, depthM: 24, heightM: 13 } },
  { id: 'large', labelKo: '대형 도크 (48×32m)', dims: { widthM: 48, depthM: 32, heightM: 16 } },
];

export interface SpatialLinkedItemRef {
  moduleId: string;
  category: string;
  code: string;
  title: string;
  deepLinkUrl: string | null;
}

export interface PlacedSpatialAsset {
  instanceId: string;
  assetId: string;
  spaceId: SpatialWorkspaceId;
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  customLabel?: string;
  linkedItem?: SpatialLinkedItemRef | null;
}

export interface RigidBodyBox3D {
  id: string;
  label?: string;
  cx: number;
  cz: number;
  minY: number;
  maxY: number;
  halfW: number;
  halfD: number;
  yawRad: number;
  supportsStacking: boolean;
  kind: 'placed' | 'static-building' | 'bay-wall' | 'vessel-structure';
}

export interface WorkspaceBoundsSpec {
  spaceId: SpatialWorkspaceId;
  zone: SpatialZoneKind;
  floorY: number;
  /** Rectangular bounds for modeling-bay or project-vessel; null uses harbor quay land polygon */
  rectBounds?: {
    centerX: number;
    centerZ: number;
    halfW: number;
    halfD: number;
    maxY: number;
  };
}

export interface PlacementValidationResult {
  ok: boolean;
  position: { x: number; y: number; z: number };
  yawDeg: number;
  collidedWithIds: string[];
  reasonKo: string;
  supportedById: string | null;
}

export interface Vec2D {
  x: number;
  z: number;
}

export interface Vec3D {
  x: number;
  y: number;
  z: number;
}

const Y_EPS = 0.02;
const CLEARANCE_EPS = 0.03;

export function normalizeYawDeg(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  const m = ((deg % 360) + 360) % 360;
  return Math.round(m * 100) / 100;
}

export function snapValueToGrid(value: number, gridMeters: number): number {
  if (!Number.isFinite(gridMeters) || gridMeters <= 0) return Math.round(value * 100) / 100;
  return Math.round(value / gridMeters) * gridMeters;
}

/**
 * Builds world-space OBB corners on the XZ plane for a 3D rigid body box.
 */
export function getRigidBoxCornersXZ(box: Pick<RigidBodyBox3D, 'cx' | 'cz' | 'halfW' | 'halfD' | 'yawRad'>): Vec2D[] {
  const cos = Math.cos(box.yawRad);
  const sin = Math.sin(box.yawRad);
  // Three.js rotation.y: local +X => (cos, -sin), local +Z => (sin, cos)
  const wx = cos * box.halfW;
  const wz = -sin * box.halfW;
  const dx = sin * box.halfD;
  const dz = cos * box.halfD;

  return [
    { x: box.cx + wx + dx, z: box.cz + wz + dz },
    { x: box.cx - wx + dx, z: box.cz - wz + dz },
    { x: box.cx - wx - dx, z: box.cz - wz - dz },
    { x: box.cx + wx - dx, z: box.cz + wz - dz },
  ];
}

function getObbAxes(yawRad: number): [Vec2D, Vec2D] {
  const cos = Math.cos(yawRad);
  const sin = Math.sin(yawRad);
  return [
    { x: cos, z: -sin },
    { x: sin, z: cos },
  ];
}

function projectCorners(corners: readonly Vec2D[], axis: Vec2D): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < corners.length; i += 1) {
    const p = corners[i].x * axis.x + corners[i].z * axis.z;
    if (p < min) min = p;
    if (p > max) max = p;
  }
  return { min, max };
}

/**
 * 2D Separating Axis Theorem (SAT) overlap test with Minimum Translation Vector (MTV).
 * Returns `null` if separated; otherwise returns the minimal pushout vector to separate `a` from `b`.
 */
export function testObbOverlapXZWithMtv(
  a: Pick<RigidBodyBox3D, 'cx' | 'cz' | 'halfW' | 'halfD' | 'yawRad'>,
  b: Pick<RigidBodyBox3D, 'cx' | 'cz' | 'halfW' | 'halfD' | 'yawRad'>,
  clearance = 0,
): { overlap: number; mtvX: number; mtvZ: number } | null {
  const cornersA = getRigidBoxCornersXZ(a);
  const cornersB = getRigidBoxCornersXZ(b);
  const axesA = getObbAxes(a.yawRad);
  const axesB = getObbAxes(b.yawRad);
  const axes = [axesA[0], axesA[1], axesB[0], axesB[1]];

  let minOverlap = Infinity;
  let bestAxis: Vec2D = { x: 1, z: 0 };

  for (let i = 0; i < axes.length; i += 1) {
    const axis = axes[i];
    const pa = projectCorners(cornersA, axis);
    const pb = projectCorners(cornersB, axis);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min) + clearance;
    if (overlap <= 0) {
      return null;
    }
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = axis;
    }
  }

  const dx = a.cx - b.cx;
  const dz = a.cz - b.cz;
  const sign = dx * bestAxis.x + dz * bestAxis.z >= 0 ? 1 : -1;
  return {
    overlap: minOverlap,
    mtvX: bestAxis.x * minOverlap * sign,
    mtvZ: bestAxis.z * minOverlap * sign,
  };
}

/**
 * Full 3D rigid-body intersection test (XZ rotated OBB SAT + vertical Y interval overlap).
 */
export function rigidBoxesIntersect3D(
  a: RigidBodyBox3D,
  b: RigidBodyBox3D,
  clearanceXZ = CLEARANCE_EPS,
): boolean {
  if (a.maxY <= b.minY + Y_EPS || a.minY >= b.maxY - Y_EPS) {
    return false;
  }
  return testObbOverlapXZWithMtv(a, b, clearanceXZ) !== null;
}

/**
 * Converts a placed asset + catalog spec into its exact 3D rigid body bounding box.
 */
export function placedAssetToRigidBox(
  item: PlacedSpatialAsset,
  specOverride?: SpatialAssetSpec | null,
): RigidBodyBox3D | null {
  const spec = specOverride ?? getSpatialAssetById(item.assetId);
  if (!spec) return null;
  return {
    id: item.instanceId,
    label: item.customLabel || spec.nameKo,
    cx: item.x,
    cz: item.z,
    minY: item.y,
    maxY: item.y + spec.heightM,
    halfW: spec.widthM * 0.5,
    halfD: spec.depthM * 0.5,
    yawRad: (normalizeYawDeg(item.yawDeg) * Math.PI) / 180,
    supportsStacking: spec.supportsStacking,
    kind: 'placed',
  };
}

/**
 * Converts 2D static obstacle AABBs (portals, hub buildings, cranes) into full-height 3D rigid boxes.
 */
export function buildStaticHarborRigidBoxes(
  extraStaticBoxes: readonly ObstacleBox2D[] = [],
  floorY = sampleQuaySurfaceHeight(0, 0),
): RigidBodyBox3D[] {
  const all = [...QUAY_OBSTACLES, ...extraStaticBoxes];
  return all.map((ob) => ({
    id: ob.id,
    label: ob.id,
    cx: (ob.minX + ob.maxX) * 0.5,
    cz: (ob.minZ + ob.maxZ) * 0.5,
    minY: floorY,
    maxY: floorY + 14.0,
    halfW: (ob.maxX - ob.minX) * 0.5,
    halfD: (ob.maxZ - ob.minZ) * 0.5,
    yawRad: 0,
    supportsStacking: false,
    kind: 'static-building',
  }));
}

/**
 * Builds the 4 solid perimeter wall colliders of the dedicated 3D Modeling Bay so neither
 * placed objects, avatars, nor the camera can clip outside the bay walls.
 */
export function buildModelingBayWallBoxes(dims: BayDimensions): RigidBodyBox3D[] {
  const wallT = 0.6;
  const hw = dims.widthM * 0.5;
  const hd = dims.depthM * 0.5;
  const minY = MODELING_BAY_FLOOR_Y;
  const maxY = MODELING_BAY_FLOOR_Y + dims.heightM;

  return [
    {
      id: 'bay_wall_north',
      label: '모델링 도크 북측 벽체',
      cx: MODELING_BAY_CENTER_X,
      cz: MODELING_BAY_CENTER_Z - hd - wallT * 0.5,
      minY,
      maxY,
      halfW: hw + wallT,
      halfD: wallT * 0.5,
      yawRad: 0,
      supportsStacking: false,
      kind: 'bay-wall',
    },
    {
      id: 'bay_wall_south',
      label: '모델링 도크 남측 벽체',
      cx: MODELING_BAY_CENTER_X,
      cz: MODELING_BAY_CENTER_Z + hd + wallT * 0.5,
      minY,
      maxY,
      halfW: hw + wallT,
      halfD: wallT * 0.5,
      yawRad: 0,
      supportsStacking: false,
      kind: 'bay-wall',
    },
    {
      id: 'bay_wall_west',
      label: '모델링 도크 서측 벽체',
      cx: MODELING_BAY_CENTER_X - hw - wallT * 0.5,
      cz: MODELING_BAY_CENTER_Z,
      minY,
      maxY,
      halfW: wallT * 0.5,
      halfD: hd + wallT,
      yawRad: 0,
      supportsStacking: false,
      kind: 'bay-wall',
    },
    {
      id: 'bay_wall_east',
      label: '모델링 도크 동측 벽체',
      cx: MODELING_BAY_CENTER_X + hw + wallT * 0.5,
      cz: MODELING_BAY_CENTER_Z,
      minY,
      maxY,
      halfW: wallT * 0.5,
      halfD: hd + wallT,
      yawRad: 0,
      supportsStacking: false,
      kind: 'bay-wall',
    },
  ];
}

export function createWorkspaceBoundsSpec(
  spaceId: SpatialWorkspaceId,
  options?: {
    bayDims?: BayDimensions;
    vesselDeck?: { centerX: number; centerZ: number; halfW: number; halfD: number; floorY: number };
  },
): WorkspaceBoundsSpec {
  if (spaceId === 'modeling-bay') {
    const dims = options?.bayDims ?? MODELING_BAY_PRESETS[1].dims;
    return {
      spaceId,
      zone: 'bay',
      floorY: MODELING_BAY_FLOOR_Y,
      rectBounds: {
        centerX: MODELING_BAY_CENTER_X,
        centerZ: MODELING_BAY_CENTER_Z,
        halfW: dims.widthM * 0.5 - 0.15,
        halfD: dims.depthM * 0.5 - 0.15,
        maxY: MODELING_BAY_FLOOR_Y + dims.heightM - 0.5,
      },
    };
  }
  if (spaceId.startsWith('project-vessel:')) {
    const deck = options?.vesselDeck ?? {
      centerX: 0,
      centerZ: 18,
      halfW: 11,
      halfD: 4.4,
      floorY: 3.1,
    };
    return {
      spaceId,
      zone: 'deck',
      floorY: deck.floorY,
      rectBounds: {
        centerX: deck.centerX,
        centerZ: deck.centerZ,
        halfW: deck.halfW,
        halfD: deck.halfD,
        maxY: deck.floorY + 14.0,
      },
    };
  }
  return {
    spaceId: 'harbor-quay',
    zone: 'land',
    floorY: sampleQuaySurfaceHeight(0, 0),
  };
}

function isPointOnHarborLand(x: number, z: number): boolean {
  const onNorthQuay = x >= -91.5 && x <= 91.5 && z >= -46.5 && z <= -3.2;
  const onWestPier = x >= -91.5 && x <= -76.2 && z >= -3.5 && z <= 35.5;
  const onEastPier = x >= 76.2 && x <= 91.5 && z >= -3.5 && z <= 35.5;
  return onNorthQuay || onWestPier || onEastPier;
}

function isPointInHarborWater(x: number, z: number): boolean {
  return !isPointOnHarborLand(x, z) && x >= -140 && x <= 140 && z >= -1.0 && z <= 125;
}

function isFootprintInsideWorkspace(
  corners: readonly Vec2D[],
  spec: SpatialAssetSpec,
  space: WorkspaceBoundsSpec,
): { ok: boolean; reasonKo: string } {
  if (space.rectBounds) {
    const rb = space.rectBounds;
    const minX = rb.centerX - rb.halfW;
    const maxX = rb.centerX + rb.halfW;
    const minZ = rb.centerZ - rb.halfD;
    const maxZ = rb.centerZ + rb.halfD;
    for (const c of corners) {
      if (c.x < minX || c.x > maxX || c.z < minZ || c.z > maxZ) {
        return {
          ok: false,
          reasonKo:
            space.zone === 'bay'
              ? '모델링 도크 벽체 경계 밖에는 배치할 수 없습니다.'
              : '선박 갑판 안전 경계 밖에는 배치할 수 없습니다.',
        };
      }
    }
    return { ok: true, reasonKo: '' };
  }

  // Harbor quay workspace: enforce land vs water zone physically
  const allowsLand = spec.allowedZones.includes('land');
  const allowsWater = spec.allowedZones.includes('water');

  let allLand = true;
  let allWater = true;
  for (const c of corners) {
    if (!isPointOnHarborLand(c.x, c.z)) allLand = false;
    if (!isPointInHarborWater(c.x, c.z)) allWater = false;
  }

  if (allLand && allowsLand) {
    return { ok: true, reasonKo: '' };
  }
  if (allWater && allowsWater) {
    return { ok: true, reasonKo: '' };
  }
  if (!allowsWater && !allLand) {
    return { ok: false, reasonKo: '육상 설비는 해수면 또는 안벽 경계 밖에 배치할 수 없습니다.' };
  }
  if (allowsWater && !allowsLand && !allWater) {
    return { ok: false, reasonKo: '해상 선박·부표 자산은 안벽 육지 위가 아닌 해수면에 배치해야 합니다.' };
  }
  return { ok: false, reasonKo: '작업 공간 허용 경계를 벗어났습니다.' };
}

export interface ValidatePlacementInput {
  spec: SpatialAssetSpec;
  desiredX: number;
  desiredZ: number;
  yawDeg: number;
  space: WorkspaceBoundsSpec;
  existingItems: readonly PlacedSpatialAsset[];
  staticColliders: readonly RigidBodyBox3D[];
  ignoreInstanceId?: string | null;
  gridSnapMeters?: number;
  playerPosition?: Vec2D | null;
}

/**
 * Validates & resolves a 3D placement / move / rotation strictly adhering to 3D non-clipping physics:
 *   1. Grid snaps (x, z)
 *   2. Checks workspace boundary & land/water zone law
 *   3. Checks support elevation & valid stacking vs illegal non-stackable overlap
 *   4. Checks full 3D OBB SAT non-intersection against ALL static & dynamic rigid bodies + player avatar
 */
export function validateAndResolvePlacement3D(
  input: ValidatePlacementInput,
): PlacementValidationResult {
  const { spec, space, existingItems, staticColliders, ignoreInstanceId } = input;
  const grid = input.gridSnapMeters ?? 0.5;
  const x = snapValueToGrid(input.desiredX, grid);
  const z = snapValueToGrid(input.desiredZ, grid);
  const yawDeg = normalizeYawDeg(input.yawDeg);
  const yawRad = (yawDeg * Math.PI) / 180;

  const footprint = {
    cx: x,
    cz: z,
    halfW: spec.widthM * 0.5,
    halfD: spec.depthM * 0.5,
    yawRad,
  };

  // Determine base floor elevation (water surface = 0.0 for water-placed marine vessels)
  const corners = getRigidBoxCornersXZ(footprint);
  const boundsCheck = isFootprintInsideWorkspace(corners, spec, space);
  const inWaterOnQuay =
    space.spaceId === 'harbor-quay' &&
    spec.allowedZones.includes('water') &&
    corners.every((c) => isPointInHarborWater(c.x, c.z));

  const baseFloorY = inWaterOnQuay ? 0.0 : space.floorY;

  if (!boundsCheck.ok) {
    return {
      ok: false,
      position: { x, y: baseFloorY, z },
      yawDeg,
      collidedWithIds: ['workspace-bounds'],
      reasonKo: boundsCheck.reasonKo,
      supportedById: null,
    };
  }

  // Gather existing placed rigid boxes in the same workspace
  const otherPlacedBoxes: RigidBodyBox3D[] = [];
  for (const item of existingItems) {
    if (item.spaceId !== space.spaceId) continue;
    if (ignoreInstanceId && item.instanceId === ignoreInstanceId) continue;
    const rb = placedAssetToRigidBox(item);
    if (rb) otherPlacedBoxes.push(rb);
  }

  // 1) Determine stacking support elevation from overlapping footprints below
  let supportY = baseFloorY;
  let supportedById: string | null = null;
  let blockedStackReason: string | null = null;
  const collidedIds: string[] = [];

  for (const other of otherPlacedBoxes) {
    const overlap2d = testObbOverlapXZWithMtv(footprint, other, CLEARANCE_EPS);
    if (!overlap2d) continue;

    if (spec.stackableOnTop && other.supportsStacking) {
      if (other.maxY > supportY) {
        supportY = other.maxY;
        supportedById = other.id;
      }
    } else {
      collidedIds.push(other.id);
      blockedStackReason = !other.supportsStacking
        ? `적재 불가 설비(${other.label ?? other.id})와 물리적으로 겹칩니다.`
        : '해당 설비는 다른 물체 위에 적재할 수 없습니다.';
    }
  }

  // Check ceiling clearance in enclosed bays
  if (space.rectBounds && supportY + spec.heightM > space.rectBounds.maxY) {
    return {
      ok: false,
      position: { x, y: supportY, z },
      yawDeg,
      collidedWithIds: ['bay-ceiling'],
      reasonKo: '모델링 공간 천장 높이를 초과해 적재할 수 없습니다.',
      supportedById,
    };
  }

  if (collidedIds.length > 0 && blockedStackReason) {
    return {
      ok: false,
      position: { x, y: supportY, z },
      yawDeg,
      collidedWithIds: collidedIds,
      reasonKo: blockedStackReason,
      supportedById: null,
    };
  }

  const candidateBox: RigidBodyBox3D = {
    id: ignoreInstanceId ?? 'candidate',
    label: spec.nameKo,
    cx: x,
    cz: z,
    minY: supportY,
    maxY: supportY + spec.heightM,
    halfW: spec.widthM * 0.5,
    halfD: spec.depthM * 0.5,
    yawRad,
    supportsStacking: spec.supportsStacking,
    kind: 'placed',
  };

  // 2) Full 3D non-clipping check against static structures (buildings, cranes, bay walls)
  for (const st of staticColliders) {
    if (rigidBoxesIntersect3D(candidateBox, st, CLEARANCE_EPS)) {
      return {
        ok: false,
        position: { x, y: supportY, z },
        yawDeg,
        collidedWithIds: [st.id],
        reasonKo: '기존 건물·크레인 또는 벽체와 충돌해 배치할 수 없습니다.',
        supportedById: null,
      };
    }
  }

  // 3) Full 3D non-clipping check against ALL other placed items at the resolved elevation
  for (const other of otherPlacedBoxes) {
    if (rigidBoxesIntersect3D(candidateBox, other, CLEARANCE_EPS)) {
      return {
        ok: false,
        position: { x, y: supportY, z },
        yawDeg,
        collidedWithIds: [other.id],
        reasonKo: `이미 설치된 3D 설비(${other.label ?? other.id})를 통과할 수 없습니다.`,
        supportedById: null,
      };
    }
  }

  // 4) Prevent spawning/dropping equipment directly on top of the player avatar at floor level
  if (input.playerPosition && supportY < baseFloorY + 1.85) {
    const playerBox: RigidBodyBox3D = {
      id: 'player-avatar',
      cx: input.playerPosition.x,
      cz: input.playerPosition.z,
      minY: baseFloorY,
      maxY: baseFloorY + 1.85,
      halfW: 0.45,
      halfD: 0.45,
      yawRad: 0,
      supportsStacking: false,
      kind: 'placed',
    };
    if (rigidBoxesIntersect3D(candidateBox, playerBox, 0.08)) {
      return {
        ok: false,
        position: { x, y: supportY, z },
        yawDeg,
        collidedWithIds: ['player-avatar'],
        reasonKo: '작업자 아바타 위치와 겹쳐 배치할 수 없습니다.',
        supportedById: null,
      };
    }
  }

  return {
    ok: true,
    position: {
      x: Math.round(x * 1000) / 1000,
      y: Math.round(supportY * 1000) / 1000,
      z: Math.round(z * 1000) / 1000,
    },
    yawDeg,
    collidedWithIds: [],
    reasonKo: supportedById ? '상단 지지면 적재 가능' : '배치 가능',
    supportedById,
  };
}

/**
 * Gravity settling solver: after deleting or moving a lower support, settles any floating
 * stacked items cleanly down onto the next valid support or workspace floor.
 */
export function settleGravityStack3D(
  items: readonly PlacedSpatialAsset[],
  space: WorkspaceBoundsSpec,
): PlacedSpatialAsset[] {
  const spaceItems = items
    .filter((i) => i.spaceId === space.spaceId)
    .map((i) => ({ ...i }))
    .sort((a, b) => a.y - b.y);

  const settledBoxes: RigidBodyBox3D[] = [];
  const settledMap = new Map<string, PlacedSpatialAsset>();

  for (const item of spaceItems) {
    const spec = getSpatialAssetById(item.assetId);
    if (!spec) {
      settledMap.set(item.instanceId, item);
      continue;
    }

    const yawRad = (normalizeYawDeg(item.yawDeg) * Math.PI) / 180;
    const fp = { cx: item.x, cz: item.z, halfW: spec.widthM * 0.5, halfD: spec.depthM * 0.5, yawRad };
    const corners = getRigidBoxCornersXZ(fp);
    const inWater =
      space.spaceId === 'harbor-quay' &&
      spec.allowedZones.includes('water') &&
      corners.every((c) => isPointInHarborWater(c.x, c.z));

    let nextY = inWater ? 0.0 : space.floorY;
    for (const below of settledBoxes) {
      if (!below.supportsStacking || !spec.stackableOnTop) continue;
      if (below.maxY <= item.y + 0.05 && testObbOverlapXZWithMtv(fp, below, -0.02) !== null) {
        if (below.maxY > nextY) {
          nextY = below.maxY;
        }
      }
    }

    const nextItem: PlacedSpatialAsset = {
      ...item,
      y: Math.round(nextY * 1000) / 1000,
    };
    settledMap.set(item.instanceId, nextItem);
    const rb = placedAssetToRigidBox(nextItem, spec);
    if (rb) settledBoxes.push(rb);
  }

  return items.map((orig) => settledMap.get(orig.instanceId) ?? orig);
}

/**
 * Spiral search for the nearest collision-free placement position (used for Duplicate).
 */
export function findNearestValidPlacement3D(
  input: ValidatePlacementInput,
  maxRadiusMeters = 14,
): PlacementValidationResult | null {
  const direct = validateAndResolvePlacement3D(input);
  if (direct.ok) return direct;

  const step = Math.max(0.5, input.gridSnapMeters ?? 0.5);
  for (let r = step; r <= maxRadiusMeters; r += step) {
    const samples = 12;
    for (let i = 0; i < samples; i += 1) {
      const ang = (i / samples) * Math.PI * 2;
      const cand = validateAndResolvePlacement3D({
        ...input,
        desiredX: input.desiredX + Math.cos(ang) * r,
        desiredZ: input.desiredZ + Math.sin(ang) * r,
      });
      if (cand.ok) return cand;
    }
  }
  return null;
}

/**
 * Exact Circle-vs-Rotated-OBB pushout in XZ plane so avatars & colleagues slide smoothly
 * around rotated 3D placed assets without ever penetrating them.
 */
function pushCircleOutOfObbXZ(
  cx: number,
  cz: number,
  radius: number,
  box: RigidBodyBox3D,
): Vec2D | null {
  const cos = Math.cos(box.yawRad);
  const sin = Math.sin(box.yawRad);
  const dx = cx - box.cx;
  const dz = cz - box.cz;

  // Transform circle center into box local coordinates
  const localX = dx * cos - dz * sin;
  const localZ = dx * sin + dz * cos;

  const clampedX = Math.max(-box.halfW, Math.min(box.halfW, localX));
  const clampedZ = Math.max(-box.halfD, Math.min(box.halfD, localZ));

  const diffX = localX - clampedX;
  const diffZ = localZ - clampedZ;
  const distSq = diffX * diffX + diffZ * diffZ;

  if (distSq >= radius * radius) {
    return null;
  }

  let pushLocalX = 0;
  let pushLocalZ = 0;

  if (distSq > 1e-8) {
    const dist = Math.sqrt(distSq);
    const push = radius - dist + 0.005;
    pushLocalX = (diffX / dist) * push;
    pushLocalZ = (diffZ / dist) * push;
  } else {
    // Circle center is strictly inside the box — push out along shallowest axis
    const penX = box.halfW - Math.abs(localX) + radius + 0.005;
    const penZ = box.halfD - Math.abs(localZ) + radius + 0.005;
    if (penX < penZ) {
      pushLocalX = localX >= 0 ? penX : -penX;
    } else {
      pushLocalZ = localZ >= 0 ? penZ : -penZ;
    }
  }

  // Transform push vector back to world XZ
  const worldPushX = pushLocalX * cos + pushLocalZ * sin;
  const worldPushZ = -pushLocalX * sin + pushLocalZ * cos;
  return { x: cx + worldPushX, z: cz + worldPushZ };
}

/**
 * Resolves avatar / colleague movement against all dynamic 3D placed boxes + workspace walls.
 * Only collides with boxes overlapping the avatar's vertical height band `[avatarY, avatarY + 1.8]`.
 */
export function resolveAvatarMovementAgainst3DBoxes(
  desired: Vec2D,
  avatarY: number,
  avatarRadius: number,
  boxes: readonly RigidBodyBox3D[],
  spaceBounds?: WorkspaceBoundsSpec | null,
): Vec2D {
  let x = desired.x;
  let z = desired.z;
  const avatarTop = avatarY + 1.8;

  for (let pass = 0; pass < 3; pass += 1) {
    let pushed = false;
    for (let i = 0; i < boxes.length; i += 1) {
      const box = boxes[i];
      if (box.maxY <= avatarY + 0.12 || box.minY >= avatarTop - 0.1) continue;
      const next = pushCircleOutOfObbXZ(x, z, avatarRadius, box);
      if (next) {
        x = next.x;
        z = next.z;
        pushed = true;
      }
    }
    if (spaceBounds?.rectBounds) {
      const rb = spaceBounds.rectBounds;
      const minX = rb.centerX - rb.halfW + avatarRadius;
      const maxX = rb.centerX + rb.halfW - avatarRadius;
      const minZ = rb.centerZ - rb.halfD + avatarRadius;
      const maxZ = rb.centerZ + rb.halfD - avatarRadius;
      x = Math.max(minX, Math.min(maxX, x));
      z = Math.max(minZ, Math.min(maxZ, z));
    }
    if (!pushed) break;
  }

  return { x, z };
}

/**
 * Ray-vs-OBB slab intersection in 3D for camera non-clipping.
 * Returns normalized hit distance `t` in `[0, 1]` along segment `origin -> end`, or `null`.
 */
function intersectSegmentWithObb3D(
  origin: Vec3D,
  end: Vec3D,
  box: RigidBodyBox3D,
  padding = 0.25,
): number | null {
  const cos = Math.cos(box.yawRad);
  const sin = Math.sin(box.yawRad);

  const toLocal = (p: Vec3D): Vec3D => {
    const dx = p.x - box.cx;
    const dz = p.z - box.cz;
    return {
      x: dx * cos - dz * sin,
      y: p.y,
      z: dx * sin + dz * cos,
    };
  };

  const o = toLocal(origin);
  const e = toLocal(end);
  const dir = { x: e.x - o.x, y: e.y - o.y, z: e.z - o.z };

  const min = { x: -box.halfW - padding, y: box.minY - padding, z: -box.halfD - padding };
  const max = { x: box.halfW + padding, y: box.maxY + padding, z: box.halfD + padding };

  let tMin = 0.0;
  let tMax = 1.0;

  const axes: ('x' | 'y' | 'z')[] = ['x', 'y', 'z'];
  for (const ax of axes) {
    if (Math.abs(dir[ax]) < 1e-7) {
      if (o[ax] < min[ax] || o[ax] > max[ax]) return null;
    } else {
      let t1 = (min[ax] - o[ax]) / dir[ax];
      let t2 = (max[ax] - o[ax]) / dir[ax];
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }
  }

  return tMin >= 0 && tMin <= 1 ? tMin : null;
}

/**
 * Clamps the 3D camera position so the line-of-sight from `target` to `desiredCamera`
 * never passes through or clips inside any placed 3D asset or modeling bay wall.
 */
export function clampCameraAgainst3DBoxes(
  target: Vec3D,
  desiredCamera: Vec3D,
  boxes: readonly RigidBodyBox3D[],
  minPullbackRatio = 0.18,
): Vec3D {
  let closestT = 1.0;
  for (let i = 0; i < boxes.length; i += 1) {
    const box = boxes[i];
    // Skip very flat floor decks/trays under 0.55m height so top-down view stays smooth
    if (box.maxY - box.minY < 0.55) continue;
    const hitT = intersectSegmentWithObb3D(target, desiredCamera, box, 0.28);
    if (hitT !== null && hitT > 0.04 && hitT < closestT) {
      closestT = hitT;
    }
  }

  if (closestT >= 0.999) {
    return desiredCamera;
  }

  const safeT = Math.max(minPullbackRatio, closestT - 0.04);
  return {
    x: target.x + (desiredCamera.x - target.x) * safeT,
    y: target.y + (desiredCamera.y - target.y) * safeT,
    z: target.z + (desiredCamera.z - target.z) * safeT,
  };
}

/**
 * Projects placed 3D assets on the harbor quay into 2D NavMesh obstacles so click-to-walk
 * paths automatically route around newly installed 3D equipment.
 */
export function projectPlacedAssetsToObstacles2D(
  items: readonly PlacedSpatialAsset[],
  spaceId: SpatialWorkspaceId = 'harbor-quay',
  floorY = sampleQuaySurfaceHeight(0, 0),
  padMeters = 0.45,
): ObstacleBox2D[] {
  const out: ObstacleBox2D[] = [];
  for (const item of items) {
    if (item.spaceId !== spaceId) continue;
    const rb = placedAssetToRigidBox(item);
    if (!rb) continue;
    // Ignore overhead stacked items that sit strictly above walk height
    if (rb.minY > floorY + 2.0) continue;
    const corners = getRigidBoxCornersXZ(rb);
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const c of corners) {
      if (c.x < minX) minX = c.x;
      if (c.x > maxX) maxX = c.x;
      if (c.z < minZ) minZ = c.z;
      if (c.z > maxZ) maxZ = c.z;
    }
    out.push({
      id: `placed_${item.instanceId}`,
      minX: minX - padMeters,
      maxX: maxX + padMeters,
      minZ: minZ - padMeters,
      maxZ: maxZ + padMeters,
    });
  }
  return out;
}
