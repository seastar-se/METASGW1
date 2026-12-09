import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HudHubStatusStrip } from './components/HudHubStatusStrip';
import type { HubModuleChipItem } from './meta/hubChipModel';
import { fetchSedmsProjects, resetProjectsCache } from './sgwAdapter';
import {
  ADDED_PROJECTS_STORAGE_KEY,
  applyShipCustomName,
  applyShipCustomYaw,
  applyShipHullColor,
  applyShipVesselAsset,
  isSafeShipPrefKey,
  loadAddedProjectShips,
  loadShipDisplayPrefs,
  SHIP_DISPLAY_PREFS_STORAGE_KEY,
  type StorageLike,
} from './shipDisplayPrefs';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const map = new Map<string, string>(Object.entries(initial));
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

describe('SGW integration & security hardening regression checks', () => {
  it('1) blocks prototype-polluting keys and malformed IDs in shipDisplayPrefs loaders and mutators', () => {
    assert.equal(isSafeShipPrefKey('proj01'), true);
    assert.equal(isSafeShipPrefKey('deco-seastar-hero'), true);
    assert.equal(isSafeShipPrefKey('__proto__'), false);
    assert.equal(isSafeShipPrefKey('constructor'), false);
    assert.equal(isSafeShipPrefKey('prototype'), false);
    assert.equal(isSafeShipPrefKey('../admin'), false);

    const poisonedPrefsJson =
      '{"__proto__":{"customName":"pwn","yawDeg":45},"constructor":{"customName":"bad"},"../escape":{"customName":"bad2"},"proj01":{"customName":"안전 선박","yawDeg":90}}';
    const scope = { sub: 'user01', runtimeEnv: 'sgw' as const };
    const storage = createMemoryStorage({
      [`${SHIP_DISPLAY_PREFS_STORAGE_KEY}:user01`]: poisonedPrefsJson,
      [`${ADDED_PROJECTS_STORAGE_KEY}:user01`]: JSON.stringify([
        { id: '../admin', code: 'BAD', name: 'Bad Proj', vesselType: 'lng_carrier' },
        { id: '__proto__', code: 'BAD2', name: 'Proto Proj', vesselType: 'lng_carrier' },
        { id: 'proj-safe-01', code: 'SAFE-01', name: '정상 프로젝트', vesselType: 'lng_carrier' },
      ]),
    });

    const prefs = loadShipDisplayPrefs(storage, scope);
    assert.equal(Object.getPrototypeOf(prefs), Object.prototype);
    assert.equal(Object.prototype.hasOwnProperty.call(prefs, '__proto__'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(prefs, 'constructor'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(prefs, '../escape'), false);
    assert.deepEqual(Object.keys(prefs), ['proj01']);
    assert.equal(prefs.proj01?.customName, '안전 선박');

    // Mutators refuse forbidden keys without modifying object prototype
    const badRename = applyShipCustomName(prefs, '__proto__', '변경 시도');
    assert.equal(badRename.ok, false);

    const afterBadYaw = applyShipCustomYaw(prefs, 'constructor', 45);
    assert.deepEqual(Object.keys(afterBadYaw), ['proj01']);

    const afterBadAsset = applyShipVesselAsset(prefs, 'prototype', 'lng_carrier');
    assert.deepEqual(Object.keys(afterBadAsset), ['proj01']);

    const afterBadColor = applyShipHullColor(prefs, '../admin', '#1e3a5f');
    assert.deepEqual(Object.keys(afterBadColor), ['proj01']);

    // Added project loader rejects traversal & prototype-polluting IDs
    const added = loadAddedProjectShips(storage, scope);
    assert.equal(added.length, 1);
    assert.equal(added[0].id, 'proj-safe-01');
  });

  it('2) rejects malformed or path-traversal project IDs from /api/gateway/sedms/projects in sgw mode', async () => {
    resetProjectsCache();
    const res = await fetchSedmsProjects({
      runtimeEnv: 'sgw',
      forceRefresh: true,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            mapped: true,
            projects: [
              { id: '../admin', code: 'BAD', name: 'Traversal Project', role: 'viewer', status: 'active' },
              { id: '__proto__', code: 'PROTO', name: 'Proto Project', role: 'viewer', status: 'active' },
              { id: 'proj/nested', code: 'SLASH', name: 'Slash Project', role: 'viewer', status: 'active' },
              { id: 'proj01', code: 'VSL-01', name: '정상 선박 프로젝트', role: 'manager', status: 'active' },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
    });

    assert.equal(res.status, 'ready');
    assert.equal(res.projects.length, 1);
    assert.equal(res.projects[0].id, 'proj01');
  });

  it('3) neutralizes unsafe entryUrl schemes inside HudHubStatusStrip at render time', () => {
    const chips: HubModuleChipItem[] = [
      {
        moduleId: 'sedms',
        name: 'SEDMS',
        status: 'active',
        statusLabel: '정상',
        summaryText: '도면 정상',
        tooltipText: 'SEDMS 정상',
        entryUrl: '/api/sedms-sso?return=%2Fprojects',
        disabled: false,
        disabledReason: null,
        kpi: {},
        updatedAt: null,
      },
      {
        moduleId: 'secms',
        name: 'SEcMS',
        status: 'active',
        statusLabel: '정상',
        summaryText: '케이블',
        tooltipText: 'SEcMS',
        entryUrl: 'javascript:alert(1)',
        disabled: false,
        disabledReason: null,
        kpi: {},
        updatedAt: null,
      },
      {
        moduleId: 's360',
        name: '360°',
        status: 'active',
        statusLabel: '정상',
        summaryText: '파노라마',
        tooltipText: '360',
        entryUrl: '//untrusted.example.invalid/redirect',
        disabled: false,
        disabledReason: null,
        kpi: {},
        updatedAt: null,
      },
    ];

    const html = renderToStaticMarkup(
      React.createElement(HudHubStatusStrip, {
        chips,
        runtimeEnv: 'sgw',
        onPreviewLinkBlocked: () => {},
      }),
    );

    assert.ok(html.includes('href="/api/sedms-sso?return=%2Fprojects"'));
    assert.equal(html.includes('javascript:alert'), false);
    assert.equal(html.includes('//untrusted.example.invalid'), false);
  });

  it('4) enforces isSafeNavigationUrl before window.location.replace for auth redirect targets', () => {
    for (const relPath of ['src/App.tsx', 'src/components/OnboardPanel.tsx']) {
      const code = readFileSync(resolve(process.cwd(), relPath), 'utf8');
      assert.equal(
        /window\.location\.replace\(\s*res\.redirectUrl\s*\?\?/.test(code),
        false,
        `${relPath} must validate res.redirectUrl with isSafeNavigationUrl before redirecting`,
      );
    }
  });
});
