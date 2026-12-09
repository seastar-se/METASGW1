import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AdminHarborModal } from './components/AdminHarborModal';
import { AuthGateOverlay } from './components/HarborOverlays';
import { HudTopBar } from './components/HudTopBar';
import { PdfHologramMeetingModal } from './components/PdfHologramMeetingModal';
import { SgwEmployeeWorkspaceModal } from './components/SgwEmployeeWorkspaceModal';
import {
  resolveLogoutRedirect,
  SGW_LOGIN_REDIRECT_URL,
  SGW_LOGOUT_FALLBACK_URL,
  SGW_LOGOUT_REDIRECT_URL,
} from './deepLink';
import { mapEmployeesToHarborPeople, mapProjectsToHarborShips } from './mapping';
import type { HubModuleChipItem } from './meta/hubChipModel';
import {
  getPreviewDemoEmployees,
  getPreviewDemoPresence,
  getPreviewDemoProjects,
  getPreviewDemoUser,
} from './previewFixtures';
import { PREVIEW_DEMO_BANNER_TEXT } from './runtimeEnv';
import { fetchAuthMe, postAuthLogout } from './sgwAdapter';

const TEST_USER = getPreviewDemoUser();
const TEST_SHIPS = mapProjectsToHarborShips(getPreviewDemoProjects());
const TEST_PEOPLE = mapEmployeesToHarborPeople(
  getPreviewDemoEmployees(),
  getPreviewDemoPresence(),
  TEST_USER.sub,
);

const TEST_HUB_CHIPS: HubModuleChipItem[] = [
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
];

describe('Stage 13 — SGW Kakao-only login & session policy', () => {
  it('redirects /auth/me 401 to /?next=/meta/ and renders AuthGateOverlay login link without password inputs', async () => {
    const calledUrls: string[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      calledUrls.push(String(input));
      assert.equal(init?.credentials, 'same-origin');
      assert.equal(init?.cache, 'no-store');
      return new Response('Unauthorized', { status: 401 });
    };

    const res = await fetchAuthMe({ runtimeEnv: 'sgw', fetchImpl: mockFetch });
    assert.deepEqual(calledUrls, ['/auth/me']);
    assert.equal(res.status, 'unauthenticated');
    assert.equal(res.redirectUrl, '/?next=/meta/');
    assert.equal(SGW_LOGIN_REDIRECT_URL, '/?next=/meta/');

    const gateHtml = renderToStaticMarkup(
      React.createElement(AuthGateOverlay, {
        status: 'unauthenticated',
        errorCode: 'unauthorized',
        onRetry: () => {},
      }),
    );
    assert.ok(
      gateHtml.includes('href="/?next=/meta/"'),
      'AuthGateOverlay login button must link strictly to /?next=/meta/',
    );
    assert.equal(
      /type=["']password["']/i.test(gateHtml),
      false,
      'AuthGateOverlay must never render a password input',
    );
  });

  it('sends POST /api/auth/logout with same-origin cookie and redirects to SGW home (/)', async () => {
    const calls: Array<{
      url: string;
      method?: string;
      credentials?: RequestCredentials;
      body?: unknown;
    }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      calls.push({
        url: String(input),
        method: init?.method,
        credentials: init?.credentials,
        body: init?.body,
      });
      const headers = new Headers(init?.headers);
      assert.equal(headers.has('Authorization'), false);
      return new Response(null, { status: 204 });
    };

    const ok = await postAuthLogout({ runtimeEnv: 'sgw', fetchImpl: mockFetch });
    assert.equal(ok, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, '/api/auth/logout');
    assert.equal(calls[0].method, 'POST');
    assert.equal(calls[0].credentials, 'same-origin');
    assert.equal(calls[0].body, undefined);
    assert.equal(SGW_LOGOUT_REDIRECT_URL, '/');
    assert.equal(SGW_LOGOUT_FALLBACK_URL, '/auth/logout');
    assert.equal(resolveLogoutRedirect(true), '/');
    assert.equal(resolveLogoutRedirect(false), '/auth/logout');

    const appSource = readFileSync(resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    assert.ok(
      appSource.includes('await postAuthLogout({ runtimeEnv });'),
      'App logout handler must call postAuthLogout',
    );
    assert.ok(
      appSource.includes('window.location.replace(resolveLogoutRedirect(ok));'),
      'App logout handler must redirect via resolveLogoutRedirect(ok) (/ on success, /auth/logout on failure)',
    );
  });

  it('displays SGW session name, dept, role and updated Kakao-login preview banner in HudTopBar', () => {
    assert.equal(
      PREVIEW_DEMO_BANNER_TEXT,
      '데모 — 가명 데이터 · 실제 사용은 SGW 에서 카카오 로그인',
    );

    const previewHtml = renderToStaticMarkup(
      React.createElement(HudTopBar, {
        user: TEST_USER,
        runtimeEnv: 'preview',
        viewMode: '3d',
        webglSupported: true,
        lowSpecMode: false,
        darkTheme: false,
        cameraPreset: 'harbor',
        onlineCount: 3,
        projectCount: 4,
        onToggleViewMode: () => {},
        onToggleLowSpec: () => {},
        onToggleTheme: () => {},
        onCycleCamera: () => {},
        onZoom: () => {},
        onLogout: () => {},
        onPreviewLinkBlocked: () => {},
      }),
    );

    assert.ok(previewHtml.includes('data-testid="hud-user-badge"'));
    assert.ok(previewHtml.includes('data-testid="hud-user-name"'));
    assert.ok(previewHtml.includes('data-testid="hud-user-dept"'));
    assert.ok(previewHtml.includes('data-testid="hud-user-role"'));
    assert.ok(previewHtml.includes(TEST_USER.name));
    assert.ok(previewHtml.includes(TEST_USER.dept));
    assert.ok(previewHtml.includes(TEST_USER.role));
    assert.ok(previewHtml.includes('본사'));
    assert.ok(previewHtml.includes('데모 — 가명 데이터 · 실제 사용은 SGW 에서 카카오 로그인'));
    assert.ok(previewHtml.includes('data-testid="hud-user-badge-mobile"'));
    assert.ok(previewHtml.includes('data-testid="preview-demo-badge-mobile"'));
  });

  it('keeps all SGW navigation links in workspace, hologram/SGMEET, and admin modals strictly same-origin or server-provided', () => {
    const workspaceHtml = renderToStaticMarkup(
      React.createElement(SgwEmployeeWorkspaceModal, {
        open: true,
        user: TEST_USER,
        runtimeEnv: 'sgw',
        people: TEST_PEOPLE,
        ships: TEST_SHIPS,
        shipDisplayPrefs: {},
        hubChips: TEST_HUB_CHIPS,
        onBoardShip: () => {},
        onOpenPdfHologram: () => {},
        onOpenAdminVerify: () => {},
        onOpenPreviewBridge: () => {},
        onClose: () => {},
      }),
    );

    const hologramHtml = renderToStaticMarkup(
      React.createElement(PdfHologramMeetingModal, {
        open: true,
        ship: TEST_SHIPS[0] ?? null,
        initialDocument: null,
        currentUser: TEST_USER,
        participants: TEST_PEOPLE,
        runtimeEnv: 'sgw',
        onClose: () => {},
      }),
    );

    const adminHtml = renderToStaticMarkup(
      React.createElement(AdminHarborModal, {
        open: true,
        initialTab: 'ships',
        runtimeEnv: 'sgw',
        ships: TEST_SHIPS,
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

    const hrefRegex = /href="([^"]+)"/g;
    for (const [label, html] of [
      ['SgwEmployeeWorkspaceModal', workspaceHtml],
      ['PdfHologramMeetingModal', hologramHtml],
      ['AdminHarborModal', adminHtml],
    ] as const) {
      const hrefs = [...html.matchAll(hrefRegex)].map((m) => m[1]);
      assert.ok(hrefs.length > 0, `${label} should render at least one SGW navigation link`);
      for (const href of hrefs) {
        const isAllowed =
          (href.startsWith('/') && !href.startsWith('//')) || href.startsWith('bmail://');
        assert.equal(isAllowed, true, `${label} rendered non-same-origin link "${href}"`);
      }
      assert.equal(
        /type=["']password["']/i.test(html),
        false,
        `${label} must not render password input`,
      );
    }
  });
});
