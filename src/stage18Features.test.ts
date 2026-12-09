import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import * as THREE from 'three';
import { PORTAL_BUILDINGS } from './core/navMeshEngine';
import { HUB_BUILDING_LOTS } from './meta/hubBuildingModel';
import { buildProjectVessel3D, type VesselSilhouetteId } from './scene/projectVesselTypes';
import {
  buildSeastarFuturisticTower3D,
  SEASTAR_TOWER_FLOORS,
  SEASTAR_TOWER_FOOTPRINT,
  SEASTAR_TOWER_POSITION,
} from './scene/seastarTower3D';
import type { HarborTexturePack } from './scene/textures';
import {
  applyPeopleNameplateVisibility,
  evaluateShipAccessPermission,
  formatShipRoleLabelKo,
  resolveShipRoleCapabilities,
} from './shipAccessPolicy';
import type { ProjectedLabel } from './scene/harborSceneTypes';

function countTriangles(root: THREE.Object3D): number {
  let tris = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geom = mesh.geometry;
    const count = geom.index ? geom.index.count / 3 : (geom.getAttribute('position')?.count ?? 0) / 3;
    if ((mesh as THREE.InstancedMesh).isInstancedMesh) {
      tris += count * (mesh as THREE.InstancedMesh).count;
    } else {
      tris += count;
    }
  });
  return Math.round(tris);
}

describe('Ship Access Permission Verification Policy (배 접근 권한 확인)', () => {
  const sampleUser = { sub: 'u-1', name: '김엔지니어', role: 'USER' };
  const sampleShip = { id: 'proj01', name: '샘플 LNG선', role: 'MANAGER' };

  it('verifies access in preview mode with role label and capabilities', () => {
    const res = evaluateShipAccessPermission({
      ship: sampleShip,
      user: sampleUser,
      projectsState: 'ready',
      runtimeEnv: 'preview',
    });
    assert.equal(res.status, 'preview');
    assert.equal(res.canBoard, true);
    assert.equal(res.roleLabel, '설계 매니저');
    assert.ok(res.capabilities.includes('결재·승인'));
    assert.ok(res.badgeLabel.includes('설계 매니저'));
  });

  it('marks live SGW server verification cleanly when server confirms role', () => {
    const res = evaluateShipAccessPermission({
      ship: { id: 'proj01', name: '샘플 LNG선', role: 'VIEWER' },
      user: sampleUser,
      projectsState: 'ready',
      runtimeEnv: 'sgw',
      serverState: {
        status: 'verified',
        serverRole: 'DESIGNER',
        checkedAtMs: 1700000000000,
      },
    });
    assert.equal(res.status, 'verified');
    assert.equal(res.canBoard, true);
    assert.equal(res.roleLabel, '설계 담당자');
    assert.ok(res.badgeLabel.includes('서버 권한 확인 완료'));
    assert.ok(res.capabilities.includes('도면 업로드·개정'));
  });

  it('blocks boarding strictly when server returns 403 denied or SEDMS is unmapped', () => {
    const denied = evaluateShipAccessPermission({
      ship: sampleShip,
      user: sampleUser,
      projectsState: 'ready',
      runtimeEnv: 'sgw',
      serverState: {
        status: 'denied',
        serverRole: null,
        checkedAtMs: 1700000000000,
        message: '권한이 없습니다.',
      },
    });
    assert.equal(denied.status, 'denied');
    assert.equal(denied.canBoard, false);
    assert.equal(denied.capabilities.length, 0);

    const unmapped = evaluateShipAccessPermission({
      ship: sampleShip,
      user: sampleUser,
      projectsState: 'unmapped',
      runtimeEnv: 'sgw',
    });
    assert.equal(unmapped.status, 'unmapped');
    assert.equal(unmapped.canBoard, false);
  });

  it('blocks boarding when ship has no assigned role or user is unauthenticated', () => {
    const noRole = evaluateShipAccessPermission({
      ship: { id: 'proj02', name: '미할당 선박', role: '' },
      user: sampleUser,
      projectsState: 'ready',
      runtimeEnv: 'sgw',
    });
    assert.equal(noRole.status, 'denied');
    assert.equal(noRole.canBoard, false);

    const noUser = evaluateShipAccessPermission({
      ship: sampleShip,
      user: null,
      projectsState: 'ready',
      runtimeEnv: 'sgw',
    });
    assert.equal(noUser.status, 'denied');
    assert.equal(noUser.canBoard, false);
    assert.equal(formatShipRoleLabelKo('REVIEWER'), '검토자');
    assert.ok(resolveShipRoleCapabilities('VIEWER').includes('도면 조회'));
  });
});

describe('People Nameplate Visibility Toggle Policy (사람 이름표 보기/끄기)', () => {
  const mixedLabels: ProjectedLabel[] = [
    {
      id: 'ship:proj01',
      text: '샘플 LNG선',
      kind: 'ship',
      x: 300,
      y: 400,
      visible: true,
      showText: false,
      distance: 110,
    },
    {
      id: 'person:u-1',
      text: '김설계',
      subText: '선장설계',
      kind: 'person-online',
      x: 520,
      y: 360,
      visible: true,
      showText: true,
      distance: 42,
    },
    {
      id: 'person:u-2',
      text: '박검토',
      subText: '품질팀',
      kind: 'person-away',
      x: 610,
      y: 365,
      visible: true,
      showText: true,
      distance: 55,
    },
    {
      id: 'portal:talk',
      text: 'SGTALK',
      kind: 'portal',
      x: 410,
      y: 280,
      visible: true,
      showText: true,
      distance: 85,
    },
  ];

  it('retains all person nameplates when showPeopleNameplates is true', () => {
    const visible = applyPeopleNameplateVisibility(mixedLabels, true);
    assert.equal(visible.length, 4);
    assert.equal(visible.filter((l) => l.id.startsWith('person:')).length, 2);
  });

  it('hides every person nameplate when showPeopleNameplates is false while keeping ship & portal markers', () => {
    const hidden = applyPeopleNameplateVisibility(mixedLabels, false);
    assert.equal(hidden.length, 2);
    assert.equal(hidden.some((l) => l.id.startsWith('person:')), false);
    assert.ok(hidden.some((l) => l.id === 'ship:proj01'));
    assert.ok(hidden.some((l) => l.id === 'portal:talk'));
  });
});

describe('7-Story Futuristic SEASTAR HQ Tower (씨스타 7층 미래지향적 건물)', () => {
  it('constructs exactly 7 architectural floors grounded cleanly at rear central site', () => {
    const tower = buildSeastarFuturisticTower3D(null, false);
    assert.equal(tower.floorCount, SEASTAR_TOWER_FLOORS);
    assert.equal(tower.floorCount, 7);

    const floorGroups = tower.group.children.filter((c) => c.name.startsWith('seastar_tower_floor_'));
    assert.equal(floorGroups.length, 7);
    assert.deepEqual(
      floorGroups.map((f) => f.userData.floorNumber),
      [1, 2, 3, 4, 5, 6, 7],
    );

    // Check grounded elevation & non-overlapping placement relative to portal buildings and hub lots
    assert.equal(tower.group.position.x, SEASTAR_TOWER_POSITION.x);
    assert.equal(tower.group.position.y, SEASTAR_TOWER_POSITION.y);
    assert.equal(tower.group.position.z, SEASTAR_TOWER_POSITION.z);
    assert.ok(tower.totalHeight >= 27, '7-story tower must rise prominently above harbor buildings');

    for (const portal of PORTAL_BUILDINGS) {
      const overlaps =
        portal.centerX > SEASTAR_TOWER_FOOTPRINT.minX - 6 &&
        portal.centerX < SEASTAR_TOWER_FOOTPRINT.maxX + 6 &&
        portal.centerZ > SEASTAR_TOWER_FOOTPRINT.minZ - 6 &&
        portal.centerZ < SEASTAR_TOWER_FOOTPRINT.maxZ + 6;
      assert.equal(overlaps, false, `Tower must not overlap portal building ${portal.id}`);
    }

    for (const lot of HUB_BUILDING_LOTS) {
      const overlaps =
        lot.centerX > SEASTAR_TOWER_FOOTPRINT.minX - 5 &&
        lot.centerX < SEASTAR_TOWER_FOOTPRINT.maxX + 5 &&
        lot.centerZ > SEASTAR_TOWER_FOOTPRINT.minZ - 5 &&
        lot.centerZ < SEASTAR_TOWER_FOOTPRINT.maxZ + 5;
      assert.equal(overlaps, false, `Tower must not overlap hub building lot ${lot.lotId}`);
    }

    // Animation update and disposal must succeed cleanly with zero errors
    tower.update(0.016, 2.5, false);
    tower.dispose();
  });
});

describe('Enhanced Procedural 3D Ship Model Details (선박 모델 디테일 추가)', () => {
  it('builds detailed hull, bridge, radome, and cargo geometry while preserving superstructure separation', () => {
    const stubTex = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1);
    const stubPack = {
      containerRibBump: stubTex,
      containerRibRoughness: stubTex,
    } as unknown as HarborTexturePack;
    const glowMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2 });

    const silhouettes: VesselSilhouetteId[] = [
      'seastar_flagship',
      'lng_carrier',
      'container_ship',
      'bulk_carrier',
      'vlcc_tanker',
    ];

    for (const vesselType of silhouettes) {
      const vessel = buildProjectVessel3D(vesselType, stubPack, glowMat, false);
      const tris = countTriangles(vessel);
      assert.ok(tris > 1200, `${vesselType} should have rich detailed triangle geometry (got ${tris})`);

      const superGroup = vessel.getObjectByName('ship_superstructure');
      assert.ok(superGroup, `${vesselType} must retain ship_superstructure group for occlusion fading`);
    }

    stubTex.dispose();
    glowMat.dispose();
  });
});
