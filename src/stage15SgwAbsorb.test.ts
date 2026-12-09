import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AccessibleListView } from './components/AccessibleListView';
import { HudTopBar } from './components/HudTopBar';
import { OnboardPanel } from './components/OnboardPanel';
import { PdfHologramMeetingModal } from './components/PdfHologramMeetingModal';
import { buildRadialMenuActions, RadialActionMenu } from './components/RadialActionMenu';
import { SgwBridgePreviewModal } from './components/SgwBridgePreviewModal';
import { SgwEmployeeWorkspaceModal } from './components/SgwEmployeeWorkspaceModal';
import {
  buildProjectNasUrl,
  buildSedmsProjectUrl,
  buildSedmsReturnUrl,
  buildTalkDmUrl,
  buildTalkRoomUrl,
  isSafeNavigationUrl,
  SGW_LOGIN_REDIRECT_URL,
  SGW_PORTAL_LINKS,
} from './deepLink';
import { mapEmployeesToHarborPeople, mapProjectsToHarborShips } from './mapping';
import {
  getPreviewDemoEmployees,
  getPreviewDemoPresence,
  getPreviewDemoProjects,
  getPreviewDemoUser,
} from './previewFixtures';
import type { SgwUser } from './sgwAdapter';
import { isSgwAdminRole } from './sgwRoles';

const SAMPLE_SHIPS = mapProjectsToHarborShips(getPreviewDemoProjects());
const SAMPLE_PEOPLE = mapEmployeesToHarborPeople(
  getPreviewDemoEmployees(),
  getPreviewDemoPresence(),
  'user01',
);

function makeUser(role: string, isPartner = false): SgwUser {
  return {
    sub: `u_${role || 'empty'}`,
    name: `user_${role || 'empty'}`,
    dept: 'dept01',
    title: '담당',
    role,
    isPartner,
  };
}

function walkNonTestSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      if (entry === 'node_modules' || entry === 'dist') continue;
      results.push(...walkNonTestSourceFiles(full));
    } else if (
      (entry.endsWith('.ts') || entry.endsWith('.tsx')) &&
      !entry.endsWith('.test.ts') &&
      !entry.endsWith('.test.tsx')
    ) {
      results.push(full);
    }
  }
  return results;
}

describe('Stage 15 — SGW Native Routes, Ship Project NAS Redirect, and Admin Role Gating', () => {
  it('1) maps SGW portal routes, talk room/DM, and project NAS URLs while keeping frozen SEDMS SSO contracts unchanged', () => {
    const expectedMessenger = `/?tab=${encodeURIComponent('메신저')}`;
    const expectedMeet = `/?tab=${encodeURIComponent('화상회의')}`;

    assert.equal(SGW_PORTAL_LINKS.talkHome, expectedMessenger);
    assert.equal(SGW_PORTAL_LINKS.talkAiAssistant, expectedMessenger);
    assert.equal(SGW_PORTAL_LINKS.nas, '/?tab=nas');
    assert.equal(SGW_PORTAL_LINKS.admin, '/?menu=admin');
    assert.equal(SGW_PORTAL_LINKS.meet, expectedMeet);
    assert.equal(SGW_PORTAL_LINKS.bmail, 'bmail://inbox');

    // Talk room & DM builders
    assert.equal(buildTalkRoomUrl('proj01'), '/?talk_project=proj01');
    assert.equal(buildTalkRoomUrl('PRJ:2026_01.a-1@x'), `/?talk_project=${encodeURIComponent('PRJ:2026_01.a-1@x')}`);
    assert.equal(buildTalkRoomUrl('../evil'), expectedMessenger);
    assert.equal(buildTalkRoomUrl('proj with space'), expectedMessenger);
    assert.equal(buildTalkRoomUrl(''), expectedMessenger);

    assert.equal(buildTalkDmUrl('user01'), '/?talk_dm=user01');
    assert.equal(buildTalkDmUrl('u.1@corp-a'), `/?talk_dm=${encodeURIComponent('u.1@corp-a')}`);
    assert.equal(buildTalkDmUrl('javascript:alert(1)'), expectedMessenger);
    assert.equal(buildTalkDmUrl('../bad'), expectedMessenger);

    // Project NAS builder (valid & rejected cases)
    assert.equal(buildProjectNasUrl('proj01'), '/api/meta/nas-folder?project=proj01');
    assert.equal(buildProjectNasUrl('PRJ_2026-01'), '/api/meta/nas-folder?project=PRJ_2026-01');
    assert.equal(buildProjectNasUrl('a'.repeat(64)), `/api/meta/nas-folder?project=${'a'.repeat(64)}`);

    assert.equal(buildProjectNasUrl('../x'), '/?tab=nas');
    assert.equal(buildProjectNasUrl(' '), '/?tab=nas');
    assert.equal(buildProjectNasUrl('proj 01'), '/?tab=nas');
    assert.equal(buildProjectNasUrl('a'.repeat(65)), '/?tab=nas');
    assert.equal(buildProjectNasUrl('a/b'), '/?tab=nas');
    assert.equal(buildProjectNasUrl(''), '/?tab=nas');

    // Frozen SEDMS & login contracts remain strictly intact
    assert.equal(SGW_LOGIN_REDIRECT_URL, '/?next=/meta/');
    assert.equal(SGW_PORTAL_LINKS.sedmsProjects, '/api/sedms-sso?return=%2Fprojects');
    assert.equal(buildSedmsProjectUrl('proj01'), '/api/sedms-sso?return=%2Fproject%2Fproj01');
    assert.equal(buildSedmsReturnUrl({ kind: 'projects' }), '/api/sedms-sso?return=%2Fprojects');
    assert.equal(buildSedmsReturnUrl({ kind: 'app' }), '/api/sedms-sso?return=%2Fapp');

    // All generated SGW URLs pass isSafeNavigationUrl
    assert.equal(isSafeNavigationUrl(SGW_PORTAL_LINKS.talkHome), true);
    assert.equal(isSafeNavigationUrl(SGW_PORTAL_LINKS.nas), true);
    assert.equal(isSafeNavigationUrl(SGW_PORTAL_LINKS.admin), true);
    assert.equal(isSafeNavigationUrl(SGW_PORTAL_LINKS.meet), true);
    assert.equal(isSafeNavigationUrl(buildProjectNasUrl('proj01')), true);
    assert.equal(isSafeNavigationUrl(buildTalkRoomUrl('proj01')), true);
    assert.equal(isSafeNavigationUrl(buildTalkDmUrl('user01')), true);
  });

  it('2) classifies SGW admin roles accurately and rejects non-admin/external/malformed inputs', () => {
    for (const valid of ['admin', 'manager', 'owner', 'super', 'superadmin', ' Admin ', ' MANAGER\t', 'OwNeR']) {
      assert.equal(isSgwAdminRole(valid), true, `Expected admin role for ${JSON.stringify(valid)}`);
    }

    for (const invalid of [
      'user',
      'member',
      'partner',
      'guest',
      'external',
      'vendor',
      '',
      '   ',
      null,
      undefined,
      123,
      true,
      {},
      ['admin'],
    ]) {
      assert.equal(
        isSgwAdminRole(invalid),
        false,
        `Expected non-admin role for ${JSON.stringify(invalid)}`,
      );
    }

    // Preview demo user (user01, role member) must NOT be treated as admin
    assert.equal(isSgwAdminRole(getPreviewDemoUser().role), false);
  });

  it('3) hides admin entry points for role "user" and shows them with href="/?menu=admin" for role "manager"', () => {
    const regularUser = makeUser('user', false);
    const managerUser = makeUser('manager', false);

    // HudTopBar SSR
    const hudUserHtml = renderToStaticMarkup(
      React.createElement(HudTopBar, {
        user: regularUser,
        runtimeEnv: 'sgw',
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
    assert.equal(hudUserHtml.includes('/?menu=admin'), false);
    assert.equal(hudUserHtml.includes('hud-admin-menu-btn'), false);
    assert.equal(hudUserHtml.includes('hud-sgw-verify-btn'), false);

    const hudManagerLinkHtml = renderToStaticMarkup(
      React.createElement(HudTopBar, {
        user: managerUser,
        runtimeEnv: 'sgw',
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
    assert.ok(hudManagerLinkHtml.includes('href="/?menu=admin"'));

    // AccessibleListView SSR
    const listUserHtml = renderToStaticMarkup(
      React.createElement(AccessibleListView, {
        user: regularUser,
        runtimeEnv: 'sgw',
        webglSupported: true,
        ships: SAMPLE_SHIPS,
        people: SAMPLE_PEOPLE,
        projectsState: 'ready',
        projectsMessage: '',
        onSelectShip: () => {},
        onSelectPerson: () => {},
        onRefreshProjects: () => {},
        onPreviewLinkBlocked: () => {},
      }),
    );
    assert.equal(listUserHtml.includes('/?menu=admin'), false);
    assert.equal(listUserHtml.includes('SGW 관리자'), false);
    // Ship card NAS points to project NAS redirect, global quick-link NAS points to /?tab=nas
    assert.ok(listUserHtml.includes('href="/api/meta/nas-folder?project=proj01"'));
    assert.ok(listUserHtml.includes('href="/?tab=nas"'));

    const listManagerHtml = renderToStaticMarkup(
      React.createElement(AccessibleListView, {
        user: managerUser,
        runtimeEnv: 'sgw',
        webglSupported: true,
        ships: SAMPLE_SHIPS,
        people: SAMPLE_PEOPLE,
        projectsState: 'ready',
        projectsMessage: '',
        onSelectShip: () => {},
        onSelectPerson: () => {},
        onRefreshProjects: () => {},
        onPreviewLinkBlocked: () => {},
      }),
    );
    assert.ok(listManagerHtml.includes('href="/?menu=admin"'));
    assert.ok(listManagerHtml.includes('SGW 관리자'));

    // SgwEmployeeWorkspaceModal SSR: verify button gated by role + meet link uses SGW_PORTAL_LINKS.meet
    const wsUserHtml = renderToStaticMarkup(
      React.createElement(SgwEmployeeWorkspaceModal, {
        open: true,
        user: regularUser,
        runtimeEnv: 'sgw',
        people: SAMPLE_PEOPLE,
        ships: [],
        shipDisplayPrefs: {},
        hubChips: [],
        onBoardShip: () => {},
        onOpenPdfHologram: () => {},
        onOpenAdminVerify: () => {},
        onOpenPreviewBridge: () => {},
        onClose: () => {},
      }),
    );
    assert.equal(wsUserHtml.includes('sgw-workspace-open-verify-btn'), false);
    assert.ok(wsUserHtml.includes(`href="${SGW_PORTAL_LINKS.meet}"`));

    const wsManagerHtml = renderToStaticMarkup(
      React.createElement(SgwEmployeeWorkspaceModal, {
        open: true,
        user: managerUser,
        runtimeEnv: 'sgw',
        people: SAMPLE_PEOPLE,
        ships: SAMPLE_SHIPS,
        shipDisplayPrefs: {},
        hubChips: [],
        onBoardShip: () => {},
        onOpenPdfHologram: () => {},
        onOpenAdminVerify: () => {},
        onOpenPreviewBridge: () => {},
        onClose: () => {},
      }),
    );
    assert.ok(wsManagerHtml.includes('sgw-workspace-open-verify-btn'));

    // Defense-in-depth role check inside RadialActionMenu & SgwBridgePreviewModal
    const radialUserHtml = renderToStaticMarkup(
      React.createElement(RadialActionMenu, {
        target: { kind: 'ship', ship: SAMPLE_SHIPS[0], anchor: { x: 400, y: 300 } },
        runtimeEnv: 'sgw',
        userRole: 'user',
        onOpenAdminForShip: () => {},
        onPreviewLinkBlocked: () => {},
        onClose: () => {},
      }),
    );
    assert.equal(radialUserHtml.includes('radial-open-admin-ship-btn'), false);

    const radialManagerHtml = renderToStaticMarkup(
      React.createElement(RadialActionMenu, {
        target: { kind: 'ship', ship: SAMPLE_SHIPS[0], anchor: { x: 400, y: 300 } },
        runtimeEnv: 'sgw',
        userRole: 'manager',
        onOpenAdminForShip: () => {},
        onPreviewLinkBlocked: () => {},
        onClose: () => {},
      }),
    );
    assert.ok(radialManagerHtml.includes('radial-open-admin-ship-btn'));

    const bridgePartnerHtml = renderToStaticMarkup(
      React.createElement(SgwBridgePreviewModal, {
        target: { featureLabel: 'SGW 관리자', kind: 'admin', targetUrl: SGW_PORTAL_LINKS.admin },
        runtimeEnv: 'preview',
        userRole: 'partner',
        onOpenAdminTab: () => {},
        onClose: () => {},
      }),
    );
    assert.equal(bridgePartnerHtml.includes('sgw-bridge-verify-btn'), false);
    assert.equal(bridgePartnerHtml.includes('sgw-bridge-admin-btn'), false);

    const bridgeAdminHtml = renderToStaticMarkup(
      React.createElement(SgwBridgePreviewModal, {
        target: { featureLabel: 'SGW 관리자', kind: 'admin', targetUrl: SGW_PORTAL_LINKS.admin },
        runtimeEnv: 'preview',
        userRole: 'admin',
        onOpenAdminTab: () => {},
        onClose: () => {},
      }),
    );
    assert.ok(bridgeAdminHtml.includes('sgw-bridge-verify-btn'));
    assert.ok(bridgeAdminHtml.includes('sgw-bridge-admin-btn'));
  });

  it('4) routes ship NAS links to /api/meta/nas-folder?project=proj01 and meet links to SGW_PORTAL_LINKS.meet', () => {
    const ship = SAMPLE_SHIPS[0];

    const onboardOverviewHtml = renderToStaticMarkup(
      React.createElement(OnboardPanel, {
        ship,
        phase: 'onboard',
        runtimeEnv: 'sgw',
        initialTab: 'overview',
        onPreviewLinkBlocked: () => {},
        onDisembark: () => {},
      }),
    );
    assert.ok(onboardOverviewHtml.includes('href="/api/meta/nas-folder?project=proj01"'));

    const onboardFilesHtml = renderToStaticMarkup(
      React.createElement(OnboardPanel, {
        ship,
        phase: 'onboard',
        runtimeEnv: 'sgw',
        initialTab: 'files',
        onPreviewLinkBlocked: () => {},
        onDisembark: () => {},
      }),
    );
    assert.ok(onboardFilesHtml.includes('href="/api/meta/nas-folder?project=proj01"'));

    const shipRadial = buildRadialMenuActions({ kind: 'ship', ship, anchor: { x: 400, y: 300 } });
    const shipNas = shipRadial.find((a) => a.label === 'NAS');
    assert.equal(shipNas?.href, '/api/meta/nas-folder?project=proj01');
    assert.equal(shipNas?.description, `${ship.name} NAS 폴더 열기`);

    const personRadial = buildRadialMenuActions({
      kind: 'person',
      person: SAMPLE_PEOPLE[0],
      anchor: { x: 400, y: 300 },
    });
    const personNas = personRadial.find((a) => a.label === 'NAS');
    assert.equal(personNas?.href, '/?tab=nas');

    const hologramHtml = renderToStaticMarkup(
      React.createElement(PdfHologramMeetingModal, {
        open: true,
        ship,
        currentUser: makeUser('user'),
        participants: SAMPLE_PEOPLE,
        runtimeEnv: 'sgw',
        onPreviewLinkBlocked: () => {},
        onClose: () => {},
      }),
    );
    assert.ok(hologramHtml.includes(`href="${SGW_PORTAL_LINKS.meet}"`));
    assert.equal(hologramHtml.includes('/meet/'), false);
  });

  it('5) contains zero legacy hardcoded route literals (/talk/?room=, /admin/, /nas/, /meet/) in non-test src/ files', () => {
    const srcRoot = resolve(process.cwd(), 'src');
    const files = walkNonTestSourceFiles(srcRoot);
    assert.ok(files.length > 10);

    const forbiddenPatterns: ReadonlyArray<{ label: string; regex: RegExp }> = [
      { label: "'/talk/?room=", regex: /['"`]\/talk\/\?room=/ },
      { label: "'/admin/'", regex: /['"`]\/admin\// },
      { label: "'/nas/'", regex: /['"`]\/nas\// },
      { label: '/meet/', regex: /\/meet\// },
    ];

    const violations: string[] = [];
    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      for (const rule of forbiddenPatterns) {
        if (rule.regex.test(content)) {
          violations.push(`${file} matched ${rule.label}`);
        }
      }
    }

    assert.deepEqual(
      violations,
      [],
      `Legacy SGW route literals must not remain in src/:\n${violations.join('\n')}`,
    );

    // Confirm App.tsx blocks non-admin openAdminMenu with "관리자 전용" toast
    const appSource = readFileSync(resolve(srcRoot, 'App.tsx'), 'utf8');
    assert.ok(appSource.includes('isSgwAdminRole'));
    assert.ok(appSource.includes("showToast('관리자 전용')"));
  });
});
