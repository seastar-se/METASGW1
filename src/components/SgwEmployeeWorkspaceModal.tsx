import React, { useMemo, useState } from 'react';
import {
  Anchor,
  Building2,
  ExternalLink,
  FolderKanban,
  Mail,
  MessageSquare,
  Radio,
  Search,
  Shield,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  buildTalkDmUrl,
  extractSedmsProjectIdFromUrl,
  isSafeNavigationUrl,
  isValidSedmsSsoUrl,
  openSedmsWorkspaceTab,
  SGW_PORTAL_LINKS,
} from '../deepLink';
import { selectColleaguePresenceCounts } from '../colleaguePresenceSelector';
import type { HarborPerson, HarborShip } from '../mapping';
import type { HubModuleChipItem } from '../meta/hubChipModel';
import type { RuntimeEnv } from '../runtimeEnv';
import type { SgwUser } from '../sgwAdapter';
import { isSgwAdminRole } from '../sgwRoles';
import type { ShipDisplayPrefsMap } from '../shipDisplayPrefs';
import type { PreviewBridgeTarget } from './SgwBridgePreviewModal';

export interface SgwEmployeeWorkspaceModalProps {
  open: boolean;
  user: SgwUser;
  runtimeEnv: RuntimeEnv;
  people: HarborPerson[];
  ships: HarborShip[];
  shipDisplayPrefs: ShipDisplayPrefsMap;
  hubChips: HubModuleChipItem[];
  onBoardShip: (shipId: string) => void;
  onOpenPdfHologram: (shipId: string) => void;
  onOpenAdminVerify?: () => void;
  onOpenPreviewBridge: (target: PreviewBridgeTarget) => void;
  onOpenSedmsWorkspace?: (projectId: string | null, url?: string | null, label?: string) => void;
  onClose: () => void;
}

interface CoreAppCard {
  id: 'talk' | 'nas' | 'sedms' | 'bmail' | 'sgmeet';
  title: string;
  subtitle: string;
  href: string;
  accentClass: string;
  kind: PreviewBridgeTarget['kind'];
  icon: React.ReactNode;
}

export const SgwEmployeeWorkspaceModal: React.FC<SgwEmployeeWorkspaceModalProps> = ({
  open,
  user,
  runtimeEnv,
  people,
  ships,
  shipDisplayPrefs,
  hubChips,
  onBoardShip,
  onOpenPdfHologram,
  onOpenAdminVerify,
  onOpenPreviewBridge,
  onOpenSedmsWorkspace,
  onClose,
}) => {
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeSection, setActiveSection] = useState<'apps' | 'people' | 'projects'>('apps');

  const filteredPeople = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return people;
    return people.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.dept.toLowerCase().includes(q) ||
        p.sub.toLowerCase().includes(q),
    );
  }, [people, searchQuery]);

  if (!open) return null;

  const isPreview = runtimeEnv === 'preview';
  const { online: onlineCount, away: awayCount } = selectColleaguePresenceCounts(people);

  const coreApps: CoreAppCard[] = [
    {
      id: 'talk',
      title: 'SGTALK · 사내 메신저',
      subtitle: '실시간 부서 채널 · 1:1 DM · SGW 비서',
      href: SGW_PORTAL_LINKS.talkHome,
      accentClass: 'border-sky-500/50 bg-sky-950/45 text-sky-100 hover:border-sky-400',
      kind: 'talk',
      icon: <MessageSquare className="h-5 w-5 text-sky-300" aria-hidden="true" />,
    },
    {
      id: 'nas',
      title: 'SGW NAS · 도면 파일함',
      subtitle: '선박 도면 · 사내 공유 문서 · 권한별 폴더',
      href: SGW_PORTAL_LINKS.nas,
      accentClass: 'border-teal-500/50 bg-teal-950/45 text-teal-100 hover:border-teal-400',
      kind: 'nas',
      icon: <Building2 className="h-5 w-5 text-teal-300" aria-hidden="true" />,
    },
    {
      id: 'sedms',
      title: 'SEDMS · 선박 설계관리',
      subtitle: '프로젝트별 도면 개정 · 결재 · 케이블 통합 관리',
      href: SGW_PORTAL_LINKS.sedmsProjects,
      accentClass: 'border-indigo-500/50 bg-indigo-950/45 text-indigo-100 hover:border-indigo-400',
      kind: 'sedms',
      icon: <FolderKanban className="h-5 w-5 text-indigo-300" aria-hidden="true" />,
    },
    {
      id: 'bmail',
      title: 'bmail · 사내 웹메일',
      subtitle: '선주·선급 대외 공문 및 내부 회람 메일',
      href: SGW_PORTAL_LINKS.bmail,
      accentClass: 'border-amber-500/50 bg-amber-950/45 text-amber-100 hover:border-amber-400',
      kind: 'bmail',
      icon: <Mail className="h-5 w-5 text-amber-300" aria-hidden="true" />,
    },
    {
      id: 'sgmeet',
      title: 'SGMEET · 화상미팅룸',
      subtitle: '도면 홀로그램 공유 · 공동 노트 · 실시간 화상회의',
      href: SGW_PORTAL_LINKS.meet,
      accentClass: 'border-emerald-500/50 bg-emerald-950/45 text-emerald-100 hover:border-emerald-400',
      kind: 'general',
      icon: <Video className="h-5 w-5 text-emerald-300" aria-hidden="true" />,
    },
  ];

  const handlePortalLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    label: string,
    href: string,
    kind: PreviewBridgeTarget['kind'],
  ) => {
    if (isPreview) {
      e.preventDefault();
      onOpenPreviewBridge({
        featureLabel: label,
        targetUrl: href,
        kind,
      });
      return;
    }
    if (isValidSedmsSsoUrl(href)) {
      e.preventDefault();
      const pid = extractSedmsProjectIdFromUrl(href);
      if (onOpenSedmsWorkspace) {
        onOpenSedmsWorkspace(pid, href, label);
      } else {
        openSedmsWorkspaceTab({ projectId: pid, url: href });
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sgw-workspace-title"
      data-testid="sgw-employee-workspace-modal"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-4xl max-h-[calc(100vh-2rem)] flex-col overflow-hidden rounded-2xl border border-sky-500/45 bg-slate-950 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Employee Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-gradient-to-r from-slate-900 via-sky-950/60 to-slate-900 px-4 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/60 bg-sky-900/70 font-black text-sm text-sky-100">
              SGW
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="sgw-workspace-title"
                  className="truncate text-sm sm:text-base font-bold text-white"
                >
                  SEASTAR SGW 직원공간
                </h2>
                <span className="rounded border border-emerald-500/50 bg-emerald-950/75 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                  계정 연동됨 · {user.sub}
                </span>
              </div>
              <p className="truncate text-xs text-slate-300">
                {user.name} · {user.dept} ({user.role}) · 접속 동료 {onlineCount}명 / 자리비움 {awayCount}명
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Client-side hiding is UX convenience only; server enforces admin permissions. */}
            {isSgwAdminRole(user.role) && onOpenAdminVerify && (
              <button
                type="button"
                data-testid="sgw-workspace-open-verify-btn"
                aria-label="SGW 계정 및 API 보안 검증 열기"
                onClick={() => {
                  onClose();
                  onOpenAdminVerify();
                }}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-emerald-500/60 bg-emerald-950/70 px-3 py-1.5 text-xs font-bold text-emerald-100 hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                <span>API · 보안 검증</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="SGW 직원공간 닫기"
              className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Workspace Section Switcher */}
        <div
          role="tablist"
          aria-label="SGW 직원공간 기능 탭"
          className="grid grid-cols-3 gap-1.5 border-b border-slate-800 bg-slate-950 px-4 py-2"
        >
          <button
            type="button"
            role="tab"
            data-testid="sgw-workspace-tab-apps"
            aria-selected={activeSection === 'apps'}
            aria-label="SGW 고유 기능 및 허브 앱 탭"
            onClick={() => setActiveSection('apps')}
            className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
              activeSection === 'apps'
                ? 'bg-sky-700 text-white'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            SGW 고유 기능 · 허브
          </button>
          <button
            type="button"
            role="tab"
            data-testid="sgw-workspace-tab-people"
            aria-selected={activeSection === 'people'}
            aria-label="실시간 직원 디렉토리 및 1대1 대화 탭"
            onClick={() => setActiveSection('people')}
            className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
              activeSection === 'people'
                ? 'bg-sky-700 text-white'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            직원 디렉토리 ({people.length})
          </button>
          <button
            type="button"
            role="tab"
            data-testid="sgw-workspace-tab-projects"
            aria-selected={activeSection === 'projects'}
            aria-label="권한 보유 SEDMS 프로젝트 관문 탭"
            onClick={() => setActiveSection('projects')}
            className={`min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
              activeSection === 'projects'
                ? 'bg-sky-700 text-white'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            내 SEDMS 프로젝트 ({ships.length})
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {activeSection === 'apps' && (
            <>
              <div>
                <h3 className="mb-2 text-xs font-bold text-slate-200">
                  SGW 핵심 직원 포털 기능 (동일 오리진 SSO 세션 자동 연동)
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {coreApps.map((app) => {
                    const safeHref = isSafeNavigationUrl(app.href) ? app.href : '/';
                    if (app.id === 'sgmeet' && ships[0]) {
                      return (
                        <button
                          key={app.id}
                          type="button"
                          data-testid="sgw-workspace-launch-sgmeet"
                          aria-label="SGMEET 화상미팅 및 PDF 홀로그램 회의실 열기"
                          onClick={() => {
                            onClose();
                            onOpenPdfHologram(ships[0].id);
                          }}
                          className={`flex flex-col justify-between gap-2 rounded-xl border p-3.5 text-left transition focus-visible:outline-2 focus-visible:outline-sky-400 ${app.accentClass}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            {app.icon}
                            <span className="rounded bg-emerald-900/90 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                              인앱 실행
                            </span>
                          </div>
                          <div>
                            <p className="text-xs font-bold text-white">{app.title}</p>
                            <p className="mt-0.5 text-[11px] text-slate-300">{app.subtitle}</p>
                          </div>
                        </button>
                      );
                    }
                    return (
                      <a
                        key={app.id}
                        href={safeHref}
                        onClick={(e) => handlePortalLinkClick(e, app.title, safeHref, app.kind)}
                        className={`flex flex-col justify-between gap-2 rounded-xl border p-3.5 text-left transition focus-visible:outline-2 focus-visible:outline-sky-400 ${app.accentClass}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          {app.icon}
                          <ExternalLink className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-white">{app.title}</p>
                          <p className="mt-0.5 text-[11px] text-slate-300">{app.subtitle}</p>
                        </div>
                      </a>
                    );
                  })}
                </div>
              </div>

              {/* Connected /api/meta/* Hub Modules */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-100">
                    메타 허브 연동 모듈 (/api/meta/registry · summary)
                  </h3>
                  <span className="text-[11px] text-slate-400">{hubChips.length}개 등록</span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {hubChips.map((chip) => {
                    const hasUrl = Boolean(chip.entryUrl && isSafeNavigationUrl(chip.entryUrl));
                    const isPlanned = chip.status === 'planned';
                    return (
                      <div
                        key={chip.moduleId}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-bold text-white">{chip.name}</p>
                          <p className="truncate text-[10px] text-slate-400">
                            {chip.statusLabel} · {chip.summaryText}
                          </p>
                        </div>
                        {hasUrl && chip.entryUrl && !isPlanned ? (
                          <a
                            href={chip.entryUrl}
                            onClick={(e) =>
                              handlePortalLinkClick(e, chip.name, chip.entryUrl!, 'hub')
                            }
                            aria-label={`${chip.name} 모듈 열기`}
                            className="shrink-0 rounded-lg border border-sky-500/50 bg-sky-950/80 px-2 py-1 text-[10px] font-bold text-sky-200 hover:bg-sky-900"
                          >
                            열기
                          </a>
                        ) : (
                          <span className="shrink-0 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-400">
                            {isPlanned ? '예정' : '확인'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {activeSection === 'people' && (
            <div className="space-y-3" data-testid="sgw-workspace-people-list">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="이름 · 부서 · 계정 식별자(sub) 검색"
                  aria-label="SGW 직원 검색"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 pl-9 pr-3 py-2 text-xs text-white placeholder:text-slate-400 focus:border-sky-400 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {filteredPeople.map((person) => {
                  const rawDm = buildTalkDmUrl(person.sub);
                  const safeDm = isSafeNavigationUrl(rawDm) ? rawDm : SGW_PORTAL_LINKS.talkHome;
                  const dotClass =
                    person.presenceStatus === 'online'
                      ? 'bg-emerald-400'
                      : person.presenceStatus === 'away'
                        ? 'bg-amber-400'
                        : 'bg-slate-500';
                  return (
                    <div
                      key={person.sub}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/85 px-3 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotClass}`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-white">
                            {person.name}
                            {person.isCurrentUser ? ' (나)' : ''}
                          </p>
                          <p className="truncate text-[11px] text-slate-400">
                            {person.dept} · {person.presenceLabelKo} · {person.sub}
                          </p>
                        </div>
                      </div>
                      {!person.isCurrentUser && (
                        <a
                          href={safeDm}
                          onClick={(e) =>
                            handlePortalLinkClick(e, `${person.name} 1:1 메시지`, safeDm, 'talk')
                          }
                          aria-label={`${person.name}에게 1:1 SGTALK 메시지 보내기`}
                          className="shrink-0 inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-sky-500/50 bg-sky-950/80 px-2.5 py-1 text-[11px] font-semibold text-sky-100 hover:bg-sky-900"
                        >
                          <MessageSquare className="h-3 w-3" aria-hidden="true" />
                          <span>DM</span>
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeSection === 'projects' && (
            <div className="space-y-2.5" data-testid="sgw-workspace-projects-list">
              <div className="flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-950/35 px-3 py-2 text-xs text-sky-100">
                <Shield className="h-4 w-4 text-sky-300 shrink-0" aria-hidden="true" />
                <span>
                  각 선박은 서버에서 권한 검증된 SEDMS 프로젝트 가상공간 관문입니다. 승선하면
                  도면·케이블·PDF 홀로그램 화상미팅이 즉시 펼쳐집니다.
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {ships.map((ship) => {
                  const displayName = shipDisplayPrefs[ship.id]?.customName || ship.name;
                  return (
                    <div
                      key={ship.id}
                      className="rounded-xl border border-slate-800 bg-slate-900/85 p-3 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] text-sky-300">
                            {ship.code} · {ship.berthLabel}
                          </p>
                          <p className="truncate text-xs font-bold text-white">{displayName}</p>
                          <p className="text-[11px] text-slate-400">
                            권한: {ship.role} · 상태: {ship.appearance.statusLabelKo}
                          </p>
                        </div>
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0 mt-1"
                          style={{ backgroundColor: ship.appearance.flagHex }}
                          aria-hidden="true"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          aria-label={`${displayName} 프로젝트 가상공간 입장`}
                          onClick={() => {
                            onClose();
                            onBoardShip(ship.id);
                          }}
                          className="inline-flex min-h-[32px] items-center justify-center gap-1 rounded-lg bg-sky-700 px-2.5 py-1 text-xs font-bold text-white hover:bg-sky-600 focus-visible:outline-2 focus-visible:outline-sky-400"
                        >
                          <Anchor className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>프로젝트 입장</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`${displayName} PDF 홀로그램 화상미팅 열기`}
                          onClick={() => {
                            onClose();
                            onOpenPdfHologram(ship.id);
                          }}
                          className="inline-flex min-h-[32px] items-center justify-center gap-1 rounded-lg border border-emerald-500/55 bg-emerald-950/75 px-2.5 py-1 text-xs font-bold text-emerald-100 hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-sky-400"
                        >
                          <Video className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>홀로그램 미팅</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-900/80 px-4 py-2.5 text-[11px] text-slate-300">
          <div className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            <span>
              SGW 단일 계정({user.sub})으로 SEDMS · SEcMS · 360° · Meta 허브 권한이 통합 검증됩니다.
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="항구 3D 화면으로 돌아가기"
            className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-semibold text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            항구로 돌아가기
          </button>
        </div>
      </div>
    </div>
  );
};
