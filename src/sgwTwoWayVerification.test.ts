import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { AdminHarborModal } from './components/AdminHarborModal';
import { OnboardPanel } from './components/OnboardPanel';
import { PdfHologramMeetingModal } from './components/PdfHologramMeetingModal';
import { RadialActionMenu } from './components/RadialActionMenu';
import { SgwBridgePreviewModal } from './components/SgwBridgePreviewModal';
import { SgwEmployeeWorkspaceModal } from './components/SgwEmployeeWorkspaceModal';
import { ShipAssetPreview3D } from './components/ShipAssetPreview3D';
import { isSafeNavigationUrl, isValidSubIdentifier } from './deepLink';
import { mapEmployeesToHarborPeople, mapProjectsToHarborShips } from './mapping';
import { mergeHubModuleChips } from './meta/hubChipModel';
import {
  getPreviewHubRegistry,
  getPreviewHubSummary,
  getPreviewKeyCables,
  getPreviewKeyDrawings,
  getPreviewReportJson,
  getPreviewSearchItems,
} from './meta/hubFixtures';
import { runSgwTwoWayVerification } from './meta/sgwTwoWayVerifier';
import {
  getPreviewDemoEmployees,
  getPreviewDemoPresence,
  getPreviewDemoProjects,
  getPreviewDemoUser,
} from './previewFixtures';
import { buildProjectEntryOptions } from './projectEntryOptions';
import { buildGwanganBridge3D, GWANGAN_BRIDGE_CONFIG } from './scene/gwanganBridge3D';
import { buildHarborPatrolBoats, HARBOR_PATROL_BOAT_ROUTES } from './scene/harborPatrolBoats';
import { buildProjectVessel3D } from './scene/projectVesselTypes';
import { HOME_HARBOR_DECORATIVE_VESSELS } from './scene/sceneryCatalog';
import {
  buildSeastarSkyMonument,
  SEASTAR_MONUMENT_DIMENSIONS,
  SEASTAR_MONUMENT_POSITION,
} from './scene/seastarSkyMonument';
import { normalizePreviewYawDeg } from './scene/shipAssetPreview3D';
import {
  BUILTIN_SHIP_ASSET_CATALOG,
  createProjectFromShipAsset,
  mergeShipAssetLibrary,
  resolveProjectShipSilhouette,
  saveAllHarborShipsAsAssets,
} from './shipAssetCatalog';
import {
  applyShipHullColor,
  applyShipVesselAsset,
  loadAddedProjectShips,
  loadSavedShipAssets,
  loadShipDisplayPrefs,
  normalizeHullColorHex,
  saveAddedProjectShips,
  saveSavedShipAssets,
  saveShipDisplayPrefs,
  type StorageLike,
} from './shipDisplayPrefs';

function createMockMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => (map.has(k) ? map.get(k)! : null),
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function assertEveryButtonHasAriaLabel(html: string, label: string): void {
  const tags = html.match(/<button\b[^>]*>/g) ?? [];
  assert.ok(tags.length > 0, `${label}: expected rendered <button> elements`);
  for (const tag of tags) {
    assert.match(tag, /aria-label="[^"]+"/, `${label}: missing aria-label on ${tag}`);
  }
}

describe('SGW API Two-Way Verification, Rotating Aerial SEASTAR Monument, Admin Ship Editor & Ship Assets', () => {
  it('1) verifies full SGW 11-endpoint API integration & bidirectional presence/hub roundtrip in sgw mode', async () => {
    const nowMs = 1_700_000_000_000;
    const calledEndpoints: Array<{ url: string; method: string; credentials?: string; hasAuth: boolean; bodyPresent: boolean }> = [];
    let heartbeatReceived = false;

    const mockFetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const method = (init?.method ?? 'GET').toUpperCase();
      const headers = new Headers(init?.headers);
      calledEndpoints.push({
        url,
        method,
        credentials: init?.credentials,
        hasAuth: headers.has('Authorization') || headers.has('authorization'),
        bodyPresent: init?.body !== undefined && init?.body !== null,
      });

      const json = (payload: unknown, status = 200) =>
        new Response(JSON.stringify(payload), {
          status,
          headers: { 'content-type': 'application/json' },
        });

      if (url === '/auth/me') {
        return json({
          user: {
            sub: 'emp-001',
            name: '김선박',
            dept: '선체설계팀',
            role: 'manager',
            isPartner: false,
          },
        });
      }
      if (url === '/api/employees') {
        return json({
          employees: [
            { sub: 'emp-001', name: '김선박', dept: '선체설계팀', role: 'manager', isPartner: false },
            { sub: 'emp-002', name: '이해양', dept: '전장설계팀', role: 'designer', isPartner: false },
          ],
        });
      }
      if (url === '/api/presence' && method === 'POST') {
        heartbeatReceived = true;
        return json({ ok: true });
      }
      if (url === '/api/presence' && method === 'GET') {
        return json({
          entries: heartbeatReceived
            ? [
                { sub: 'emp-001', status: 'online', updatedAt: new Date(nowMs).toISOString() },
                { sub: 'emp-002', status: 'away', updatedAt: new Date(nowMs).toISOString() },
              ]
            : [{ sub: 'emp-002', status: 'away', updatedAt: new Date(nowMs).toISOString() }],
        });
      }
      if (url.startsWith('/api/gateway/sedms/projects')) {
        return json({
          status: 'ready',
          projects: [
            {
              id: 'proj01',
              code: 'VSL-01',
              name: '그린 LNG 운반선',
              role: 'manager',
              status: 'active',
              updated_at: '2026-11-28',
            },
          ],
        });
      }
      if (url === '/api/meta/registry') {
        return json(getPreviewHubRegistry());
      }
      if (url.startsWith('/api/meta/hub/summary')) {
        return json(getPreviewHubSummary('proj01', nowMs));
      }
      if (url.startsWith('/api/meta/drawings/key')) {
        return json(getPreviewKeyDrawings('proj01', { nowMs }));
      }
      if (url.startsWith('/api/meta/cables/key')) {
        return json(getPreviewKeyCables('proj01', { nowMs }));
      }
      if (url.startsWith('/api/meta/items/search')) {
        return json(getPreviewSearchItems('proj01', { q: 'DWG', nowMs }));
      }
      if (url.startsWith('/api/meta/reports/generate')) {
        return json(getPreviewReportJson('proj01', 7, nowMs));
      }
      return json({ error: 'not_found' }, 404);
    };

    const report = await runSgwTwoWayVerification({
      runtimeEnv: 'sgw',
      fetchImpl: mockFetch,
      nowMs,
    });

    assert.equal(report.runtimeEnv, 'sgw');
    assert.equal(report.steps.length, 12);
    assert.equal(report.failCount, 0);
    assert.equal(report.passCount, 12);
    assert.equal(report.twoWayPresenceOk, true);
    assert.equal(report.hubRefreshRoundtripOk, true);
    assert.equal(report.s360ApiVerified, true);
    assert.equal(report.accountLinkage.authenticatedSub, 'emp-001');
    assert.equal(report.accountLinkage.systems.length, 5);
    assert.equal(report.securityAudit.allPassed, true);
    assert.equal(report.securityAudit.checks.length, 5);

    // Every single SGW call must enforce same-origin cookie auth and zero Authorization header
    for (const call of calledEndpoints) {
      assert.equal(call.credentials, 'same-origin', `Missing same-origin on ${call.url}`);
      assert.equal(call.hasAuth, false, `Forbidden Authorization header on ${call.url}`);
    }
    const heartbeatCall = calledEndpoints.find(
      (c) => c.url === '/api/presence' && c.method === 'POST',
    );
    assert.ok(heartbeatCall, 'Outbound POST /api/presence heartbeat must execute');
    assert.equal(heartbeatCall.bodyPresent, false, 'POST /api/presence must not send client-claimed identity body');
    assert.ok(
      calledEndpoints.some((c) => c.url.includes('/api/meta/hub/summary') && c.url.includes('refresh=1')),
      'Hub summary verification must send refresh=1 roundtrip',
    );
    assert.ok(
      calledEndpoints.some((c) => c.url.includes('modules=s360')),
      '360 API re-verification must query modules=s360',
    );
  });

  it('2) runs cleanly in preview mode with zero failures and verifies security & 5-system account linkage', async () => {
    const report = await runSgwTwoWayVerification({ runtimeEnv: 'preview', projectId: 'proj01' });
    assert.equal(report.runtimeEnv, 'preview');
    assert.equal(report.steps.length, 12);
    assert.equal(report.failCount, 0);
    assert.equal(report.twoWayPresenceOk, true);
    assert.equal(report.hubRefreshRoundtripOk, true);
    assert.equal(report.s360ApiVerified, true);
    assert.equal(report.accountLinkage.systems.length, 5);
    assert.equal(report.securityAudit.allPassed, true);
  });

  it('3) builds frameless continuously-rotating 360-degree SEASTAR sky sign with zero bottom circle and clickable hitProxy', () => {
    const stubTex = new THREE.DataTexture(new Uint8Array([10, 40, 90, 255]), 1, 1);
    const monument = buildSeastarSkyMonument(stubTex);

    assert.equal(monument.group.position.y, SEASTAR_MONUMENT_POSITION.y);
    assert.ok(monument.baseY >= 40, 'Aerial monument must float high above harbor cranes');
    assert.ok(monument.width >= 50, 'Aerial monument must be large (>= 50m wide)');
    assert.equal(monument.width, SEASTAR_MONUMENT_DIMENSIONS.width);
    assert.equal(monument.hitProxy.userData.seastarSign, true);

    // Zero TorusGeometry halo circles beneath or above the SEASTAR sky banner
    let meshCount = 0;
    let torusCount = 0;
    monument.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        meshCount += 1;
        const mesh = obj as THREE.Mesh;
        assert.equal(mesh.castShadow, false, 'Sky monument must not cast dark shadows on quay');
        if (mesh.geometry instanceof THREE.TorusGeometry) {
          torusCount += 1;
        }
      }
    });
    assert.equal(torusCount, 0, 'Bottom/top circular TorusGeometry rings must be completely removed');
    assert.ok(meshCount >= 12, `Expected rich composite monument (>= 12 meshes), got ${meshCount}`);

    // Continuously rotates 360 degrees in BOTH normal and reducedMotion modes
    const y0 = monument.rotorGroup.rotation.y;
    monument.update(0.1, 1.0, false);
    const y1 = monument.rotorGroup.rotation.y;
    assert.ok(y1 > y0, 'SEASTAR banner rotor must rotate continuously');

    monument.update(0.1, 2.0, true);
    assert.ok(monument.rotorGroup.rotation.y > y1, 'SEASTAR banner must keep rotating 360 degrees continuously');
    assert.equal(monument.group.position.y, monument.baseY, 'Vertical bobbing pauses cleanly under reducedMotion');

    monument.dispose();
    stubTex.dispose();
  });

  it('4) saves ALL harbor ships (project + decorative) as reusable assets and spawns any asset as a new project ship', () => {
    const storage = createMockMemoryStorage();
    const ships = mapProjectsToHarborShips(getPreviewDemoProjects(1_700_000_000_000));
    const bulkResult = saveAllHarborShipsAsAssets(
      [],
      ships,
      HOME_HARBOR_DECORATIVE_VESSELS,
      {},
      [],
      '2026-11-28',
    );

    const expectedTotal = ships.length + HOME_HARBOR_DECORATIVE_VESSELS.length;
    assert.equal(bulkResult.totalSavedCount, expectedTotal);
    assert.equal(bulkResult.newlySavedCount, expectedTotal);

    // Persist & reload assets
    const scope = { sub: 'user01', runtimeEnv: 'sgw' as const };
    saveSavedShipAssets(bulkResult.assets, storage, scope);
    const reloadedAssets = loadSavedShipAssets(storage, scope);
    assert.equal(reloadedAssets.length, expectedTotal);

    // Merged library includes all 13 built-in archetypes + all saved harbor ships
    const library = mergeShipAssetLibrary(reloadedAssets);
    assert.equal(library.length, BUILTIN_SHIP_ASSET_CATALOG.length + expectedTotal);

    // Pick saved "씨스타호" flagship asset and add it as a new project ship
    const seastarAsset = reloadedAssets.find((a) => a.vesselType === 'seastar_flagship');
    assert.ok(seastarAsset, 'Saved assets must include seastar_flagship from harbor');

    const created = createProjectFromShipAsset({
      asset: seastarAsset,
      projectId: 'proj-seastar-09',
      projectCode: 'VSL-09',
      projectName: '신규 씨스타 플래그십 프로젝트',
      role: 'manager',
      status: 'active',
      existingProjectIds: new Set(ships.map((s) => s.id)),
      nowIsoDate: '2026-11-28',
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;

    assert.equal(created.record.vesselType, 'seastar_flagship');
    saveAddedProjectShips([created.record], storage, scope);
    const reloadedProjects = loadAddedProjectShips(storage, scope);
    assert.equal(reloadedProjects.length, 1);
    assert.equal(reloadedProjects[0].id, 'proj-seastar-09');

    // Vessel archetype override resolves via display prefs or added project record
    const prefs = applyShipVesselAsset({}, 'proj01', 'wtiv_jackup');
    assert.equal(resolveProjectShipSilhouette('proj01', 0, prefs), 'wtiv_jackup');
    assert.equal(
      resolveProjectShipSilhouette('proj-seastar-09', 0, {}, reloadedProjects),
      'seastar_flagship',
    );

    // Duplicate ID rejected cleanly
    const dup = createProjectFromShipAsset({
      asset: seastarAsset,
      projectId: 'proj01',
      projectCode: 'VSL-01',
      projectName: '중복 테스트',
      existingProjectIds: new Set(ships.map((s) => s.id)),
    });
    assert.equal(dup.ok, false);
  });

  it('5) hides ship editing from default users in RadialActionMenu, offers selectable SEDMS/hub entry options, and keeps all Admin/Bridge buttons accessible', () => {
    const ships = mapProjectsToHarborShips(getPreviewDemoProjects(1_700_000_000_000));
    const registry = getPreviewHubRegistry();
    const summary = getPreviewHubSummary(ships[0].id);
    const chips = mergeHubModuleChips(registry, summary);

    // Pure option builder honors server-supplied entryUrl and marks planned modules disabled
    const options = buildProjectEntryOptions(ships[0], chips);
    assert.ok(options.some((o) => o.id === 'sedms' && !o.disabled && o.href?.startsWith('/api/sedms-sso')));
    assert.ok(options.some((o) => o.id === 'hub-secms' && !o.disabled));
    assert.ok(options.some((o) => o.id === 'hub-s360' && o.disabled && o.href === null));
    assert.ok(options.some((o) => o.id === 'talk' && !o.disabled));
    assert.ok(options.some((o) => o.id === 'nas' && !o.disabled));
    assert.ok(options.some((o) => o.id === 'bmail' && !o.disabled));

    // Default user RadialActionMenu (canEditShip omitted => false)
    const radialHtml = renderToStaticMarkup(
      React.createElement(RadialActionMenu, {
        target: { kind: 'ship', ship: ships[0], anchor: { x: 640, y: 400 } },
        runtimeEnv: 'preview',
        hubRegistry: registry,
        hubChips: chips,
        onBoardShip: () => {},
        onOpenAdminForShip: () => {},
        onOpenPreviewBridge: () => {},
        onRenameShip: () => ({ ok: true }),
        onRotateShipStep: () => {},
        onPreviewLinkBlocked: () => {},
        onClose: () => {},
      }),
    );
    assert.ok(radialHtml.includes('data-testid="project-entry-options-section"'));
    assert.ok(radialHtml.includes('data-testid="project-entry-launch-btn"'));
    assert.equal(radialHtml.includes('data-testid="ship-rename-toggle"'), false);
    assert.equal(radialHtml.includes('data-testid="ship-rotate-toggle"'), false);
    assertEveryButtonHasAriaLabel(radialHtml, 'RadialActionMenu(default-user)');

    // AdminHarborModal renders all 3 tabs cleanly with explicit aria-labels on every button
    for (const tab of ['ships', 'assets', 'verify'] as const) {
      const adminHtml = renderToStaticMarkup(
        React.createElement(AdminHarborModal, {
          open: true,
          initialTab: tab,
          runtimeEnv: 'preview',
          ships,
          shipDisplayPrefs: {},
          savedShipAssets: [],
          addedProjectShips: [],
          onRenameShip: () => ({ ok: true }),
          onRotateShipStep: () => {},
          onRotateShipAbsolute: () => {},
          onSnapShipParallel: () => {},
          onChangeShipAsset: () => {},
          onChangeShipHullColor: () => {},
          onSaveShipAsAsset: () => {},
          onSaveAllShipsAsAssets: () => {},
          onAddProjectFromAsset: () => ({ ok: true }),
          onRemoveAddedProject: () => {},
          onClose: () => {},
        }),
      );
      assert.ok(adminHtml.includes('data-testid="admin-harbor-modal"'));
      if (tab === 'ships') {
        assert.ok(adminHtml.includes('data-testid="admin-hull-color-picker"'));
        assert.ok(adminHtml.includes('data-testid="admin-hull-color-input"'));
        assert.ok(adminHtml.includes('data-testid="admin-ship-3d-preview"'));
      }
      if (tab === 'assets') {
        assert.ok(adminHtml.includes('data-testid="asset-3d-preview-viewer"'));
      }
      assertEveryButtonHasAriaLabel(adminHtml, `AdminHarborModal(${tab})`);
    }

    // SgwBridgePreviewModal renders target URL & actionable buttons cleanly
    const bridgeHtml = renderToStaticMarkup(
      React.createElement(SgwBridgePreviewModal, {
        target: {
          featureLabel: 'SEDMS 프로젝트(VSL-01)',
          targetUrl: '/api/sedms-sso?return=%2Fproject%2Fproj01',
          projectId: ships[0].id,
          projectName: ships[0].name,
          kind: 'sedms',
        },
        runtimeEnv: 'preview',
        hubRegistry: registry,
        onBoardShip: () => {},
        onOpenReport: () => {},
        onOpenAdminTab: () => {},
        onClose: () => {},
      }),
    );
    assert.ok(bridgeHtml.includes('data-testid="sgw-bridge-preview-modal"'));
    assert.ok(bridgeHtml.includes('/api/sedms-sso?return=%2Fproject%2Fproj01'));
    assertEveryButtonHasAriaLabel(bridgeHtml, 'SgwBridgePreviewModal');
  });

  it('6) persists validated hullColorHex in shipDisplayPrefs and applies custom hull color to 3D vessels', () => {
    const storage = createMockMemoryStorage();
    assert.equal(normalizeHullColorHex('#0f5cc0'), '#0f5cc0');
    assert.equal(normalizeHullColorHex('  #ABCDEF '), '#abcdef');
    assert.equal(normalizeHullColorHex('red'), null);
    assert.equal(normalizeHullColorHex('#12345'), null);

    let prefs = applyShipHullColor({}, 'proj01', '#C4471B');
    assert.equal(prefs.proj01?.hullColorHex, '#c4471b');
    const scope = { sub: 'user01', runtimeEnv: 'sgw' as const };
    saveShipDisplayPrefs(prefs, storage, scope);
    const reloaded = loadShipDisplayPrefs(storage, scope);
    assert.equal(reloaded.proj01?.hullColorHex, '#c4471b');

    // Resetting hullColorHex to null removes the override cleanly
    prefs = applyShipHullColor(reloaded, 'proj01', null);
    assert.equal(prefs.proj01?.hullColorHex, undefined);

    // 3D vessel generator honors hullColorHex override cleanly
    const stubTex = new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1);
    const fakePack = {
      containerRibBump: stubTex,
      containerRibRoughness: stubTex,
    } as unknown as Parameters<typeof buildProjectVessel3D>[1];
    const glowMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const built = buildProjectVessel3D('lng_carrier', fakePack, glowMat, true, '#ff4422');
    const targetColor = new THREE.Color('#ff4422');
    let foundCustomTint = false;
    built.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.MeshStandardMaterial;
      if (mat?.color && mat.color.getHexString() === 'ff4422') {
        foundCustomTint = true;
      }
      const colorAttr = m.geometry?.getAttribute('color');
      if (colorAttr) {
        for (let i = 0; i < colorAttr.count; i += 1) {
          if (
            Math.abs(colorAttr.getX(i) - targetColor.r) < 0.01 &&
            Math.abs(colorAttr.getY(i) - targetColor.g) < 0.01 &&
            Math.abs(colorAttr.getZ(i) - targetColor.b) < 0.01
          ) {
            foundCustomTint = true;
            break;
          }
        }
      }
    });
    assert.equal(foundCustomTint, true, 'Custom hullColorHex must tint ship hull material or baked vertex colors');
    stubTex.dispose();
    glowMat.dispose();

    // Preview yaw angle normalization wraps smoothly across full 360 degrees
    assert.equal(normalizePreviewYawDeg(0), 0);
    assert.equal(normalizePreviewYawDeg(Math.PI), 180);
    assert.equal(normalizePreviewYawDeg(-Math.PI / 2), 270);
  });

  it('7) animates 3 moving small harbor patrol boats back-and-forth and builds realistic Gwangan Bridge', () => {
    const boats = buildHarborPatrolBoats();
    assert.equal(boats.boats.length, HARBOR_PATROL_BOAT_ROUTES.length);
    assert.equal(boats.boats.length, 3);
    const xBefore = boats.boats.map((b) => b.root.position.x);
    boats.update(0.5, 4.5, false);
    const xAfter = boats.boats.map((b) => b.root.position.x);
    assert.ok(
      xAfter.some((x, idx) => Math.abs(x - xBefore[idx]) > 0.5),
      'Small harbor boats must visibly move back and forth over time',
    );
    boats.dispose();

    const bridge = buildGwanganBridge3D();
    assert.equal(bridge.group.position.z, GWANGAN_BRIDGE_CONFIG.z);
    // Open sea is +Z (land/quay is z <= -2.5, outer cruising vessels <= 186m, overview cam = 206m)
    assert.ok(
      GWANGAN_BRIDGE_CONFIG.z >= 300,
      `Gwangan Bridge must span far out over the open sea (z >= 300), got z=${GWANGAN_BRIDGE_CONFIG.z}`,
    );
    let bridgeMeshes = 0;
    bridge.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) bridgeMeshes += 1;
    });
    assert.ok(bridgeMeshes >= 18, `Expected multi-part Gwangan Bridge (>= 18 meshes), got ${bridgeMeshes}`);
    bridge.setThemeMode(true);
    bridge.update(2.5, false);
    bridge.setThemeMode(false);
    bridge.dispose();
  });

  it('8) renders SgwEmployeeWorkspaceModal, PdfHologramMeetingModal, OnboardPanel, and ShipAssetPreview3D with full a11y & security guards', () => {
    // Hardened URL & sub validators
    assert.equal(isSafeNavigationUrl('/api/sedms-sso?return=%2Fproject%2Fproj01'), true);
    assert.equal(isSafeNavigationUrl('javascript:alert(1)'), false);
    const userInfoUrl = `https://acct:pw${String.fromCharCode(64)}example.invalid/`;
    assert.equal(isSafeNavigationUrl(userInfoUrl), false);
    assert.equal(isSafeNavigationUrl('/talk/\u202Espoof'), false);
    assert.equal(isValidSubIdentifier('emp-001'), true);
    assert.equal(isValidSubIdentifier('../admin'), false);

    const nowMs = 1_700_000_000_000;
    const user = getPreviewDemoUser();
    const people = mapEmployeesToHarborPeople(
      getPreviewDemoEmployees(),
      getPreviewDemoPresence(nowMs),
      user.sub,
      nowMs,
    );
    const ships = mapProjectsToHarborShips(getPreviewDemoProjects(nowMs));
    const chips = mergeHubModuleChips(getPreviewHubRegistry(), getPreviewHubSummary(ships[0].id));

    const wsHtml = renderToStaticMarkup(
      React.createElement(SgwEmployeeWorkspaceModal, {
        open: true,
        user,
        runtimeEnv: 'preview',
        people,
        ships,
        shipDisplayPrefs: {},
        hubChips: chips,
        onBoardShip: () => {},
        onOpenPdfHologram: () => {},
        onOpenAdminVerify: () => {},
        onOpenPreviewBridge: () => {},
        onClose: () => {},
      }),
    );
    assert.ok(wsHtml.includes('data-testid="sgw-employee-workspace-modal"'));
    assertEveryButtonHasAriaLabel(wsHtml, 'SgwEmployeeWorkspaceModal');

    const holoHtml = renderToStaticMarkup(
      React.createElement(PdfHologramMeetingModal, {
        open: true,
        ship: ships[0],
        currentUser: user,
        participants: people,
        runtimeEnv: 'preview',
        onClose: () => {},
      }),
    );
    assert.ok(holoHtml.includes('data-testid="pdf-hologram-meeting-modal"'));
    assert.ok(holoHtml.includes('data-testid="pdf-hologram-sheet"'));
    assertEveryButtonHasAriaLabel(holoHtml, 'PdfHologramMeetingModal');

    const onboardHtml = renderToStaticMarkup(
      React.createElement(OnboardPanel, {
        ship: ships[0],
        phase: 'onboard',
        runtimeEnv: 'preview',
        hubRegistry: getPreviewHubRegistry(),
        hubChips: chips,
        onOpenPdfHologram: () => {},
        onPreviewLinkBlocked: () => {},
        onDisembark: () => {},
      }),
    );
    assert.ok(onboardHtml.includes('data-testid="onboard-sedms-permission-badge"'));
    assert.ok(onboardHtml.includes('data-testid="onboard-pdf-hologram-btn"'));
    assertEveryButtonHasAriaLabel(onboardHtml, 'OnboardPanel');

    const previewHtml = renderToStaticMarkup(
      React.createElement(ShipAssetPreview3D, {
        vesselType: 'lng_carrier',
        hullColorHex: '#0f5cc0',
        label: 'LNG 운반선',
      }),
    );
    assert.ok(previewHtml.includes('data-testid="ship-asset-preview-3d"'));
    assertEveryButtonHasAriaLabel(previewHtml, 'ShipAssetPreview3D');
  });
});
