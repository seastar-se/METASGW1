import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AuthGateOverlay } from './components/HarborOverlays';
import { OnboardPanel, type ProjectSpaceTabId } from './components/OnboardPanel';
import {
  extractSedmsProjectIdFromUrl,
  getSedmsWorkspaceWindowName,
  navigateSafely,
  openSedmsWorkspaceTab,
} from './deepLink';
import { mapEmployeesToHarborPeople, mapProjectsToHarborShips } from './mapping';
import { mergeHubModuleChips } from './meta/hubChipModel';
import {
  getPreviewHubRegistry,
  getPreviewHubSummary,
  getPreviewKeyCables,
  getPreviewKeyDrawings,
  getPreviewProjectOverview,
  getPreviewReportJson,
} from './meta/hubFixtures';
import {
  PROJECT_OVERVIEW_PLANNED_MESSAGE,
  PROJECT_TEAM_EMPTY_MESSAGE,
  type MetaCablesKeyResponse,
  type MetaDrawingsKeyResponse,
} from './meta/hubTypes';
import { DRAWINGS_URGENT_UNSUPPORTED_MESSAGE } from './meta/keyItemsModel';
import { fetchMetaProjectOverview } from './meta/metaClient';
import {
  getPreviewDemoEmployees,
  getPreviewDemoPresence,
  getPreviewDemoProjects,
} from './previewFixtures';
import {
  buildBoardingHistoryState,
  readBoardedShipIdFromHistoryState,
  removeOpenSedmsWorkspace,
  shouldPlayEntranceDescent,
  shouldShowWorldEntryGate,
  upsertOpenSedmsWorkspace,
} from './worldEntryState';

const TEST_SHIPS = mapProjectsToHarborShips(getPreviewDemoProjects());
const TEST_PEOPLE = mapEmployeesToHarborPeople(
  getPreviewDemoEmployees(),
  getPreviewDemoPresence(),
  'u_01',
);
const TEST_REGISTRY = getPreviewHubRegistry();
const TEST_HUB_CHIPS = mergeHubModuleChips(TEST_REGISTRY, getPreviewHubSummary('proj01'));

function assertEveryButtonHasAriaLabel(html: string, context: string): void {
  const buttonOpenTags = html.match(/<button\b[^>]*>/gi) ?? [];
  assert.ok(buttonOpenTags.length > 0, `${context}: expected at least one <button>`);
  for (const tag of buttonOpenTags) {
    assert.ok(
      /\baria-label="[^"]+"/.test(tag),
      `${context}: button missing explicit aria-label -> ${tag}`,
    );
  }
}

describe('Stage 14 — World Entry Gate, Entrance Descent, Project Space 7 Tabs, and SEDMS Named Tab', () => {
  it('1) gates unauthenticated sgw sessions on World Entry Gate without mounting 3D and respects reduced motion', () => {
    assert.equal(shouldShowWorldEntryGate('sgw', 'unauthenticated'), true);
    assert.equal(shouldShowWorldEntryGate('sgw', 'loading'), true);
    assert.equal(shouldShowWorldEntryGate('sgw', 'error'), true);
    assert.equal(shouldShowWorldEntryGate('sgw', 'authenticated'), false);
    assert.equal(shouldShowWorldEntryGate('preview', 'unauthenticated'), false);
    assert.equal(shouldShowWorldEntryGate('preview', 'authenticated'), false);

    assert.equal(shouldPlayEntranceDescent('sgw', false), true);
    assert.equal(shouldPlayEntranceDescent('sgw', true), false);
    assert.equal(shouldPlayEntranceDescent('preview', false), false);

    const gateHtml = renderToStaticMarkup(
      React.createElement(AuthGateOverlay, {
        status: 'unauthenticated',
        errorCode: 'unauthorized',
        onRetry: () => {},
      }),
    );

    assert.ok(gateHtml.includes('data-world-entry-gate="true"'));
    assert.ok(gateHtml.includes('SGW 로 로그인해 입장'));
    assert.ok(gateHtml.includes('SEASTAR'));
    assert.ok(gateHtml.includes('SGW 카카오 로그인으로 입장'));
    assert.ok(gateHtml.includes('href="/?next=/meta/"'));
    assert.equal(/type="password"/i.test(gateHtml), false);
  });

  it('2) fetches GET /api/meta/projects/overview?project=<id> with same-origin cookie and handles planned/403/401/preview', async () => {
    const calledUrls: string[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input.toString();
      calledUrls.push(url);
      assert.equal(init?.credentials, 'same-origin');

      if (url.includes('project=proj01')) {
        return new Response(
          JSON.stringify({
            projectId: 'proj01',
            status: 'active',
            project: {
              name: '가명 프로젝트 1',
              status: 'active',
              phase: '기본설계',
              updated_at: '2026-11-30T01:00:00Z',
            },
            me: { role: 'manager' },
            members: [
              { display_name: '김가명', role: 'manager', sgw_sub: 'u_02' },
            ],
            counts: {
              drawings: 40,
              pendingApprovals: 3,
              openComments: null,
            },
            recent: [
              {
                kind: 'revision',
                code: 'DWG-01',
                title: '도면 개정 공지',
                at: '2026-11-30T00:00:00Z',
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('project=proj04')) {
        return new Response(
          JSON.stringify({
            projectId: 'proj04',
            status: 'planned',
            project: null,
            me: null,
            members: [],
            counts: {
              drawings: null,
              pendingApprovals: null,
              openComments: null,
            },
            recent: [],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.includes('project=forbidden_proj')) {
        return new Response(
          JSON.stringify({ error: { code: 'ERR_PROJECT_FORBIDDEN', message: 'Forbidden' } }),
          { status: 403, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({ error: { code: 'ERR_AUTH_REQUIRED', message: 'Login required' } }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const okRes = await fetchMetaProjectOverview(
      { project: 'proj01' },
      { runtimeEnv: 'sgw', fetchImpl: mockFetch },
    );
    assert.equal(okRes.ok, true);
    if (okRes.ok) {
      assert.equal(okRes.data.status, 'active');
      assert.equal(okRes.data.counts.drawings, 40);
      assert.equal(okRes.data.counts.pendingApprovals, 3);
      assert.equal(okRes.data.counts.openComments, null);
      assert.equal(okRes.data.members.length, 1);
      assert.equal(okRes.data.members[0].sgw_sub, 'u_02');
    }
    assert.ok(calledUrls.some((u) => u.includes('/api/meta/projects/overview?project=proj01')));

    const plannedRes = await fetchMetaProjectOverview(
      { project: 'proj04' },
      { runtimeEnv: 'sgw', fetchImpl: mockFetch },
    );
    assert.equal(plannedRes.ok, true);
    if (plannedRes.ok) {
      assert.equal(plannedRes.data.status, 'planned');
      assert.equal(plannedRes.data.counts.drawings, null);
    }

    const forbiddenRes = await fetchMetaProjectOverview(
      { project: 'forbidden_proj' },
      { runtimeEnv: 'sgw', fetchImpl: mockFetch },
    );
    assert.equal(forbiddenRes.ok, false);
    if (!forbiddenRes.ok) {
      assert.equal(forbiddenRes.code, 'ERR_PROJECT_FORBIDDEN');
      assert.equal(forbiddenRes.httpStatus, 403);
    }

    const authRes = await fetchMetaProjectOverview(
      { project: 'unauth_proj' },
      { runtimeEnv: 'sgw', fetchImpl: mockFetch },
    );
    assert.equal(authRes.ok, false);
    if (!authRes.ok) {
      assert.equal(authRes.code, 'ERR_AUTH_REQUIRED');
    }

    const invalidRes = await fetchMetaProjectOverview(
      { project: '../etc/passwd' },
      { runtimeEnv: 'sgw', fetchImpl: mockFetch },
    );
    assert.equal(invalidRes.ok, false);
    if (!invalidRes.ok) {
      assert.equal(invalidRes.code, 'ERR_INVALID_PROJECT_ID');
    }

    // Preview fixtures coverage
    const prev1 = await fetchMetaProjectOverview({ project: 'proj01' }, { runtimeEnv: 'preview' });
    const prev3 = await fetchMetaProjectOverview({ project: 'proj03' }, { runtimeEnv: 'preview' });
    const prev4 = await fetchMetaProjectOverview({ project: 'proj04' }, { runtimeEnv: 'preview' });
    assert.equal(prev1.ok && prev1.data.status, 'active');
    assert.equal(prev1.ok && prev1.data.counts.openComments, null);
    assert.equal(prev3.ok && prev3.data.members.length, 0);
    assert.equal(prev4.ok && prev4.data.status, 'planned');
  });

  it('3) renders all 7 OnboardPanel Project Space tabs with honest null/planned/empty states and accessible buttons', () => {
    const ship = TEST_SHIPS[0];
    const overviewActive = getPreviewProjectOverview('proj01');
    const overviewPlanned = getPreviewProjectOverview('proj04');
    const overviewEmptyTeam = getPreviewProjectOverview('proj03');
    const drawingsData = getPreviewKeyDrawings('proj01', { filter: 'latest' });
    const cablesActive = getPreviewKeyCables('proj01');
    const reportJson = getPreviewReportJson('proj01', 7);

    const tabs: ProjectSpaceTabId[] = [
      'overview',
      'drawings',
      'cables',
      'team',
      'files',
      'chat',
      'report',
    ];

    for (const tab of tabs) {
      const html = renderToStaticMarkup(
        React.createElement(OnboardPanel, {
          ship,
          phase: 'onboard',
          runtimeEnv: 'preview',
          people: TEST_PEOPLE,
          hubRegistry: TEST_REGISTRY,
          hubChips: TEST_HUB_CHIPS,
          initialTab: tab,
          initialOverview: overviewActive,
          initialDrawings: drawingsData,
          initialCables: cablesActive,
          initialReport: reportJson,
          onPreviewLinkBlocked: () => {},
          onDisembark: () => {},
        }),
      );
      assert.ok(html.includes('data-testid="onboard-panel"'), `tab ${tab} panel missing`);
      assert.ok(html.includes('data-testid="onboard-tab-overview"'));
      assert.ok(html.includes('data-testid="onboard-tab-drawings"'));
      assert.ok(html.includes('data-testid="onboard-tab-cables"'));
      assert.ok(html.includes('data-testid="onboard-tab-team"'));
      assert.ok(html.includes('data-testid="onboard-tab-files"'));
      assert.ok(html.includes('data-testid="onboard-tab-chat"'));
      assert.ok(html.includes('data-testid="onboard-tab-report"'));
      assert.ok(html.includes('data-testid="onboard-sedms-workspace-btn"'));
      assert.ok(html.includes('SEDMS 작업창 열기'));
      if (tab === 'overview') {
        assert.ok(html.includes('SEDMS 에서 열기'));
        assert.ok(html.includes('—'));
      }
      assertEveryButtonHasAriaLabel(html, `OnboardPanel tab=${tab}`);
    }

    // Overview: planned message
    const plannedHtml = renderToStaticMarkup(
      React.createElement(OnboardPanel, {
        ship: TEST_SHIPS[3] ?? ship,
        phase: 'onboard',
        runtimeEnv: 'preview',
        people: TEST_PEOPLE,
        hubRegistry: TEST_REGISTRY,
        hubChips: TEST_HUB_CHIPS,
        initialTab: 'overview',
        initialOverview: overviewPlanned,
        onPreviewLinkBlocked: () => {},
        onDisembark: () => {},
      }),
    );
    assert.ok(plannedHtml.includes(PROJECT_OVERVIEW_PLANNED_MESSAGE));

    // Drawings: unsupported urgent notice & null updatedAt -> "날짜 없음" & null severity hidden
    const unsupportedDrawings: MetaDrawingsKeyResponse = {
      status: 'active',
      unsupported: true,
      items: [],
      kpi: { drawingRevisionCount: 5, drawingPendingApproval: 1, urgentComments: null },
    };
    const drawingsUnsupportedHtml = renderToStaticMarkup(
      React.createElement(OnboardPanel, {
        ship,
        phase: 'onboard',
        runtimeEnv: 'sgw',
        initialTab: 'drawings',
        initialDrawings: unsupportedDrawings,
        onPreviewLinkBlocked: () => {},
        onDisembark: () => {},
      }),
    );
    assert.ok(drawingsUnsupportedHtml.includes(DRAWINGS_URGENT_UNSUPPORTED_MESSAGE));

    const drawingsNullDate: MetaDrawingsKeyResponse = {
      status: 'active',
      items: [
        {
          id: 'DWG-01|LIST',
          moduleId: 'sedms',
          category: 'drawing',
          code: 'DWG-01',
          title: '기본 배치도',
          metric: 'Rev.2',
          severity: null,
          updatedAt: null,
          deepLinkUrl: '/api/sedms-sso?return=%2Fproject%2Fproj01',
        },
      ],
    };
    const drawingsNullDateHtml = renderToStaticMarkup(
      React.createElement(OnboardPanel, {
        ship,
        phase: 'onboard',
        runtimeEnv: 'sgw',
        initialTab: 'drawings',
        initialDrawings: drawingsNullDate,
        onPreviewLinkBlocked: () => {},
        onDisembark: () => {},
      }),
    );
    assert.ok(drawingsNullDateHtml.includes('날짜 없음'));

    // Cables: nosource + /api/secms-link shows link CTA; planned shows 준비 중
    const cablesNoSource: MetaCablesKeyResponse = {
      status: 'nosource',
      entryUrl: '/api/secms-link',
      items: [],
    };
    const cablesLinkHtml = renderToStaticMarkup(
      React.createElement(OnboardPanel, {
        ship,
        phase: 'onboard',
        runtimeEnv: 'sgw',
        initialTab: 'cables',
        initialCables: cablesNoSource,
        onPreviewLinkBlocked: () => {},
        onDisembark: () => {},
      }),
    );
    assert.ok(cablesLinkHtml.includes('SEcMS 계정 연결이 필요합니다'));
    assert.ok(cablesLinkHtml.includes('SEcMS 연결'));
    assert.ok(cablesLinkHtml.includes('href="/api/secms-link"'));

    // Team: sgw_sub presence matching + empty members fallback
    const teamActiveHtml = renderToStaticMarkup(
      React.createElement(OnboardPanel, {
        ship,
        phase: 'onboard',
        runtimeEnv: 'preview',
        people: TEST_PEOPLE,
        initialTab: 'team',
        initialOverview: overviewActive,
        onPreviewLinkBlocked: () => {},
        onDisembark: () => {},
      }),
    );
    assert.ok(teamActiveHtml.includes('data-testid="project-team-list"'));
    assert.ok(teamActiveHtml.includes('온라인'));
    assert.ok(teamActiveHtml.includes('메시지'));

    const teamEmptyHtml = renderToStaticMarkup(
      React.createElement(OnboardPanel, {
        ship,
        phase: 'onboard',
        runtimeEnv: 'preview',
        people: TEST_PEOPLE,
        initialTab: 'team',
        initialOverview: overviewEmptyTeam,
        onPreviewLinkBlocked: () => {},
        onDisembark: () => {},
      }),
    );
    assert.ok(teamEmptyHtml.includes(PROJECT_TEAM_EMPTY_MESSAGE));

    // Files, Chat, Report tabs specific verification
    const filesHtml = renderToStaticMarkup(
      React.createElement(OnboardPanel, {
        ship,
        phase: 'onboard',
        runtimeEnv: 'sgw',
        initialTab: 'files',
        onPreviewLinkBlocked: () => {},
        onDisembark: () => {},
      }),
    );
    assert.ok(filesHtml.includes('href="/api/meta/nas-folder?project=proj01"'));

    const chatHtml = renderToStaticMarkup(
      React.createElement(OnboardPanel, {
        ship,
        phase: 'onboard',
        runtimeEnv: 'sgw',
        initialTab: 'chat',
        onPreviewLinkBlocked: () => {},
        onDisembark: () => {},
      }),
    );
    assert.ok(chatHtml.includes('href="/?talk_project=proj01"'));

    const reportHtml = renderToStaticMarkup(
      React.createElement(OnboardPanel, {
        ship,
        phase: 'onboard',
        runtimeEnv: 'preview',
        initialTab: 'report',
        initialReport: reportJson,
        onPreviewLinkBlocked: () => {},
        onDisembark: () => {},
      }),
    );
    assert.ok(reportHtml.includes('검증됨'));
    assert.ok(reportHtml.includes('Markdown 복사'));
    assert.ok(reportHtml.includes('.md 다운로드'));
  });

  it('4) opens SEDMS workspace in named tab sedms-<projectId> with noopener, reuses tab per project, rejects bad URLs, and never navigates meta location', () => {
    const calls: Array<{ url: string; target: string; features: string }> = [];
    const fakeOpen = (url?: string | URL, target?: string, features?: string) => {
      calls.push({
        url: String(url ?? ''),
        target: String(target ?? ''),
        features: String(features ?? ''),
      });
      return null;
    };

    const first = openSedmsWorkspaceTab(
      { projectId: 'proj01', url: '/api/sedms-sso?return=%2Fproject%2Fproj01' },
      { openImpl: fakeOpen },
    );
    const second = openSedmsWorkspaceTab(
      { projectId: 'proj01', url: '/api/sedms-sso?return=%2Fproject%2Fproj01' },
      { openImpl: fakeOpen },
    );
    const other = openSedmsWorkspaceTab('proj02', { openImpl: fakeOpen });
    const listTab = openSedmsWorkspaceTab('/api/sedms-sso?return=%2Fprojects', {
      openImpl: fakeOpen,
    });

    assert.equal(first.opened, true);
    assert.equal(first.windowName, 'sedms-proj01');
    assert.equal(second.opened, true);
    assert.equal(second.windowName, 'sedms-proj01');
    assert.equal(other.opened, true);
    assert.equal(other.windowName, 'sedms-proj02');
    assert.equal(listTab.opened, true);
    assert.equal(listTab.windowName, 'sedms-projects');

    assert.equal(calls.length, 4);
    assert.deepEqual(calls[0], {
      url: '/api/sedms-sso?return=%2Fproject%2Fproj01',
      target: 'sedms-proj01',
      features: 'noopener',
    });
    assert.equal(calls[1].target, 'sedms-proj01');
    assert.equal(calls[2].target, 'sedms-proj02');
    assert.equal(calls[3].target, 'sedms-projects');

    assert.equal(extractSedmsProjectIdFromUrl('/api/sedms-sso?return=%2Fproject%2Fproj01'), 'proj01');
    assert.equal(getSedmsWorkspaceWindowName('proj01'), 'sedms-proj01');
    assert.equal(getSedmsWorkspaceWindowName(null), 'sedms-projects');

    // Disallowed URLs must be rejected without calling openImpl
    const beforeCount = calls.length;
    const rejectedInputs = [
      'https://evil.example/phish',
      'javascript:alert(1)',
      '/api/sedms-sso?return=%2Fadmin',
      '/api/sedms-sso?return=%2F..%2Fetc',
      '../secret',
    ];
    for (const bad of rejectedInputs) {
      const res = openSedmsWorkspaceTab(bad, { openImpl: fakeOpen });
      assert.equal(res.opened, false, `Expected disallowed URL to be rejected: ${bad}`);
    }
    assert.equal(calls.length, beforeCount);

    // navigateSafely must also route SEDMS URLs to the named tab without mutating window.location
    const navRes = navigateSafely('/api/sedms-sso?return=%2Fproject%2Fproj01', {
      openImpl: fakeOpen,
    });
    assert.equal(navRes, true);
    assert.equal(calls.length, beforeCount + 1);
    assert.deepEqual(calls[calls.length - 1], {
      url: '/api/sedms-sso?return=%2Fproject%2Fproj01',
      target: 'sedms-proj01',
      features: 'noopener',
    });
  });

  it('5) manages history back-button disembark state, corner indicator items, and 403 disembark wiring in App.tsx', () => {
    const pushed = buildBoardingHistoryState({ foo: 1 }, 'proj01');
    assert.equal(readBoardedShipIdFromHistoryState(pushed), 'proj01');
    assert.equal(pushed.foo, 1);

    const cleared = buildBoardingHistoryState(pushed, null);
    assert.equal(readBoardedShipIdFromHistoryState(cleared), null);
    assert.equal(cleared.foo, 1);
    assert.equal(readBoardedShipIdFromHistoryState(null), null);

    const list1 = upsertOpenSedmsWorkspace([], {
      projectId: 'proj01',
      label: '프로젝트 1',
      url: '/api/sedms-sso?return=%2Fproject%2Fproj01',
      windowName: 'sedms-proj01',
      openedAtMs: 1000,
    });
    const list2 = upsertOpenSedmsWorkspace(list1, {
      projectId: 'proj01',
      label: '프로젝트 1 (갱신)',
      url: '/api/sedms-sso?return=%2Fproject%2Fproj01',
      windowName: 'sedms-proj01',
      openedAtMs: 2000,
    });
    assert.equal(list2.length, 1);
    assert.equal(list2[0].label, '프로젝트 1 (갱신)');

    const afterRemove = removeOpenSedmsWorkspace(list2, 'sedms-proj01');
    assert.equal(afterRemove.length, 0);

    // Verify App.tsx wires popstate disembark, 403 permission disembark, entrance descent, and corner indicator
    const appSource = readFileSync(resolve(process.cwd(), 'src', 'App.tsx'), 'utf8');
    assert.ok(appSource.includes("window.addEventListener('popstate', onPopState)"));
    assert.ok(appSource.includes('이 프로젝트 승선 권한이 없습니다'));
    assert.ok(appSource.includes('SEDMS 작업창이 열려 있음'));
    assert.ok(appSource.includes('입장 연출 건너뛰기'));
    assert.ok(appSource.includes('shouldShowWorldEntryGate'));
    assert.ok(appSource.includes('playEntranceDescent'));
  });

  it('6) optimizes 3D scroll/wheel zoom and camera transitions in HarborScene without SMAAPass bottleneck', () => {
    const sceneSource = readFileSync(
      resolve(process.cwd(), 'src', 'scene', 'HarborScene.ts'),
      'utf8',
    );
    assert.equal(sceneSource.includes('SMAAPass'), false);
    assert.ok(sceneSource.includes('isCameraInteracting'));
    assert.ok(sceneSource.includes('handleWheel'));
    assert.ok(sceneSource.includes('lastLabelSignature'));
    assert.ok(sceneSource.includes('this.controls.zoomSpeed'));
  });
});
