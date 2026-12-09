import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AccessibleListView } from './components/AccessibleListView';
import {
  buildSedmsProjectUrl,
  resolveLogoutRedirect,
  tryBuildHref,
} from './deepLink';
import { mapProjectsToHarborShips, type HarborShip } from './mapping';
import { getPreviewDemoUser } from './previewFixtures';
import { fetchSedmsProjects, resetProjectsCache } from './sgwAdapter';
import {
  ADDED_PROJECTS_STORAGE_KEY,
  buildScopedStorageKey,
  loadAddedProjectShips,
  loadSavedShipAssets,
  loadShipDisplayPrefs,
  resolveScopedStorageKey,
  saveAddedProjectShips,
  saveSavedShipAssets,
  saveShipDisplayPrefs,
  SHIP_ASSETS_STORAGE_KEY,
  SHIP_DISPLAY_PREFS_STORAGE_KEY,
  type StorageLike,
} from './shipDisplayPrefs';

function createTrackedStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial));
  let reads = 0;
  let writes = 0;
  let removes = 0;
  const store: StorageLike = {
    getItem: (k) => {
      reads += 1;
      return map.has(k) ? map.get(k)! : null;
    },
    setItem: (k, v) => {
      writes += 1;
      map.set(k, v);
    },
    removeItem: (k) => {
      removes += 1;
      map.delete(k);
    },
  };
  return {
    store,
    map,
    get counts() {
      return { reads, writes, removes };
    },
  };
}

describe('Stage 17 — 2nd review defect hardening (A: malformed project IDs, B: per-sub storage, C: logout fallback)', () => {
  it('A1) drops malformed project IDs at the gateway boundary and logs only dropped count without raw values', async () => {
    resetProjectsCache();
    const tooLongId = 'a'.repeat(129);
    const badIds = ['../x', 'a b', '', tooLongId, '.hidden'];

    const warnMessages: string[] = [];
    const origWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      warnMessages.push(args.map(String).join(' '));
    };

    try {
      const res = await fetchSedmsProjects({
        runtimeEnv: 'sgw',
        forceRefresh: true,
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              mapped: true,
              projects: [
                ...badIds.map((id, idx) => ({
                  id,
                  code: `BAD-${idx}`,
                  name: `잘못된 선박 ${idx}`,
                  role: 'viewer',
                  status: 'active',
                })),
                {
                  id: 'proj01',
                  code: 'VSL-01',
                  name: '정상 운반선',
                  role: 'manager',
                  status: 'active',
                  updated_at: '2026-11-28',
                },
              ],
            }),
            { status: 200, headers: { 'content-type': 'application/json' } },
          ),
      });

      assert.equal(res.status, 'ready');
      assert.equal(res.projects.length, 1);
      assert.equal(res.projects[0].id, 'proj01');
      assert.equal(warnMessages.length, 1);
      assert.ok(warnMessages[0].includes('5'), 'Warning must include the dropped count (5)');
      for (const bad of ['../x', 'a b', '.hidden', tooLongId]) {
        assert.equal(
          warnMessages[0].includes(bad),
          false,
          'Warning must NOT print raw invalid ID content',
        );
      }
    } finally {
      console.warn = origWarn;
    }
  });

  it('A2) tryBuildHref returns null on malformed IDs and valid URL on normal IDs', () => {
    const tooLongId = 'a'.repeat(129);
    for (const badId of ['../x', 'a b', '', tooLongId, '.hidden']) {
      assert.equal(tryBuildHref(buildSedmsProjectUrl, badId), null);
    }
    assert.equal(
      tryBuildHref(buildSedmsProjectUrl, 'proj01'),
      '/api/sedms-sso?return=%2Fproject%2Fproj01',
    );
    assert.equal(
      tryBuildHref(() => 'javascript:alert(1)', 'proj01'),
      null,
    );
  });

  it('A3) AccessibleListView SSR does not throw when a malformed-ID ship is mixed in, disables only its link, and renders valid ships normally', () => {
    const validShip = mapProjectsToHarborShips([
      {
        id: 'proj01',
        code: 'VSL-01',
        name: '정상 선박 알파',
        role: 'manager',
        status: 'active',
        updated_at: '2026-11-28',
      },
    ])[0];

    const brokenShip: HarborShip = {
      ...validShip,
      id: '../x',
      code: 'BAD-01',
      name: '비정상 ID 선박',
      berthLabel: 'B-02',
    };

    const html = renderToStaticMarkup(
      React.createElement(AccessibleListView, {
        user: getPreviewDemoUser(),
        runtimeEnv: 'sgw',
        ships: [brokenShip, validShip],
        projectsState: 'ready',
        projectsMessage: '',
        people: [],
        webglSupported: true,
        onRefreshProjects: () => {},
        onSelectShip: () => {},
        onSelectPerson: () => {},
        onPreviewLinkBlocked: () => {},
      }),
    );

    assert.ok(html.includes('정상 선박 알파'));
    assert.ok(html.includes('href="/api/sedms-sso?return=%2Fproject%2Fproj01"'));
    assert.ok(html.includes('비정상 ID 선박'));
    assert.ok(html.includes('링크 없음'));
    assert.ok(html.includes('disabled=""'));
    assert.ok(html.includes('aria-label="비정상 ID 선박 SEDMS 링크 없음"'));
  });

  it('B1) buildScopedStorageKey isolates users u1 vs u2, encodes special chars, and performs 0 reads/writes when sub is missing', () => {
    const keyU1 = buildScopedStorageKey(ADDED_PROJECTS_STORAGE_KEY, 'u1');
    const keyU2 = buildScopedStorageKey(ADDED_PROJECTS_STORAGE_KEY, 'u2');
    assert.equal(keyU1, `${ADDED_PROJECTS_STORAGE_KEY}:u1`);
    assert.equal(keyU2, `${ADDED_PROJECTS_STORAGE_KEY}:u2`);
    assert.notEqual(keyU1, keyU2);

    const encodedKey = buildScopedStorageKey(SHIP_DISPLAY_PREFS_STORAGE_KEY, 'dept/u 1');
    assert.equal(encodedKey, `${SHIP_DISPLAY_PREFS_STORAGE_KEY}:dept%2Fu%201`);

    assert.equal(buildScopedStorageKey(ADDED_PROJECTS_STORAGE_KEY, null), null);
    assert.equal(buildScopedStorageKey(ADDED_PROJECTS_STORAGE_KEY, undefined), null);
    assert.equal(buildScopedStorageKey(ADDED_PROJECTS_STORAGE_KEY, '   '), null);
    assert.equal(
      resolveScopedStorageKey(ADDED_PROJECTS_STORAGE_KEY, { sub: null, runtimeEnv: 'sgw' }),
      null,
    );

    const tracked = createTrackedStorage({
      [ADDED_PROJECTS_STORAGE_KEY]: JSON.stringify([
        { id: 'proj-legacy', code: 'L-01', name: '이전 공용 선박', vesselType: 'lng_carrier' },
      ]),
    });

    assert.deepEqual(loadAddedProjectShips(tracked.store, { sub: null, runtimeEnv: 'sgw' }), []);
    assert.deepEqual(loadShipDisplayPrefs(tracked.store, { sub: null, runtimeEnv: 'sgw' }), {});
    assert.deepEqual(loadSavedShipAssets(tracked.store, { sub: null, runtimeEnv: 'sgw' }), []);
    assert.equal(
      saveAddedProjectShips(
        [
          {
            id: 'proj-new',
            code: 'N-01',
            name: '신규',
            role: 'manager',
            status: 'active',
            updated_at: '2026-11-28',
            vesselType: 'lng_carrier',
            assetId: 'asset-1',
          },
        ],
        tracked.store,
        { sub: null, runtimeEnv: 'sgw' },
      ),
      false,
    );
    assert.equal(saveShipDisplayPrefs({ proj01: { customName: '테스트' } }, tracked.store, { sub: null, runtimeEnv: 'sgw' }), false);
    assert.equal(saveSavedShipAssets([], tracked.store, { sub: null, runtimeEnv: 'sgw' }), false);
    assert.equal(tracked.counts.reads, 0, 'Must perform 0 reads when sub is unknown');
    assert.equal(tracked.counts.writes, 0, 'Must perform 0 writes when sub is unknown');
    assert.equal(tracked.counts.removes, 0, 'Must never delete legacy data');
  });

  it('B2) in sgw runtime: ignores legacy unscoped keys without deleting them, and isolates saved records between sub u1 and u2', () => {
    const legacyAdded = JSON.stringify([
      {
        id: 'proj-legacy-01',
        code: 'LEG-01',
        name: '예전 공용 선박',
        role: 'manager',
        status: 'active',
        updated_at: '2026-11-28',
        vesselType: 'lng_carrier',
        assetId: 'asset-builtin-lng_carrier',
      },
    ]);
    const legacyPrefs = JSON.stringify({ proj01: { customName: '예전 공용 이름' } });
    const legacyAssets = JSON.stringify([
      {
        assetId: 'asset-legacy',
        name: '예전 공용 에셋',
        vesselType: 'lng_carrier',
        defaultYawDeg: 90,
        sourceKind: 'custom',
        savedAt: '2026-11-28',
      },
    ]);

    const tracked = createTrackedStorage({
      [ADDED_PROJECTS_STORAGE_KEY]: legacyAdded,
      [SHIP_DISPLAY_PREFS_STORAGE_KEY]: legacyPrefs,
      [SHIP_ASSETS_STORAGE_KEY]: legacyAssets,
    });

    const scopeU1 = { sub: 'u1', runtimeEnv: 'sgw' as const };
    const scopeU2 = { sub: 'u2', runtimeEnv: 'sgw' as const };

    // Legacy unscoped keys are NOT read in sgw runtime and NOT deleted
    assert.deepEqual(loadAddedProjectShips(tracked.store, scopeU1), []);
    assert.deepEqual(loadShipDisplayPrefs(tracked.store, scopeU1), {});
    assert.deepEqual(loadSavedShipAssets(tracked.store, scopeU1), []);
    assert.equal(tracked.map.get(ADDED_PROJECTS_STORAGE_KEY), legacyAdded);
    assert.equal(tracked.map.get(SHIP_DISPLAY_PREFS_STORAGE_KEY), legacyPrefs);
    assert.equal(tracked.map.get(SHIP_ASSETS_STORAGE_KEY), legacyAssets);
    assert.equal(tracked.counts.removes, 0);

    // Save under u1 -> visible to u1, completely empty for u2
    assert.equal(
      saveAddedProjectShips(
        [
          {
            id: 'proj-u1-01',
            code: 'U1-01',
            name: '직원1 전용 선박',
            role: 'manager',
            status: 'active',
            updated_at: '2026-11-28',
            vesselType: 'lng_carrier',
            assetId: 'asset-builtin-lng_carrier',
          },
        ],
        tracked.store,
        scopeU1,
      ),
      true,
    );
    assert.equal(saveShipDisplayPrefs({ proj01: { customName: '직원1 표시명' } }, tracked.store, scopeU1), true);
    assert.equal(
      saveSavedShipAssets(
        [
          {
            assetId: 'asset-u1',
            name: '직원1 에셋',
            vesselType: 'lng_carrier',
            defaultYawDeg: 90,
            sourceKind: 'custom',
            savedAt: '2026-11-28',
          },
        ],
        tracked.store,
        scopeU1,
      ),
      true,
    );

    assert.equal(loadAddedProjectShips(tracked.store, scopeU1).length, 1);
    assert.equal(loadShipDisplayPrefs(tracked.store, scopeU1).proj01?.customName, '직원1 표시명');
    assert.equal(loadSavedShipAssets(tracked.store, scopeU1).length, 1);

    assert.deepEqual(loadAddedProjectShips(tracked.store, scopeU2), []);
    assert.deepEqual(loadShipDisplayPrefs(tracked.store, scopeU2), {});
    assert.deepEqual(loadSavedShipAssets(tracked.store, scopeU2), []);
  });

  it('C) resolveLogoutRedirect returns / on POST logout success and /auth/logout GET fallback on failure', () => {
    assert.equal(resolveLogoutRedirect(true), '/');
    assert.equal(resolveLogoutRedirect(false), '/auth/logout');
  });
});
