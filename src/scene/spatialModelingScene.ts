/**
 * Dedicated 3D Installation & Spatial Modeling Scene Controller.
 *
 * Manages:
 *   - Dedicated configurable 3D Modeling Bay Dock at `(0, 1.61, -136)`
 *   - Workspace metric grid overlays (Harbor Quay, Modeling Bay, Project Vessel Deck)
 *   - Incremental 3D mesh syncing for all placed 660+ PBR assets
 *   - Real-time 3D ghost placement, drag-move, rotation, stacking, and 2-point distance measurement
 *   - Live 3D RigidBodyBox3D colliders exported back to HarborScene for avatar, colleague, camera & NavMesh non-clipping
 */

import * as THREE from 'three';
import {
  buildModelingBayWallBoxes,
  buildStaticHarborRigidBoxes,
  createWorkspaceBoundsSpec,
  findNearestValidPlacement3D,
  MODELING_BAY_CENTER_X,
  MODELING_BAY_CENTER_Z,
  MODELING_BAY_FLOOR_Y,
  MODELING_BAY_PRESETS,
  normalizeYawDeg,
  placedAssetToRigidBox,
  projectPlacedAssetsToObstacles2D,
  settleGravityStack3D,
  validateAndResolvePlacement3D,
  type BayDimensions,
  type PlacedSpatialAsset,
  type RigidBodyBox3D,
  type SpatialWorkspaceId,
  type Vec2D,
  type WorkspaceBoundsSpec,
} from '../core/spatialPhysics3D';
import type { ObstacleBox2D } from '../core/navMeshEngine';
import { getSpatialAssetById } from '../spatial/spatialAssetCatalog';
import {
  buildSpatialAssetMesh3D,
  createGhostPreview3D,
  createSelectionWireframe3D,
  disposeSpatialAssetObject3D,
  updateGhostPreviewValidity3D,
} from './spatialAssetFactory3D';

export type SpatialModelingTool = 'select' | 'place' | 'measure' | 'view';

export interface SpatialMeasurementState {
  active: boolean;
  hasStart: boolean;
  hasEnd: boolean;
  distanceM: number;
  dx: number;
  dy: number;
  dz: number;
}

export interface SpatialPlacementFeedback {
  ok: boolean;
  messageKo: string;
  atMs: number;
}

export interface SpatialVesselDeckAnchor {
  projectId: string;
  centerX: number;
  centerZ: number;
  halfW: number;
  halfD: number;
  floorY: number;
}

export interface SpatialModelingCallbacks {
  onPlacedAssetsChanged?: (items: PlacedSpatialAsset[], spaceId: SpatialWorkspaceId) => void;
  onSelectedAssetChanged?: (instanceId: string | null) => void;
  onPlacementFeedback?: (feedback: SpatialPlacementFeedback) => void;
  onMeasurementUpdated?: (measurement: SpatialMeasurementState) => void;
}

export class SpatialModelingSceneController {
  private readonly root = new THREE.Group();
  private readonly bayStructureGroup = new THREE.Group();
  private readonly gridOverlayGroup = new THREE.Group();
  private readonly placedGroup = new THREE.Group();
  private readonly helperGroup = new THREE.Group();
  private readonly measureGroup = new THREE.Group();

  private readonly placedMeshes = new Map<
    string,
    { item: PlacedSpatialAsset; assetId: string; group: THREE.Group }
  >();

  private lowSpec = false;
  private enabled = false;
  private spaceId: SpatialWorkspaceId = 'harbor-quay';
  private tool: SpatialModelingTool = 'select';
  private activeAssetId: string | null = null;
  private placementYawDeg = 0;
  private gridSnapM = 0.5;
  private bayDims: BayDimensions = { ...MODELING_BAY_PRESETS[1].dims };
  private vesselDeckAnchor: SpatialVesselDeckAnchor | null = null;
  private extraStaticObstacles: ObstacleBox2D[] = [];

  private placedItems: PlacedSpatialAsset[] = [];
  private selectedInstanceId: string | null = null;
  private selectionWire: THREE.Group | null = null;

  private ghostGroup: THREE.Group | null = null;
  private ghostAssetId: string | null = null;
  private lastGhostValid = true;
  private lastGhostPos: THREE.Vector3 | null = null;

  private draggingInstanceId: string | null = null;
  private dragPreviewPos: { x: number; y: number; z: number; yawDeg: number; ok: boolean } | null = null;

  private measureStart: THREE.Vector3 | null = null;
  private measureEnd: THREE.Vector3 | null = null;

  private cachedDynamicBoxes: RigidBodyBox3D[] = [];
  private cachedBayWallBoxes: RigidBodyBox3D[] = [];
  private cachedQuayNavObstacles: ObstacleBox2D[] = [];

  private callbacks: SpatialModelingCallbacks = {};

  constructor(parentScene: THREE.Scene, lowSpec: boolean, callbacks: SpatialModelingCallbacks = {}) {
    this.lowSpec = lowSpec;
    this.callbacks = callbacks;

    this.root.name = 'spatial-modeling-root';
    this.bayStructureGroup.name = 'spatial-modeling-bay-structure';
    this.gridOverlayGroup.name = 'spatial-modeling-grid-overlay';
    this.placedGroup.name = 'spatial-modeling-placed-assets';
    this.helperGroup.name = 'spatial-modeling-helpers';
    this.measureGroup.name = 'spatial-modeling-measure';

    this.root.add(this.bayStructureGroup);
    this.root.add(this.gridOverlayGroup);
    this.root.add(this.placedGroup);
    this.root.add(this.helperGroup);
    this.root.add(this.measureGroup);
    parentScene.add(this.root);

    this.rebuildBayStructure();
    this.rebuildGridOverlay();
    this.rebuildColliderCaches();
  }

  public setCallbacks(callbacks: SpatialModelingCallbacks): void {
    this.callbacks = callbacks;
  }

  public setExtraStaticObstacles(obstacles: readonly ObstacleBox2D[]): void {
    this.extraStaticObstacles = [...obstacles];
  }

  public setVesselDeckAnchor(anchor: SpatialVesselDeckAnchor | null): void {
    this.vesselDeckAnchor = anchor;
    if (this.spaceId.startsWith('project-vessel:')) {
      this.rebuildGridOverlay();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getSpaceId(): SpatialWorkspaceId {
    return this.spaceId;
  }

  public getTool(): SpatialModelingTool {
    return this.tool;
  }

  public getBayDimensions(): BayDimensions {
    return { ...this.bayDims };
  }

  public isDragging(): boolean {
    return this.draggingInstanceId !== null;
  }

  public getWorkspaceBounds(): WorkspaceBoundsSpec {
    return createWorkspaceBoundsSpec(this.spaceId, {
      bayDims: this.bayDims,
      vesselDeck: this.vesselDeckAnchor
        ? {
            centerX: this.vesselDeckAnchor.centerX,
            centerZ: this.vesselDeckAnchor.centerZ,
            halfW: this.vesselDeckAnchor.halfW,
            halfD: this.vesselDeckAnchor.halfD,
            floorY: this.vesselDeckAnchor.floorY,
          }
        : undefined,
    });
  }

  /**
   * Returns all 3D rigid-body colliders (placed assets + modeling bay walls) for avatar,
   * colleague, and camera non-clipping enforcement.
   */
  public getDynamicRigidBoxes(): readonly RigidBodyBox3D[] {
    return this.cachedDynamicBoxes;
  }

  public getBayWallBoxes(): readonly RigidBodyBox3D[] {
    return this.cachedBayWallBoxes;
  }

  /**
   * Returns 2D NavMesh obstacles projected from placed harbor-quay assets so click-to-walk detours around them.
   */
  public getQuayNavObstacles2D(): readonly ObstacleBox2D[] {
    return this.cachedQuayNavObstacles;
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.gridOverlayGroup.visible = enabled;
    this.helperGroup.visible = enabled;
    this.measureGroup.visible = enabled;
    if (!enabled) {
      this.clearGhost();
      this.draggingInstanceId = null;
      this.dragPreviewPos = null;
    }
  }

  public setSpaceId(spaceId: SpatialWorkspaceId): void {
    if (this.spaceId === spaceId) return;
    this.spaceId = spaceId;
    this.clearGhost();
    this.draggingInstanceId = null;
    this.dragPreviewPos = null;
    this.selectInstance(null);
    this.clearMeasurement();
    this.rebuildGridOverlay();
    this.rebuildColliderCaches();
  }

  public setBayDimensions(dims: BayDimensions): void {
    this.bayDims = {
      widthM: Math.max(16, Math.min(64, dims.widthM)),
      depthM: Math.max(12, Math.min(48, dims.depthM)),
      heightM: Math.max(8, Math.min(24, dims.heightM)),
    };
    this.rebuildBayStructure();
    this.rebuildGridOverlay();
    this.rebuildColliderCaches();
  }

  public setTool(tool: SpatialModelingTool): void {
    this.tool = tool;
    this.draggingInstanceId = null;
    this.dragPreviewPos = null;
    if (tool !== 'place') {
      this.clearGhost();
    }
    if (tool !== 'measure') {
      this.clearMeasurement();
    }
  }

  public setActivePlacementAsset(assetId: string | null): void {
    this.activeAssetId = assetId;
    this.clearGhost();
    if (assetId) {
      this.tool = 'place';
    }
  }

  public setGridSnap(gridMeters: number): void {
    this.gridSnapM = Math.max(0.25, Math.min(2.0, gridMeters));
  }

  public setPlacementYawDeg(yawDeg: number): void {
    this.placementYawDeg = normalizeYawDeg(yawDeg);
    if (this.ghostGroup) {
      this.ghostGroup.rotation.y = (this.placementYawDeg * Math.PI) / 180;
    }
  }

  public rotatePlacementGhost(deltaDeg: number): void {
    this.setPlacementYawDeg(this.placementYawDeg + deltaDeg);
  }

  public setPlacedAssets(items: readonly PlacedSpatialAsset[]): void {
    this.placedItems = items.map((i) => ({ ...i }));
    this.syncPlacedMeshes();
    this.rebuildColliderCaches();
    if (this.selectedInstanceId && !this.placedItems.some((i) => i.instanceId === this.selectedInstanceId)) {
      this.selectInstance(null);
    } else {
      this.refreshSelectionWireframe();
    }
  }

  public selectInstance(instanceId: string | null): void {
    this.selectedInstanceId = instanceId;
    this.refreshSelectionWireframe();
    this.callbacks.onSelectedAssetChanged?.(instanceId);
  }

  public getFocusCameraPreset(): { target: THREE.Vector3; position: THREE.Vector3 } {
    if (this.spaceId === 'modeling-bay') {
      const span = Math.max(this.bayDims.widthM, this.bayDims.depthM);
      return {
        target: new THREE.Vector3(MODELING_BAY_CENTER_X, MODELING_BAY_FLOOR_Y + 2.0, MODELING_BAY_CENTER_Z),
        position: new THREE.Vector3(
          MODELING_BAY_CENTER_X + span * 0.52,
          MODELING_BAY_FLOOR_Y + span * 0.44,
          MODELING_BAY_CENTER_Z + span * 0.66,
        ),
      };
    }
    if (this.spaceId.startsWith('project-vessel:') && this.vesselDeckAnchor) {
      const a = this.vesselDeckAnchor;
      return {
        target: new THREE.Vector3(a.centerX, a.floorY + 1.5, a.centerZ),
        position: new THREE.Vector3(a.centerX + 16, a.floorY + 13, a.centerZ + 18),
      };
    }
    return {
      target: new THREE.Vector3(0, 2.6, -15),
      position: new THREE.Vector3(16, 22, 18),
    };
  }

  private getStaticCollidersForSpace(): RigidBodyBox3D[] {
    if (this.spaceId === 'modeling-bay') {
      return [...this.cachedBayWallBoxes];
    }
    if (this.spaceId === 'harbor-quay') {
      return buildStaticHarborRigidBoxes(this.extraStaticObstacles);
    }
    return [];
  }

  private raycastFloorPlane(raycaster: THREE.Raycaster): THREE.Vector3 | null {
    const space = this.getWorkspaceBounds();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -space.floorY);
    const hit = new THREE.Vector3();
    return raycaster.ray.intersectPlane(plane, hit) ? hit : null;
  }

  private raycastPlacedInstance(raycaster: THREE.Raycaster): string | null {
    const meshes: THREE.Object3D[] = [];
    for (const entry of this.placedMeshes.values()) {
      if (entry.item.spaceId === this.spaceId) {
        meshes.push(entry.group);
      }
    }
    if (meshes.length === 0) return null;
    const hits = raycaster.intersectObjects(meshes, true);
    if (hits.length === 0) return null;
    let obj: THREE.Object3D | null = hits[0].object;
    while (obj) {
      if (typeof obj.userData?.spatialInstanceId === 'string') {
        return obj.userData.spatialInstanceId;
      }
      obj = obj.parent;
    }
    return null;
  }

  public handlePointerMove(raycaster: THREE.Raycaster, playerPos: Vec2D | null): boolean {
    if (!this.enabled) return false;
    const hit = this.raycastFloorPlane(raycaster);
    if (!hit) return false;

    if (this.tool === 'place' && this.activeAssetId) {
      const spec = getSpatialAssetById(this.activeAssetId);
      if (!spec) return false;

      if (!this.ghostGroup || this.ghostAssetId !== spec.id) {
        this.clearGhost();
        this.ghostGroup = createGhostPreview3D(spec, true);
        this.ghostAssetId = spec.id;
        this.helperGroup.add(this.ghostGroup);
      }

      const check = validateAndResolvePlacement3D({
        spec,
        desiredX: hit.x,
        desiredZ: hit.z,
        yawDeg: this.placementYawDeg,
        space: this.getWorkspaceBounds(),
        existingItems: this.placedItems,
        staticColliders: this.getStaticCollidersForSpace(),
        gridSnapMeters: this.gridSnapM,
        playerPosition: playerPos,
      });

      this.ghostGroup.position.set(check.position.x, check.position.y, check.position.z);
      this.ghostGroup.rotation.y = (check.yawDeg * Math.PI) / 180;
      if (this.lastGhostValid !== check.ok) {
        updateGhostPreviewValidity3D(this.ghostGroup, check.ok);
        this.lastGhostValid = check.ok;
      }
      this.lastGhostPos = new THREE.Vector3(check.position.x, check.position.y, check.position.z);
      return true;
    }

    if (this.tool === 'select' && this.draggingInstanceId) {
      const item = this.placedItems.find((i) => i.instanceId === this.draggingInstanceId);
      if (!item) return false;
      const spec = getSpatialAssetById(item.assetId);
      if (!spec) return false;

      if (!this.ghostGroup || this.ghostAssetId !== spec.id) {
        this.clearGhost();
        this.ghostGroup = createGhostPreview3D(spec, true);
        this.ghostAssetId = spec.id;
        this.helperGroup.add(this.ghostGroup);
      }

      const check = validateAndResolvePlacement3D({
        spec,
        desiredX: hit.x,
        desiredZ: hit.z,
        yawDeg: item.yawDeg,
        space: this.getWorkspaceBounds(),
        existingItems: this.placedItems,
        staticColliders: this.getStaticCollidersForSpace(),
        ignoreInstanceId: item.instanceId,
        gridSnapMeters: this.gridSnapM,
        playerPosition: playerPos,
      });

      this.ghostGroup.position.set(check.position.x, check.position.y, check.position.z);
      this.ghostGroup.rotation.y = (check.yawDeg * Math.PI) / 180;
      if (this.lastGhostValid !== check.ok) {
        updateGhostPreviewValidity3D(this.ghostGroup, check.ok);
        this.lastGhostValid = check.ok;
      }
      this.dragPreviewPos = {
        x: check.position.x,
        y: check.position.y,
        z: check.position.z,
        yawDeg: check.yawDeg,
        ok: check.ok,
      };
      return true;
    }

    return false;
  }

  public handlePointerDown(raycaster: THREE.Raycaster, playerPos: Vec2D | null): boolean {
    if (!this.enabled || this.tool === 'view') return false;

    if (this.tool === 'measure') {
      const hit = this.raycastFloorPlane(raycaster);
      if (!hit) return false;
      const snapped = new THREE.Vector3(
        Math.round(hit.x / this.gridSnapM) * this.gridSnapM,
        hit.y + 0.08,
        Math.round(hit.z / this.gridSnapM) * this.gridSnapM,
      );
      if (!this.measureStart || (this.measureStart && this.measureEnd)) {
        this.measureStart = snapped;
        this.measureEnd = null;
      } else {
        this.measureEnd = snapped;
      }
      this.rebuildMeasurementVisuals();
      return true;
    }

    if (this.tool === 'place' && this.activeAssetId) {
      const spec = getSpatialAssetById(this.activeAssetId);
      const hit = this.raycastFloorPlane(raycaster);
      if (!spec || !hit) return false;

      const check = validateAndResolvePlacement3D({
        spec,
        desiredX: hit.x,
        desiredZ: hit.z,
        yawDeg: this.placementYawDeg,
        space: this.getWorkspaceBounds(),
        existingItems: this.placedItems,
        staticColliders: this.getStaticCollidersForSpace(),
        gridSnapMeters: this.gridSnapM,
        playerPosition: playerPos,
      });

      if (!check.ok) {
        this.callbacks.onPlacementFeedback?.({
          ok: false,
          messageKo: check.reasonKo,
          atMs: Date.now(),
        });
        return true;
      }

      const instanceId = `inst-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const nextItem: PlacedSpatialAsset = {
        instanceId,
        assetId: spec.id,
        spaceId: this.spaceId,
        x: check.position.x,
        y: check.position.y,
        z: check.position.z,
        yawDeg: check.yawDeg,
      };
      const nextList = [...this.placedItems, nextItem];
      this.setPlacedAssets(nextList);
      this.selectInstance(instanceId);
      this.callbacks.onPlacedAssetsChanged?.(nextList, this.spaceId);
      this.callbacks.onPlacementFeedback?.({
        ok: true,
        messageKo: check.supportedById
          ? `${spec.nameKo} 상단 적재 완료 (Y=${check.position.y.toFixed(2)}m)`
          : `${spec.nameKo} 배치 완료`,
        atMs: Date.now(),
      });
      return true;
    }

    if (this.tool === 'select') {
      const hitId = this.raycastPlacedInstance(raycaster);
      if (hitId) {
        this.selectInstance(hitId);
        this.draggingInstanceId = hitId;
        this.dragPreviewPos = null;
        return true;
      }
      this.selectInstance(null);
      return false;
    }

    return false;
  }

  public handlePointerUp(): boolean {
    if (!this.draggingInstanceId) return false;
    const id = this.draggingInstanceId;
    const preview = this.dragPreviewPos;
    this.draggingInstanceId = null;
    this.dragPreviewPos = null;
    this.clearGhost();

    if (!preview) return true;
    if (!preview.ok) {
      this.callbacks.onPlacementFeedback?.({
        ok: false,
        messageKo: '충돌이 감지되어 이동을 취소하고 원래 위치를 유지합니다.',
        atMs: Date.now(),
      });
      return true;
    }

    const updated = this.placedItems.map((item) =>
      item.instanceId === id
        ? { ...item, x: preview.x, y: preview.y, z: preview.z, yawDeg: preview.yawDeg }
        : item,
    );
    const settled = settleGravityStack3D(updated, this.getWorkspaceBounds());
    this.setPlacedAssets(settled);
    this.callbacks.onPlacedAssetsChanged?.(settled, this.spaceId);
    this.callbacks.onPlacementFeedback?.({
      ok: true,
      messageKo: `위치 이동 완료 (X=${preview.x.toFixed(1)}m, Y=${preview.y.toFixed(2)}m, Z=${preview.z.toFixed(1)}m)`,
      atMs: Date.now(),
    });
    return true;
  }

  public rotateSelectedAsset(deltaDeg: number, playerPos: Vec2D | null = null): boolean {
    if (this.tool === 'place' && this.activeAssetId) {
      this.rotatePlacementGhost(deltaDeg);
      return true;
    }
    if (!this.selectedInstanceId) return false;
    const item = this.placedItems.find((i) => i.instanceId === this.selectedInstanceId);
    if (!item) return false;
    const spec = getSpatialAssetById(item.assetId);
    if (!spec) return false;

    const nextYaw = normalizeYawDeg(item.yawDeg + deltaDeg);
    const check = validateAndResolvePlacement3D({
      spec,
      desiredX: item.x,
      desiredZ: item.z,
      yawDeg: nextYaw,
      space: this.getWorkspaceBounds(),
      existingItems: this.placedItems,
      staticColliders: this.getStaticCollidersForSpace(),
      ignoreInstanceId: item.instanceId,
      gridSnapMeters: 0.01,
      playerPosition: playerPos,
    });

    if (!check.ok) {
      this.callbacks.onPlacementFeedback?.({
        ok: false,
        messageKo: `회전 불가: ${check.reasonKo}`,
        atMs: Date.now(),
      });
      return false;
    }

    const updated = this.placedItems.map((entry) =>
      entry.instanceId === item.instanceId
        ? { ...entry, yawDeg: check.yawDeg, y: check.position.y }
        : entry,
    );
    this.setPlacedAssets(updated);
    this.callbacks.onPlacedAssetsChanged?.(updated, this.spaceId);
    this.callbacks.onPlacementFeedback?.({
      ok: true,
      messageKo: `${spec.nameKo} 회전 완료 (${check.yawDeg.toFixed(0)}°)`,
      atMs: Date.now(),
    });
    return true;
  }

  public deleteSelectedAsset(): boolean {
    if (!this.selectedInstanceId) return false;
    const targetId = this.selectedInstanceId;
    const remaining = this.placedItems.filter((i) => i.instanceId !== targetId);
    if (remaining.length === this.placedItems.length) return false;

    const settled = settleGravityStack3D(remaining, this.getWorkspaceBounds());
    this.selectInstance(null);
    this.setPlacedAssets(settled);
    this.callbacks.onPlacedAssetsChanged?.(settled, this.spaceId);
    this.callbacks.onPlacementFeedback?.({
      ok: true,
      messageKo: '선택한 3D 설비를 삭제하고 상단 적재물을 중력 안착시켰습니다.',
      atMs: Date.now(),
    });
    return true;
  }

  public duplicateSelectedAsset(playerPos: Vec2D | null = null): boolean {
    if (!this.selectedInstanceId) return false;
    const source = this.placedItems.find((i) => i.instanceId === this.selectedInstanceId);
    if (!source) return false;
    const spec = getSpatialAssetById(source.assetId);
    if (!spec) return false;

    const nearest = findNearestValidPlacement3D({
      spec,
      desiredX: source.x + spec.widthM + 0.5,
      desiredZ: source.z,
      yawDeg: source.yawDeg,
      space: this.getWorkspaceBounds(),
      existingItems: this.placedItems,
      staticColliders: this.getStaticCollidersForSpace(),
      gridSnapMeters: this.gridSnapM,
      playerPosition: playerPos,
    });

    if (!nearest) {
      this.callbacks.onPlacementFeedback?.({
        ok: false,
        messageKo: '주변에 비충돌 여유 공간이 없어 복제할 수 없습니다.',
        atMs: Date.now(),
      });
      return false;
    }

    const cloneId = `inst-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const clone: PlacedSpatialAsset = {
      ...source,
      instanceId: cloneId,
      x: nearest.position.x,
      y: nearest.position.y,
      z: nearest.position.z,
      yawDeg: nearest.yawDeg,
    };
    const nextList = [...this.placedItems, clone];
    this.setPlacedAssets(nextList);
    this.selectInstance(cloneId);
    this.callbacks.onPlacedAssetsChanged?.(nextList, this.spaceId);
    this.callbacks.onPlacementFeedback?.({
      ok: true,
      messageKo: `${spec.nameKo} 인접 안전 공간에 복제 완료`,
      atMs: Date.now(),
    });
    return true;
  }

  public clearMeasurement(): void {
    this.measureStart = null;
    this.measureEnd = null;
    this.rebuildMeasurementVisuals();
  }

  private clearGhost(): void {
    if (this.ghostGroup) {
      this.helperGroup.remove(this.ghostGroup);
      disposeSpatialAssetObject3D(this.ghostGroup);
      this.ghostGroup = null;
      this.ghostAssetId = null;
      this.lastGhostPos = null;
    }
  }

  private syncPlacedMeshes(): void {
    const incomingIds = new Set<string>();
    for (const item of this.placedItems) {
      incomingIds.add(item.instanceId);
      const existing = this.placedMeshes.get(item.instanceId);
      if (existing && existing.assetId === item.assetId) {
        existing.item = item;
        existing.group.position.set(item.x, item.y, item.z);
        existing.group.rotation.y = (normalizeYawDeg(item.yawDeg) * Math.PI) / 180;
        continue;
      }
      if (existing) {
        this.placedGroup.remove(existing.group);
        disposeSpatialAssetObject3D(existing.group);
        this.placedMeshes.delete(item.instanceId);
      }

      const spec = getSpatialAssetById(item.assetId);
      if (!spec) continue;
      const meshGroup = buildSpatialAssetMesh3D(spec, { lowSpec: this.lowSpec });
      meshGroup.position.set(item.x, item.y, item.z);
      meshGroup.rotation.y = (normalizeYawDeg(item.yawDeg) * Math.PI) / 180;
      meshGroup.userData.spatialInstanceId = item.instanceId;
      meshGroup.traverse((child) => {
        child.userData.spatialInstanceId = item.instanceId;
      });
      this.placedGroup.add(meshGroup);
      this.placedMeshes.set(item.instanceId, { item, assetId: item.assetId, group: meshGroup });
    }

    for (const [id, entry] of this.placedMeshes.entries()) {
      if (!incomingIds.has(id)) {
        this.placedGroup.remove(entry.group);
        disposeSpatialAssetObject3D(entry.group);
        this.placedMeshes.delete(id);
      }
    }
  }

  private refreshSelectionWireframe(): void {
    if (this.selectionWire) {
      this.helperGroup.remove(this.selectionWire);
      disposeSpatialAssetObject3D(this.selectionWire);
      this.selectionWire = null;
    }
    if (!this.selectedInstanceId) return;
    const item = this.placedItems.find((i) => i.instanceId === this.selectedInstanceId);
    if (!item) return;
    const spec = getSpatialAssetById(item.assetId);
    if (!spec) return;

    this.selectionWire = createSelectionWireframe3D(spec.widthM, spec.depthM, spec.heightM, '#38bdf8');
    this.selectionWire.position.set(item.x, item.y, item.z);
    this.selectionWire.rotation.y = (normalizeYawDeg(item.yawDeg) * Math.PI) / 180;
    this.helperGroup.add(this.selectionWire);
  }

  private rebuildColliderCaches(): void {
    this.cachedBayWallBoxes = buildModelingBayWallBoxes(this.bayDims);
    const placedBoxes: RigidBodyBox3D[] = [];
    for (const item of this.placedItems) {
      const rb = placedAssetToRigidBox(item);
      if (rb) placedBoxes.push(rb);
    }
    this.cachedDynamicBoxes = [...placedBoxes, ...this.cachedBayWallBoxes];
    this.cachedQuayNavObstacles = projectPlacedAssetsToObstacles2D(this.placedItems, 'harbor-quay');
  }

  private rebuildBayStructure(): void {
    while (this.bayStructureGroup.children.length > 0) {
      const child = this.bayStructureGroup.children[0];
      this.bayStructureGroup.remove(child);
      disposeSpatialAssetObject3D(child);
    }

    const { widthM, depthM, heightM } = this.bayDims;
    const cx = MODELING_BAY_CENTER_X;
    const cz = MODELING_BAY_CENTER_Z;
    const floorY = MODELING_BAY_FLOOR_Y;

    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.86, metalness: 0.1 });
    const apronMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.88, metalness: 0.14 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.42, metalness: 0.72 });
    const hazardMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.45, metalness: 0.25 });
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.65,
      metalness: 0.35,
      transparent: true,
      opacity: 0.84,
    });
    const lightMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.85,
      roughness: 0.25,
    });

    // Outer concrete apron + raised modeling deck
    const apron = new THREE.Mesh(new THREE.BoxGeometry(widthM + 8, 1.4, depthM + 8), apronMat);
    apron.position.set(cx, floorY - 0.85, cz);
    apron.receiveShadow = true;
    this.bayStructureGroup.add(apron);

    const floor = new THREE.Mesh(new THREE.BoxGeometry(widthM, 0.3, depthM), concreteMat);
    floor.position.set(cx, floorY - 0.15, cz);
    floor.receiveShadow = true;
    this.bayStructureGroup.add(floor);

    // Safety yellow perimeter stripes
    const stripeThick = 0.28;
    const northStripe = new THREE.Mesh(new THREE.BoxGeometry(widthM, 0.03, stripeThick), hazardMat);
    northStripe.position.set(cx, floorY + 0.015, cz - depthM / 2 + stripeThick / 2);
    this.bayStructureGroup.add(northStripe);

    const southStripe = northStripe.clone();
    southStripe.position.z = cz + depthM / 2 - stripeThick / 2;
    this.bayStructureGroup.add(southStripe);

    const westStripe = new THREE.Mesh(new THREE.BoxGeometry(stripeThick, 0.03, depthM), hazardMat);
    westStripe.position.set(cx - widthM / 2 + stripeThick / 2, floorY + 0.015, cz);
    this.bayStructureGroup.add(westStripe);

    const eastStripe = westStripe.clone();
    eastStripe.position.x = cx + widthM / 2 - stripeThick / 2;
    this.bayStructureGroup.add(eastStripe);

    // Structural perimeter walls (North, West, East full height; South low parapet for clear viewing)
    const wallT = 0.45;
    const northWall = new THREE.Mesh(new THREE.BoxGeometry(widthM + wallT * 2, heightM, wallT), wallMat);
    northWall.position.set(cx, floorY + heightM / 2, cz - depthM / 2 - wallT / 2);
    this.bayStructureGroup.add(northWall);

    const westWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, heightM * 0.72, depthM), wallMat);
    westWall.position.set(cx - widthM / 2 - wallT / 2, floorY + heightM * 0.36, cz);
    this.bayStructureGroup.add(westWall);

    const eastWall = westWall.clone();
    eastWall.position.x = cx + widthM / 2 + wallT / 2;
    this.bayStructureGroup.add(eastWall);

    const southParapet = new THREE.Mesh(new THREE.BoxGeometry(widthM + wallT * 2, 1.1, wallT), steelMat);
    southParapet.position.set(cx, floorY + 0.55, cz + depthM / 2 + wallT / 2);
    this.bayStructureGroup.add(southParapet);

    // Steel H-columns & overhead truss beams with linear LED light bars
    const spans = Math.max(3, Math.round(widthM / 10));
    for (let i = 0; i <= spans; i += 1) {
      const x = cx - widthM / 2 + (i / spans) * widthM;
      const colN = new THREE.Mesh(new THREE.BoxGeometry(0.42, heightM, 0.42), steelMat);
      colN.position.set(x, floorY + heightM / 2, cz - depthM / 2);
      this.bayStructureGroup.add(colN);

      const colS = colN.clone();
      colS.position.z = cz + depthM / 2;
      this.bayStructureGroup.add(colS);

      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.52, depthM + 0.6), steelMat);
      beam.position.set(x, floorY + heightM - 0.26, cz);
      this.bayStructureGroup.add(beam);

      if (i < spans) {
        const lx = x + widthM / spans / 2;
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.14, depthM * 0.65), lightMat);
        led.position.set(lx, floorY + heightM - 0.45, cz);
        this.bayStructureGroup.add(led);
      }
    }

    // Calibrated bay floor grid lines (always visible inside the dedicated bay)
    const bayGrid = this.createRectGridLines(cx, floorY + 0.025, cz, widthM, depthM, 2.0, 0x64748b, 0x38bdf8);
    this.bayStructureGroup.add(bayGrid);
  }

  private rebuildGridOverlay(): void {
    while (this.gridOverlayGroup.children.length > 0) {
      const child = this.gridOverlayGroup.children[0];
      this.gridOverlayGroup.remove(child);
      disposeSpatialAssetObject3D(child);
    }

    if (this.spaceId === 'harbor-quay') {
      const quayGrid = this.createRectGridLines(0, 1.635, -24, 178, 40, 2.0, 0x38bdf8, 0x0ea5e9);
      this.gridOverlayGroup.add(quayGrid);
    } else if (this.spaceId.startsWith('project-vessel:') && this.vesselDeckAnchor) {
      const a = this.vesselDeckAnchor;
      const deckGrid = this.createRectGridLines(
        a.centerX,
        a.floorY + 0.04,
        a.centerZ,
        a.halfW * 2,
        a.halfD * 2,
        1.0,
        0x38bdf8,
        0xfacc15,
      );
      this.gridOverlayGroup.add(deckGrid);
    }
    this.gridOverlayGroup.visible = this.enabled;
  }

  private createRectGridLines(
    cx: number,
    y: number,
    cz: number,
    width: number,
    depth: number,
    step: number,
    minorHex: number,
    majorHex: number,
  ): THREE.Group {
    const grp = new THREE.Group();
    const hw = width / 2;
    const hd = depth / 2;
    const minorPts: number[] = [];
    const majorPts: number[] = [];

    for (let x = -hw; x <= hw + 0.001; x += step) {
      const isMajor = Math.abs(Math.round(x) % 10) === 0 || Math.abs(Math.abs(x) - hw) < 0.05;
      const target = isMajor ? majorPts : minorPts;
      target.push(cx + x, y, cz - hd, cx + x, y, cz + hd);
    }
    for (let z = -hd; z <= hd + 0.001; z += step) {
      const isMajor = Math.abs(Math.round(z) % 10) === 0 || Math.abs(Math.abs(z) - hd) < 0.05;
      const target = isMajor ? majorPts : minorPts;
      target.push(cx - hw, y, cz + z, cx + hw, y, cz + z);
    }

    if (minorPts.length > 0) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(minorPts, 3));
      grp.add(
        new THREE.LineSegments(
          g,
          new THREE.LineBasicMaterial({ color: minorHex, transparent: true, opacity: 0.28 }),
        ),
      );
    }
    if (majorPts.length > 0) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(majorPts, 3));
      grp.add(
        new THREE.LineSegments(
          g,
          new THREE.LineBasicMaterial({ color: majorHex, transparent: true, opacity: 0.58 }),
        ),
      );
    }
    return grp;
  }

  private rebuildMeasurementVisuals(): void {
    while (this.measureGroup.children.length > 0) {
      const child = this.measureGroup.children[0];
      this.measureGroup.remove(child);
      disposeSpatialAssetObject3D(child);
    }

    const markerMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });

    if (this.measureStart) {
      const m1 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), markerMat);
      m1.position.copy(this.measureStart);
      this.measureGroup.add(m1);
    }
    if (this.measureEnd) {
      const m2 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), markerMat);
      m2.position.copy(this.measureEnd);
      this.measureGroup.add(m2);
    }
    if (this.measureStart && this.measureEnd) {
      const lineGeo = new THREE.BufferGeometry().setFromPoints([this.measureStart, this.measureEnd]);
      const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xfacc15 }));
      this.measureGroup.add(line);
      const dx = Math.abs(this.measureEnd.x - this.measureStart.x);
      const dy = Math.abs(this.measureEnd.y - this.measureStart.y);
      const dz = Math.abs(this.measureEnd.z - this.measureStart.z);
      const distanceM = Math.hypot(dx, dy, dz);
      this.callbacks.onMeasurementUpdated?.({
        active: true,
        hasStart: true,
        hasEnd: true,
        distanceM: Math.round(distanceM * 100) / 100,
        dx: Math.round(dx * 100) / 100,
        dy: Math.round(dy * 100) / 100,
        dz: Math.round(dz * 100) / 100,
      });
      return;
    }

    this.callbacks.onMeasurementUpdated?.({
      active: this.tool === 'measure',
      hasStart: this.measureStart !== null,
      hasEnd: false,
      distanceM: 0,
      dx: 0,
      dy: 0,
      dz: 0,
    });
  }

  public dispose(): void {
    this.clearGhost();
    if (this.selectionWire) {
      this.helperGroup.remove(this.selectionWire);
      disposeSpatialAssetObject3D(this.selectionWire);
      this.selectionWire = null;
    }
    for (const entry of this.placedMeshes.values()) {
      this.placedGroup.remove(entry.group);
      disposeSpatialAssetObject3D(entry.group);
    }
    this.placedMeshes.clear();
    disposeSpatialAssetObject3D(this.bayStructureGroup);
    disposeSpatialAssetObject3D(this.gridOverlayGroup);
    disposeSpatialAssetObject3D(this.measureGroup);
    this.root.parent?.remove(this.root);
  }
}
