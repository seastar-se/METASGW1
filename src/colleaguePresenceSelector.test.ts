import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  reconcileSgwChipPresenceSummary,
  selectColleaguePresenceCounts,
  selectOnlineColleagueCount,
  SGW_CHIP_APP_PRESENCE_BASIS_LABEL,
} from './colleaguePresenceSelector';
import { AccessibleListView } from './components/AccessibleListView';
import { BottomControlDock } from './components/BottomControlDock';
import { HudTopBar } from './components/HudTopBar';
import { PeopleFinderDrawer } from './components/PeopleFinderDrawer';
import { mapEmployeesToHarborPeople, mapProjectsToHarborShips } from './mapping';
import { mergeHubModuleChips } from './meta/hubChipModel';
import { getPreviewHubRegistry, getPreviewHubSummary } from './meta/hubFixtures';
import {
  getPreviewDemoEmployees,
  getPreviewDemoPresence,
  getPreviewDemoProjects,
  getPreviewDemoUser,
} from './previewFixtures';
import { PREVIEW_DEMO_BANNER_TEXT } from './runtimeEnv';

describe('Unified Online Colleague Selector (selectOnlineColleagueCount)', () => {
  it('counts all colleagues when everyone is online (전원 온라인)', () => {
    const people = [
      { presenceStatus: 'online' as const },
      { presenceStatus: 'online' as const },
      { presenceStatus: 'online' as const },
      { presenceStatus: 'online' as const },
      { presenceStatus: 'online' as const },
    ];

    assert.equal(selectOnlineColleagueCount(people), 5);
    assert.deepEqual(selectColleaguePresenceCounts(people), {
      total: 5,
      online: 5,
      away: 0,
      leave: 0,
      offline: 0,
    });
  });

  it('counts only online colleagues when away, leave, and offline are mixed (자리비움·연차 섞임)', () => {
    const people = [
      { presenceStatus: 'online' as const },
      { presenceStatus: 'away' as const },
      { presenceStatus: 'online' as const },
      { presenceStatus: 'leave' as const },
      { presenceStatus: 'away' as const },
      { presenceStatus: 'offline' as const },
      { presenceStatus: 'online' as const },
    ];

    assert.equal(selectOnlineColleagueCount(people), 3);
    assert.deepEqual(selectColleaguePresenceCounts(people), {
      total: 7,
      online: 3,
      away: 2,
      leave: 1,
      offline: 1,
    });
  });

  it('returns 0 when the employee list is empty (직원 0명)', () => {
    assert.equal(selectOnlineColleagueCount([]), 0);
    assert.deepEqual(selectColleaguePresenceCounts([]), {
      total: 0,
      online: 0,
      away: 0,
      leave: 0,
      offline: 0,
    });
  });

  it('reconciles SGW Groupware chip to app online count and appends 앱 접속 기준 only on backend mismatch', () => {
    const mismatched = reconcileSgwChipPresenceSummary(
      '접속 동료 4명 · 진행 작업 3건',
      { activeMembers: 4, openTasks: 3 },
      3,
    );
    assert.equal(mismatched.adjustedToAppBasis, true);
    assert.equal(
      mismatched.summaryText,
      `접속 동료 3명 · 진행 작업 3건 · ${SGW_CHIP_APP_PRESENCE_BASIS_LABEL}`,
    );
    assert.equal(mismatched.kpi.activeMembers, 3);
    assert.equal(mismatched.kpi.openTasks, 3);

    const matched = reconcileSgwChipPresenceSummary(
      '접속 동료 3명 · 진행 작업 3건',
      { activeMembers: 3, openTasks: 3 },
      3,
    );
    assert.equal(matched.adjustedToAppBasis, false);
    assert.equal(matched.summaryText, '접속 동료 3명 · 진행 작업 3건');
    assert.equal(matched.summaryText.includes(SGW_CHIP_APP_PRESENCE_BASIS_LABEL), false);
  });

  it('renders identical online colleague count across Header, SGW Groupware chip, People Finder, and Quick Radar in preview fixtures', () => {
    const fixedNow = Date.parse('2026-12-10T04:13:00.000Z');
    const user = getPreviewDemoUser();
    const employees = getPreviewDemoEmployees();
    const presence = getPreviewDemoPresence(fixedNow);
    const people = mapEmployeesToHarborPeople(employees, presence, user.sub, fixedNow);
    const ships = mapProjectsToHarborShips(getPreviewDemoProjects(), fixedNow);

    const onlineCount = selectOnlineColleagueCount(people);
    assert.equal(onlineCount, 3);

    const hubChips = mergeHubModuleChips(
      getPreviewHubRegistry(),
      getPreviewHubSummary('proj01', fixedNow),
      { appOnlineColleagueCount: onlineCount },
    );
    const sgwChip = hubChips.find((chip) => chip.moduleId === 'sgw');
    assert.ok(sgwChip);
    assert.equal(sgwChip.summaryText, '접속 동료 3명 · 진행 작업 3건 · 앱 접속 기준');
    assert.equal(
      sgwChip.tooltipText,
      'SGW 그룹웨어 · 정상 — 접속 동료 3명 · 진행 작업 3건 · 앱 접속 기준',
    );
    assert.equal(sgwChip.kpi.activeMembers, 3);

    const hudHtml = renderToStaticMarkup(
      React.createElement(HudTopBar, {
        user,
        runtimeEnv: 'preview',
        viewMode: '3d',
        webglSupported: true,
        lowSpecMode: false,
        darkTheme: false,
        cameraPreset: 'harbor',
        onlineCount,
        projectCount: ships.length,
        hubChips,
        hubProjectLabel: 'proj01',
        onToggleViewMode: () => undefined,
        onToggleLowSpec: () => undefined,
        onToggleTheme: () => undefined,
        onCycleCamera: () => undefined,
        onZoom: () => undefined,
        onLogout: () => undefined,
        onPreviewLinkBlocked: () => undefined,
      }),
    );

    // 1) Top header KPI & demo banner text preserved
    assert.ok(hudHtml.includes('내 프로젝트 4 · 접속 동료 3'));
    assert.ok(hudHtml.includes(PREVIEW_DEMO_BANNER_TEXT));

    // 2) SGW Groupware chip description uses app count (3) + 앱 접속 기준 (never 4)
    assert.ok(
      hudHtml.includes('SGW 그룹웨어 · 정상 — 접속 동료 3명 · 진행 작업 3건 · 앱 접속 기준'),
    );
    assert.equal(hudHtml.includes('접속 동료 4명'), false);

    // 3) People Finder badge (BottomControlDock) + Drawer
    const dockHtml = renderToStaticMarkup(
      React.createElement(BottomControlDock, {
        ships,
        projectsState: 'ready',
        projectsMessage: '',
        runtimeEnv: 'preview',
        onlineCount,
        totalPeopleCount: people.length,
        peopleDrawerOpen: true,
        minimapOpen: false,
        onSelectShip: () => undefined,
        onRefreshProjects: () => undefined,
        onTogglePeopleDrawer: () => undefined,
        onToggleMinimap: () => undefined,
        onSwitchTo2D: () => undefined,
      }),
    );
    assert.ok(dockHtml.includes('동료 (3/6)'));

    const drawerHtml = renderToStaticMarkup(
      React.createElement(PeopleFinderDrawer, {
        open: true,
        runtimeEnv: 'preview',
        people,
        onClose: () => undefined,
        onFocusPerson: () => undefined,
        onSelectPerson: () => undefined,
        onPreviewLinkBlocked: () => undefined,
      }),
    );
    assert.ok(drawerHtml.includes('온라인 3/6'));
    assert.ok(drawerHtml.includes('온라인 3'));
    assert.ok(drawerHtml.includes('자리비움 2'));
    assert.ok(drawerHtml.includes('연차 1'));

    // 4) Quick Radar (AccessibleListView)
    const radarHtml = renderToStaticMarkup(
      React.createElement(AccessibleListView, {
        user,
        runtimeEnv: 'preview',
        ships,
        projectsState: 'ready',
        projectsMessage: '',
        people,
        webglSupported: true,
        onRefreshProjects: () => undefined,
        onSelectShip: () => undefined,
        onSelectPerson: () => undefined,
        onPreviewLinkBlocked: () => undefined,
      }),
    );
    assert.ok(radarHtml.includes('프로젝트 4 · 접속 동료 3/6'));
    assert.ok(radarHtml.includes('온라인 3 · 자리비움 2 · 연차 1 (전체 6명)'));
  });
});
