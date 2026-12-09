import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  Building2,
  Cable,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileBarChart2,
  FileText,
  Flag,
  FolderOpen,
  Lightbulb,
  Link2,
  LogOut,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  Ship,
  Sparkles,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  buildProjectNasUrl,
  buildSedmsProjectUrl,
  buildTalkDmUrl,
  buildTalkRoomUrl,
  isSafeNavigationUrl,
  isValidSedmsSsoUrl,
  openSedmsWorkspaceTab,
  SGW_LOGIN_REDIRECT_URL,
  SGW_PORTAL_LINKS,
} from '../deepLink';
import type { HarborPerson, HarborShip } from '../mapping';
import type { HubModuleChipItem } from '../meta/hubChipModel';
import {
  formatNullableKpiValue,
  getMetaModuleStatusLabel,
  PROJECT_OVERVIEW_PLANNED_MESSAGE,
  PROJECT_TEAM_EMPTY_MESSAGE,
  shouldRenderItemSeverityBadge,
  type MetaCablesKeyResponse,
  type MetaDrawingsFilter,
  type MetaDrawingsKeyResponse,
  type MetaKeyItem,
  type MetaProjectOverviewRecentKind,
  type MetaProjectOverviewResponse,
  type MetaRegistryResponse,
  type MetaReportJsonResponse,
} from '../meta/hubTypes';
import {
  CABLE_STATUS_SUBFILTER_OPTIONS,
  DRAWINGS_URGENT_UNSUPPORTED_MESSAGE,
  extractCableProgressSummary,
  filterCableItemsByStatus,
  formatRelativeUpdatedAt,
  getSecmsLinkRequirement,
  type CableStatusSubFilter,
} from '../meta/keyItemsModel';
import {
  createProjectRequestCoordinator,
  fetchMetaKeyCables,
  fetchMetaKeyDrawings,
  fetchMetaProjectOverview,
  generateMetaReport,
  type ProjectRequestCoordinator,
} from '../meta/metaClient';
import {
  buildReportDownloadFilename,
  formatExecutiveKpiCards,
  isReportIntegrityVerified,
} from '../meta/reportModel';
import { buildProjectEntryOptions } from '../projectEntryOptions';
import type { RuntimeEnv } from '../runtimeEnv';
import type { ShipAccessEvaluation } from '../shipAccessPolicy';
import type { PreviewBridgeTarget } from './SgwBridgePreviewModal';
import { ShipKeyItemsTab } from './ShipKeyItemsTab';

export type ProjectSpaceTabId =
  | 'overview'
  | 'drawings'
  | 'cables'
  | 'team'
  | 'files'
  | 'chat'
  | 'report'
  | 'key-items';

const PROJECT_SPACE_TABS: ReadonlyArray<{
  id: ProjectSpaceTabId;
  label: string;
  aria: string;
  testId: string;
}> = [
  { id: 'overview', label: '개요', aria: '프로젝트 개요 탭', testId: 'onboard-tab-overview' },
  { id: 'drawings', label: '도면', aria: 'SEDMS 도면 탭', testId: 'onboard-tab-drawings' },
  { id: 'cables', label: '케이블', aria: 'SEcMS 케이블 탭', testId: 'onboard-tab-cables' },
  { id: 'team', label: '팀', aria: '프로젝트 팀 구성원 탭', testId: 'onboard-tab-team' },
  { id: 'files', label: '자료', aria: 'NAS 프로젝트 자료 탭', testId: 'onboard-tab-files' },
  { id: 'chat', label: '대화', aria: 'SG Talk 프로젝트 대화 탭', testId: 'onboard-tab-chat' },
  { id: 'report', label: '리포트', aria: '프로젝트 통합 리포트 탭', testId: 'onboard-tab-report' },
  {
    id: 'key-items',
    label: '핵심 항목',
    aria: '통합 핵심 항목 검색 탭',
    testId: 'onboard-tab-key-items',
  },
];

const RECENT_KIND_LABEL: Readonly<Record<MetaProjectOverviewRecentKind, string>> = {
  revision: '개정',
  approval: '결재',
  comment: '코멘트',
};

const REPORT_DAY_OPTIONS = [7, 14, 30] as const;

function describeSedmsRoleScope(role: string): string {
  const normalized = role.trim().toLowerCase();
  if (normalized === 'manager' || normalized === 'admin') {
    return 'SEDMS 승인 · 도면 개정 · 케이블 · 리포트 전체 권한 확인됨';
  }
  if (normalized === 'designer') {
    return 'SEDMS 도면 등록 · 수정 · 리뷰 협업 권한 확인됨';
  }
  if (normalized === 'reviewer') {
    return 'SEDMS 도면 검토 · 코멘트 · 화상 리뷰 권한 확인됨';
  }
  return 'SEDMS 프로젝트 도면 및 현황 열람 권한 확인됨';
}

export interface OnboardPanelProps {
  ship: HarborShip | null;
  customDisplayName?: string;
  phase: 'harbor' | 'boarding' | 'onboard';
  runtimeEnv: RuntimeEnv;
  people?: HarborPerson[];
  hubRegistry?: MetaRegistryResponse | null;
  hubChips?: HubModuleChipItem[];
  /** Optional initial tab & pre-seeded responses for deterministic SSR / unit tests. */
  initialTab?: ProjectSpaceTabId;
  initialOverview?: MetaProjectOverviewResponse | null;
  initialDrawings?: MetaDrawingsKeyResponse | null;
  initialCables?: MetaCablesKeyResponse | null;
  initialReport?: MetaReportJsonResponse | null;
  onHighlightShip?: (shipId: string) => void;
  onOpenReport?: (shipId: string) => void;
  onOpenPdfHologram?: (shipId: string, doc?: MetaKeyItem | null) => void;
  onOpenSedmsWorkspace?: (projectId: string, url?: string | null, label?: string) => void;
  onOpenPreviewBridge?: (target: PreviewBridgeTarget) => void;
  onPermissionDenied?: (shipId: string, message?: string) => void;
  shipAccessEvaluation?: ShipAccessEvaluation | null;
  onVerifyShipAccess?: (shipId: string) => void;
  onToast?: (message: string) => void;
  onPreviewLinkBlocked: (featureLabel: string) => void;
  onDisembark: () => void;
}

const STATUS_CHIP_CLASS: Record<HarborShip['statusTone'], string> = {
  active: 'border-sky-400/60 bg-sky-950/80 text-sky-200',
  review: 'border-amber-400/60 bg-amber-950/80 text-amber-200',
  hold: 'border-rose-400/60 bg-rose-950/80 text-rose-200',
  completed: 'border-emerald-400/60 bg-emerald-950/80 text-emerald-200',
  neutral: 'border-slate-500/60 bg-slate-800 text-slate-200',
};

export const OnboardPanel: React.FC<OnboardPanelProps> = ({
  ship,
  customDisplayName,
  phase,
  runtimeEnv,
  people = [],
  hubRegistry = null,
  hubChips = [],
  initialTab = 'overview',
  initialOverview = null,
  initialDrawings = null,
  initialCables = null,
  initialReport = null,
  onHighlightShip,
  onOpenReport,
  onOpenPdfHologram,
  onOpenSedmsWorkspace,
  onOpenPreviewBridge,
  onPermissionDenied,
  shipAccessEvaluation = null,
  onVerifyShipAccess,
  onToast,
  onPreviewLinkBlocked,
  onDisembark,
}) => {
  const [activeTab, setActiveTab] = useState<ProjectSpaceTabId>(initialTab);
  const [selectedEntryId, setSelectedEntryId] = useState<string>('sedms');

  // 사이클3: 선택한 탭이 모바일 가로 스크롤 밖으로 밀리지 않게 자동으로 보이게 한다
  const tabListRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const list = tabListRef.current;
    if (!list || typeof list.querySelector !== 'function') return;
    const activeEl = list.querySelector('[aria-selected="true"]') as HTMLElement | null;
    activeEl?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [activeTab]);

  // 사이클3: 모바일 바텀시트 — 핸들을 아래로 80px 이상 밀면 닫기(하선)
  const sheetDragStartYRef = useRef<number | null>(null);
  const handleSheetPointerDown = (e: React.PointerEvent) => {
    sheetDragStartYRef.current = e.clientY;
  };
  const handleSheetPointerUp = (e: React.PointerEvent) => {
    const start = sheetDragStartYRef.current;
    sheetDragStartYRef.current = null;
    if (start !== null && e.clientY - start > 80) onDisembark();
  };
  const handleSheetPointerCancel = () => {
    sheetDragStartYRef.current = null;
  };

  // Tab data states (scoped strictly to current ship.id via coordinator)
  const [overviewData, setOverviewData] = useState<MetaProjectOverviewResponse | null>(
    initialOverview,
  );
  const [overviewLoading, setOverviewLoading] = useState<boolean>(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [drawingsFilter, setDrawingsFilter] = useState<MetaDrawingsFilter>('latest');
  const [drawingsData, setDrawingsData] = useState<MetaDrawingsKeyResponse | null>(initialDrawings);
  const [drawingsLoading, setDrawingsLoading] = useState<boolean>(false);
  const [drawingsError, setDrawingsError] = useState<string | null>(null);

  const [cablesData, setCablesData] = useState<MetaCablesKeyResponse | null>(initialCables);
  const [cablesLoading, setCablesLoading] = useState<boolean>(false);
  const [cablesError, setCablesError] = useState<string | null>(null);
  const [cableSubFilter, setCableSubFilter] = useState<CableStatusSubFilter>('all');

  const [reportDays, setReportDays] = useState<number>(7);
  const [reportData, setReportData] = useState<MetaReportJsonResponse | null>(initialReport);
  const [reportLoading, setReportLoading] = useState<boolean>(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [copiedReportMd, setCopiedReportMd] = useState<boolean>(false);

  const coordinatorRef = useRef<ProjectRequestCoordinator | null>(null);
  if (!coordinatorRef.current) {
    coordinatorRef.current = createProjectRequestCoordinator(ship?.id ?? null);
  }

  useEffect(() => {
    setActiveTab(initialTab);
    setSelectedEntryId('sedms');
    setOverviewData(initialOverview);
    setOverviewError(null);
    setDrawingsFilter('latest');
    setDrawingsData(initialDrawings);
    setDrawingsError(null);
    setCablesData(initialCables);
    setCablesError(null);
    setCableSubFilter('all');
    setReportDays(7);
    setReportData(initialReport);
    setReportError(null);
    setCopiedReportMd(false);
    coordinatorRef.current?.switchProject(ship?.id ?? null);
  }, [ship?.id, initialTab, initialOverview, initialDrawings, initialCables, initialReport]);

  useEffect(() => {
    return () => {
      coordinatorRef.current?.cancelAll();
    };
  }, []);

  const shipId = ship?.id ?? null;

  // Load GET /api/meta/projects/overview?project=<id> whenever onboarded
  useEffect(() => {
    if (!shipId || phase !== 'onboard') return;
    if (initialOverview && initialOverview.projectId === shipId) return;

    const coordinator = coordinatorRef.current;
    if (!coordinator) return;
    coordinator.switchProject(shipId);
    setOverviewLoading(true);
    setOverviewError(null);

    void coordinator
      .run(shipId, 'project-overview', (signal) =>
        fetchMetaProjectOverview({ project: shipId }, { runtimeEnv, signal }),
      )
      .then((outcome) => {
        if (outcome.stale || !outcome.result) return;
        setOverviewLoading(false);
        const res = outcome.result;
        if (res.ok) {
          setOverviewData(res.data);
        } else if (res.code === 'ERR_AUTH_REQUIRED') {
          const target =
            res.redirectUrl && isSafeNavigationUrl(res.redirectUrl)
              ? res.redirectUrl
              : SGW_LOGIN_REDIRECT_URL;
          window.location.replace(target);
        } else if (res.code === 'ERR_PROJECT_FORBIDDEN') {
          onPermissionDenied?.(shipId, '이 프로젝트 승선 권한이 없습니다');
        } else if (res.code !== 'ERR_ABORTED') {
          setOverviewError(res.message);
        }
      });
  }, [shipId, phase, runtimeEnv, initialOverview, onPermissionDenied]);

  // Load drawings when 도면 tab is active
  useEffect(() => {
    if (!shipId || phase !== 'onboard' || activeTab !== 'drawings') return;
    const coordinator = coordinatorRef.current;
    if (!coordinator) return;
    coordinator.switchProject(shipId);
    setDrawingsLoading(true);
    setDrawingsError(null);

    void coordinator
      .run(shipId, `project-drawings-${drawingsFilter}`, (signal) =>
        fetchMetaKeyDrawings({ project: shipId, limit: 20, filter: drawingsFilter }, { runtimeEnv, signal }),
      )
      .then((outcome) => {
        if (outcome.stale || !outcome.result) return;
        setDrawingsLoading(false);
        const res = outcome.result;
        if (res.ok) {
          setDrawingsData(res.data);
        } else if (res.code === 'ERR_AUTH_REQUIRED') {
          const target =
            res.redirectUrl && isSafeNavigationUrl(res.redirectUrl)
              ? res.redirectUrl
              : SGW_LOGIN_REDIRECT_URL;
          window.location.replace(target);
        } else if (res.code === 'ERR_PROJECT_FORBIDDEN') {
          onPermissionDenied?.(shipId, '이 프로젝트 승선 권한이 없습니다');
        } else if (res.code !== 'ERR_ABORTED') {
          setDrawingsError(res.message);
        }
      });
  }, [shipId, phase, activeTab, drawingsFilter, runtimeEnv, onPermissionDenied]);

  // Load cables when 케이블 tab is active
  useEffect(() => {
    if (!shipId || phase !== 'onboard' || activeTab !== 'cables') return;
    const coordinator = coordinatorRef.current;
    if (!coordinator) return;
    coordinator.switchProject(shipId);
    setCablesLoading(true);
    setCablesError(null);

    void coordinator
      .run(shipId, 'project-cables', (signal) =>
        fetchMetaKeyCables({ project: shipId, warnPct: 85, limit: 30 }, { runtimeEnv, signal }),
      )
      .then((outcome) => {
        if (outcome.stale || !outcome.result) return;
        setCablesLoading(false);
        const res = outcome.result;
        if (res.ok) {
          setCablesData(res.data);
        } else if (res.code === 'ERR_AUTH_REQUIRED') {
          const target =
            res.redirectUrl && isSafeNavigationUrl(res.redirectUrl)
              ? res.redirectUrl
              : SGW_LOGIN_REDIRECT_URL;
          window.location.replace(target);
        } else if (res.code === 'ERR_PROJECT_FORBIDDEN') {
          onPermissionDenied?.(shipId, '이 프로젝트 승선 권한이 없습니다');
        } else if (res.code !== 'ERR_ABORTED') {
          setCablesError(res.message);
        }
      });
  }, [shipId, phase, activeTab, runtimeEnv, onPermissionDenied]);

  // Load report when 리포트 tab is active
  useEffect(() => {
    if (!shipId || phase !== 'onboard' || activeTab !== 'report') return;
    const coordinator = coordinatorRef.current;
    if (!coordinator) return;
    coordinator.switchProject(shipId);
    setReportLoading(true);
    setReportError(null);

    void coordinator
      .run(shipId, `project-report-${reportDays}`, (signal) =>
        generateMetaReport({ project: shipId, days: reportDays, format: 'json' }, { runtimeEnv, signal }),
      )
      .then((outcome) => {
        if (outcome.stale || !outcome.result) return;
        setReportLoading(false);
        const res = outcome.result;
        if (res.ok && res.data.format === 'json') {
          setReportData(res.data.report);
        } else if (!res.ok) {
          if (res.code === 'ERR_AUTH_REQUIRED') {
            const target =
              res.redirectUrl && isSafeNavigationUrl(res.redirectUrl)
                ? res.redirectUrl
                : SGW_LOGIN_REDIRECT_URL;
            window.location.replace(target);
          } else if (res.code === 'ERR_PROJECT_FORBIDDEN') {
            onPermissionDenied?.(shipId, '이 프로젝트 승선 권한이 없습니다');
          } else if (res.code !== 'ERR_ABORTED') {
            setReportError(res.message);
          }
        }
      });
  }, [shipId, phase, activeTab, reportDays, runtimeEnv, onPermissionDenied]);

  const entryOptions = useMemo(
    () => (ship ? buildProjectEntryOptions(ship, hubChips) : []),
    [ship, hubChips],
  );

  const peopleBySub = useMemo(
    () => new Map<string, HarborPerson>(people.map((p) => [p.sub, p])),
    [people],
  );

  if (!ship || phase === 'harbor') return null;

  const isPreview = runtimeEnv === 'preview';
  const displayTitle = customDisplayName || ship.name;

  const rawChatHref = buildTalkRoomUrl(ship.id);
  const safeChatHref = isSafeNavigationUrl(rawChatHref) ? rawChatHref : SGW_PORTAL_LINKS.talkHome;
  const rawNasHref = buildProjectNasUrl(ship.id);
  const safeNasHref = isSafeNavigationUrl(rawNasHref) ? rawNasHref : SGW_PORTAL_LINKS.nas;

  let sedmsProjectHref: string = SGW_PORTAL_LINKS.sedmsProjects;
  try {
    const built = buildSedmsProjectUrl(ship.id);
    if (isValidSedmsSsoUrl(built)) {
      sedmsProjectHref = built;
    }
  } catch {
    sedmsProjectHref = SGW_PORTAL_LINKS.sedmsProjects;
  }

  const triggerSedmsWorkspace = (url?: string | null, featureLabel?: string) => {
    const targetUrl = url && isValidSedmsSsoUrl(url) ? url : sedmsProjectHref;
    const label = featureLabel ?? displayTitle;
    if (onOpenSedmsWorkspace) {
      onOpenSedmsWorkspace(ship.id, targetUrl, label);
      return;
    }
    if (isPreview) {
      onPreviewLinkBlocked(`SEDMS 작업창(${ship.code})`);
      return;
    }
    openSedmsWorkspaceTab({ projectId: ship.id, url: targetUrl });
  };

  const handleCopyReportMarkdown = async () => {
    const res = await generateMetaReport(
      { project: ship.id, days: reportDays, format: 'md' },
      { runtimeEnv },
    );
    if (!res.ok || res.data.format !== 'md') {
      onToast?.('마크다운 리포트를 불러오지 못했습니다.');
      return;
    }
    try {
      await navigator.clipboard.writeText(res.data.markdown);
      setCopiedReportMd(true);
      onToast?.('마크다운 리포트를 클립보드에 복사했습니다.');
      window.setTimeout(() => setCopiedReportMd(false), 1800);
    } catch {
      onToast?.('클립보드 복사에 실패했습니다.');
    }
  };

  const handleDownloadReportMarkdown = async () => {
    const res = await generateMetaReport(
      { project: ship.id, days: reportDays, format: 'md' },
      { runtimeEnv },
    );
    if (!res.ok || res.data.format !== 'md') {
      onToast?.('마크다운 리포트를 내려받지 못했습니다.');
      return;
    }
    const blob = new Blob([res.data.markdown], { type: 'text/markdown;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = buildReportDownloadFilename(ship.id, reportData?.generatedAt ?? null);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(blobUrl);
    onToast?.('마크다운 리포트를 내려받았습니다.');
  };

  if (phase === 'boarding') {
    return (
      <div
        role="status"
        aria-live="polite"
        data-testid="boarding-transition-banner"
        className="fixed inset-x-0 bottom-24 z-40 flex justify-center px-3 pointer-events-none"
      >
        <div className="inline-flex items-center gap-2.5 rounded-xl border border-sky-400/60 bg-slate-950/95 px-4 py-2.5 text-sm font-semibold text-white shadow-2xl">
          <Anchor className="h-4 w-4 text-sky-400" aria-hidden="true" />
          <span>
            {displayTitle} ({ship.code}) 승선 중...
          </span>
        </div>
      </div>
    );
  }

  const cableProgress = cablesData ? extractCableProgressSummary(cablesData) : null;
  const secmsLinkReq = cablesData ? getSecmsLinkRequirement(cablesData) : null;
  const filteredCables = cablesData
    ? filterCableItemsByStatus(cablesData.items, cableSubFilter)
    : [];
  const reportKpiCards = reportData ? formatExecutiveKpiCards(reportData.executiveKpi) : [];
  const reportVerified = reportData ? isReportIntegrityVerified(reportData.integrity) : false;

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 flex h-[65vh] max-h-[calc(100vh-4.5rem)] justify-center lg:inset-y-0 lg:left-auto lg:right-0 lg:h-full lg:max-h-none lg:w-[440px] xl:w-[460px]"
      role="dialog"
      aria-modal="false"
      aria-labelledby="onboard-panel-title"
      data-testid="onboard-panel"
      data-layout="docked"
    >
      <div className="flex h-full w-full flex-col overflow-hidden rounded-t-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl lg:rounded-none lg:rounded-l-2xl">
        {/* 모바일 바텀시트 핸들 (lg 이상 숨김) — 아래로 밀면 닫힘 */}
        <div
          data-testid="onboard-sheet-handle"
          role="separator"
          aria-label="아래로 밀어 프로젝트 공간 닫기"
          onPointerDown={handleSheetPointerDown}
          onPointerUp={handleSheetPointerUp}
          onPointerCancel={handleSheetPointerCancel}
          className="flex h-6 shrink-0 cursor-row-resize touch-none items-center justify-center lg:hidden"
        >
          <span className="h-1.5 w-10 rounded-full bg-slate-600" aria-hidden="true" />
        </div>
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-2.5 border-b border-slate-800 bg-slate-950/75 px-4 py-3.5 sm:px-5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/40 bg-sky-950/80 text-sky-300">
              <Ship className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-300">
                <span className="font-mono">
                  {ship.berthLabel} · {ship.code}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-semibold ${STATUS_CHIP_CLASS[ship.statusTone]}`}
                >
                  <Flag className="h-3 w-3" aria-hidden="true" />
                  {ship.appearance.statusLabelKo}
                </span>
                <span className="text-[11px] text-sky-300 font-semibold">프로젝트 공간</span>
              </div>
              <h2
                id="onboard-panel-title"
                className="truncate text-base font-bold text-white"
              >
                {displayTitle}
              </h2>
              {customDisplayName && customDisplayName !== ship.name && (
                <p className="truncate text-[11px] text-sky-300">
                  내 화면 표시 이름 · 원래 이름: {ship.name}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="onboard-sedms-workspace-btn"
              onClick={() => triggerSedmsWorkspace(sedmsProjectHref, displayTitle)}
              aria-label={`${displayTitle} SEDMS 작업창 새 탭으로 열기`}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-600 focus-visible:outline-2 focus-visible:outline-sky-300 whitespace-nowrap"
            >
              <span>SEDMS 작업창 열기</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
            {onOpenReport && (
              <button
                type="button"
                data-testid="onboard-report-btn"
                onClick={() => onOpenReport(ship.id)}
                aria-label={`${displayTitle} 통합 리포트 창 열기`}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1 rounded-lg border border-sky-500/60 bg-sky-950/75 px-2.5 py-1 text-xs font-semibold text-sky-100 hover:bg-sky-900/80 focus-visible:outline-2 focus-visible:outline-sky-400 whitespace-nowrap"
              >
                <FileBarChart2 className="h-3.5 w-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">리포트</span>
                <span className="hidden sm:inline">전체 리포트</span>
              </button>
            )}
            <button
              type="button"
              data-testid="onboard-disembark-btn"
              onClick={onDisembark}
              aria-label={`${ship.name}에서 하선하기`}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-rose-500/55 bg-rose-950/70 px-2.5 py-1 text-xs font-semibold text-rose-100 hover:bg-rose-900/75 focus-visible:outline-2 focus-visible:outline-sky-400 whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>하선</span>
            </button>
            <button
              type="button"
              onClick={onDisembark}
              aria-label="선상 패널 닫고 하선"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Live Ship Access Permission Confirmation Bar (배 접근 권한 확인) */}
        {shipAccessEvaluation && (
          <div
            data-testid="onboard-access-verification-strip"
            data-access-status={shipAccessEvaluation.status}
            className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs sm:px-5 ${
              shipAccessEvaluation.status === 'denied'
                ? 'border-rose-500/50 bg-rose-950/60 text-rose-100'
                : shipAccessEvaluation.status === 'unmapped' ||
                    shipAccessEvaluation.status === 'unavailable'
                  ? 'border-amber-400/50 bg-amber-950/50 text-amber-100'
                  : 'border-emerald-500/40 bg-emerald-950/45 text-emerald-100'
            }`}
          >
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-300" aria-hidden="true" />
              <span className="font-bold">{shipAccessEvaluation.badgeLabel}</span>
              {shipAccessEvaluation.capabilities.length > 0 && (
                <div className="hidden md:flex items-center gap-1">
                  {shipAccessEvaluation.capabilities.slice(0, 4).map((cap) => (
                    <span
                      key={cap}
                      className="rounded border border-emerald-400/40 bg-slate-950/75 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-100"
                    >
                      {cap}
                    </span>
                  ))}
                </div>
              )}
            </div>
            {onVerifyShipAccess && (
              <button
                type="button"
                data-testid="onboard-access-recheck-btn"
                disabled={shipAccessEvaluation.status === 'checking'}
                onClick={() => onVerifyShipAccess(ship.id)}
                aria-label={`${displayTitle} 접근 권한 재확인`}
                className="inline-flex min-h-[28px] shrink-0 items-center gap-1 rounded-lg border border-slate-600/80 bg-slate-900/90 px-2 py-0.5 text-[11px] font-semibold text-slate-100 hover:bg-slate-800 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-sky-300"
              >
                <RefreshCw
                  className={`h-3 w-3 ${shipAccessEvaluation.status === 'checking' ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>권한 재확인</span>
              </button>
            )}
          </div>
        )}

        {/* 7 Project Space Tabs (+ integrated key-items search) */}
        <div
          role="tablist"
          aria-label="프로젝트 공간 탭"
          data-testid="onboard-panel-tabs"
          ref={tabListRef}
          className="flex items-center gap-1 overflow-x-auto border-b border-slate-800 bg-slate-950/90 px-3 py-2 meta-scroll"
        >
          {PROJECT_SPACE_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={tab.aria}
                data-testid={tab.testId}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  active
                    ? 'bg-sky-700 text-white shadow'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* TAB 1: 개요 */}
          {activeTab === 'overview' && (
            <div data-testid="onboard-pane-overview" className="space-y-4">
              {/* Server Project Overview (GET /api/meta/projects/overview) */}
              {overviewLoading ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3.5 py-3 text-xs text-slate-300">
                  프로젝트 개요를 불러오는 중...
                </div>
              ) : overviewError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/60 bg-rose-950/60 px-3.5 py-3 text-xs text-rose-100"
                >
                  {overviewError}
                </div>
              ) : overviewData?.status === 'planned' ? (
                <div
                  data-testid="project-overview-planned"
                  className="rounded-xl border border-dashed border-slate-600 bg-slate-950/75 px-4 py-3 text-xs font-semibold text-slate-200"
                >
                  {PROJECT_OVERVIEW_PLANNED_MESSAGE}
                </div>
              ) : overviewData ? (
                <div
                  data-testid="project-overview-summary"
                  className="rounded-xl border border-slate-800 bg-slate-950/85 p-3.5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2 text-slate-200">
                      <span className="font-bold text-white">
                        {overviewData.project?.name || displayTitle}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span>공정: {overviewData.project?.phase ?? '—'}</span>
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span>
                        갱신:{' '}
                        {overviewData.project?.updated_at
                          ? formatRelativeUpdatedAt(overviewData.project.updated_at)
                          : '—'}
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-sky-300">
                      권한: {overviewData.me?.role ?? ship.role}
                    </span>
                  </div>

                  {/* Counts KPI (null -> "—", tabular numerals) */}
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-2">
                      <p className="text-[11px] text-slate-300">개정 도면</p>
                      <p
                        data-testid="overview-count-drawings"
                        className="mt-0.5 font-mono text-base font-bold text-white tabular-nums"
                      >
                        {formatNullableKpiValue(overviewData.counts.drawings)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-2">
                      <p className="text-[11px] text-slate-300">결재 대기</p>
                      <p
                        data-testid="overview-count-pending"
                        className="mt-0.5 font-mono text-base font-bold text-amber-200 tabular-nums"
                      >
                        {formatNullableKpiValue(overviewData.counts.pendingApprovals)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-2">
                      <p className="text-[11px] text-slate-300">열린 코멘트</p>
                      <p
                        data-testid="overview-count-comments"
                        title={
                          overviewData.counts.openComments === null ? '원천 없음' : undefined
                        }
                        className="mt-0.5 font-mono text-base font-bold text-slate-200 tabular-nums"
                      >
                        {formatNullableKpiValue(overviewData.counts.openComments)}
                      </p>
                      <p
                        data-testid="overview-count-comments-hint"
                        className="mt-0.5 text-[10px] font-medium text-slate-400"
                      >
                        {overviewData.counts.openComments === 0
                          ? '열린 코멘트 없음'
                          : overviewData.counts.openComments === null
                            ? '집계 원천 없음'
                            : 'SEDMS 코멘트 기준'}
                      </p>
                    </div>
                  </div>

                  {overviewData.recent.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold text-slate-300">최근 프로젝트 활동</p>
                      <ul className="space-y-1">
                        {overviewData.recent.slice(0, 4).map((ev, idx) => (
                          <li
                            key={`${ev.kind}-${ev.code}-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-900/75 px-2.5 py-1.5 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="shrink-0 font-mono text-[10px] font-bold text-sky-300">
                                {RECENT_KIND_LABEL[ev.kind]}
                              </span>
                              <span className="shrink-0 font-mono text-[11px] text-slate-300">
                                {ev.code}
                              </span>
                              <span className="truncate text-slate-100">{ev.title}</span>
                            </div>
                            <span className="shrink-0 text-[10px] text-slate-400">
                              {ev.at ? formatRelativeUpdatedAt(ev.at) : '날짜 없음'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : null}

              {/* Hub Module Status Grid (hub/summary) */}
              {hubChips.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-slate-200">연동 시스템 현황</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {hubChips.map((chip) => (
                      <div
                        key={chip.moduleId}
                        className="rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate font-semibold text-white">{chip.name}</span>
                          <span className="shrink-0 text-[10px] font-bold text-sky-300">
                            {chip.statusLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-slate-300">
                          {chip.summaryText || getMetaModuleStatusLabel(chip.status)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Metadata Grid */}
              <dl className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-800 bg-slate-950/85 p-3.5 text-xs">
                <div>
                  <dt className="text-slate-400">내 역할</dt>
                  <dd className="mt-0.5 font-semibold text-white">
                    {overviewData?.me?.role ?? ship.role}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">상태</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 font-semibold text-white">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: ship.appearance.flagHex }}
                      aria-hidden="true"
                    />
                    <span>
                      {ship.status} ({ship.appearance.statusLabelKo})
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-400">최근 갱신 시각</dt>
                  <dd className="mt-0.5 font-mono text-slate-200">{ship.updatedAt}</dd>
                </div>
                <div>
                  <dt className="text-slate-400">갑판 불빛 (7일 기준)</dt>
                  <dd className="mt-0.5 inline-flex items-center gap-1 font-semibold">
                    <Lightbulb
                      className={`h-3.5 w-3.5 ${
                        ship.appearance.hasDeckLights ? 'text-amber-300' : 'text-slate-500'
                      }`}
                      aria-hidden="true"
                    />
                    <span
                      className={
                        ship.appearance.hasDeckLights ? 'text-amber-200' : 'text-slate-400'
                      }
                    >
                      {ship.appearance.hasDeckLights ? '점등 (최근 활동)' : '소등 (7일 경과)'}
                    </span>
                  </dd>
                </div>
              </dl>

              {/* SEDMS Project Gateway Role Permission Verification Banner */}
              <div
                data-testid="onboard-sedms-permission-badge"
                className="flex items-start gap-2 rounded-xl border border-emerald-500/45 bg-emerald-950/35 px-3 py-2 text-xs text-emerald-100"
              >
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="font-bold text-white">
                    SEDMS 프로젝트 가상공간 권한 확인 완료 ({overviewData?.me?.role ?? ship.role})
                  </p>
                  <p className="text-[11px] text-emerald-200/90">
                    {describeSedmsRoleScope(overviewData?.me?.role ?? ship.role)}
                  </p>
                </div>
              </div>

              {onOpenPdfHologram && (
                <button
                  type="button"
                  data-testid="onboard-pdf-hologram-btn"
                  aria-label={`${displayTitle} PDF 홀로그램 도면 및 SGMEET 화상미팅 열기`}
                  onClick={() => onOpenPdfHologram(ship.id, null)}
                  className="inline-flex w-full min-h-[40px] items-center justify-center gap-2 rounded-xl border border-cyan-400/65 bg-gradient-to-r from-cyan-900/90 to-sky-900/90 px-4 py-2 text-xs sm:text-sm font-bold text-cyan-50 shadow-lg hover:from-cyan-800 hover:to-sky-800 focus-visible:outline-2 focus-visible:outline-cyan-300"
                >
                  <Sparkles className="h-4 w-4 text-cyan-300 shrink-0" aria-hidden="true" />
                  <span>PDF 홀로그램 펼치기 · SGMEET 화상미팅</span>
                </button>
              )}

              {/* Selectable Project Entry System Options (SEDMS opens in named new tab) */}
              {entryOptions.length > 0 && (() => {
                const activeOpt =
                  entryOptions.find((opt) => opt.id === selectedEntryId && !opt.disabled) ??
                  entryOptions.find((opt) => !opt.disabled) ??
                  entryOptions[0];
                return (
                  <div
                    data-testid="onboard-entry-options"
                    className="rounded-xl border border-slate-800 bg-slate-950/85 p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-sky-200">
                        진입 시스템 선택 (옵션)
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {activeOpt?.label ?? 'SEDMS'}
                      </span>
                    </div>
                    <div
                      role="radiogroup"
                      aria-label="선상 패널 프로젝트 진입 시스템 선택"
                      className="grid grid-cols-2 sm:grid-cols-3 gap-1.5"
                    >
                      {entryOptions.map((opt) => {
                        const isSel = activeOpt?.id === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={isSel}
                            aria-label={`${opt.label} 진입 선택 (${opt.statusLabel})`}
                            disabled={opt.disabled}
                            onClick={() => setSelectedEntryId(opt.id)}
                            className={`rounded-lg border px-2.5 py-1.5 text-left text-xs transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                              opt.disabled
                                ? 'cursor-not-allowed border-dashed border-slate-700 bg-slate-900/60 text-slate-400 opacity-75'
                                : isSel
                                  ? 'border-sky-400 bg-sky-900/80 font-bold text-white'
                                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-sky-500/70 hover:bg-slate-800'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="truncate font-semibold">{opt.label}</span>
                              <span className="shrink-0 text-[10px] text-slate-300">
                                {opt.statusLabel}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    {activeOpt && activeOpt.href && !activeOpt.disabled && (
                      <a
                        href={activeOpt.href}
                        onClick={(e) => {
                          if (activeOpt.kind === 'sedms' || isValidSedmsSsoUrl(activeOpt.href!)) {
                            e.preventDefault();
                            triggerSedmsWorkspace(activeOpt.href, displayTitle);
                            return;
                          }
                          if (isPreview) {
                            e.preventDefault();
                            if (onOpenPreviewBridge) {
                              onOpenPreviewBridge({
                                featureLabel: activeOpt.previewFeatureLabel,
                                targetUrl: activeOpt.href,
                                projectId: ship.id,
                                projectName: displayTitle,
                                moduleId: activeOpt.moduleId ?? null,
                                kind: activeOpt.kind,
                              });
                            } else {
                              onPreviewLinkBlocked(activeOpt.previewFeatureLabel);
                            }
                          }
                        }}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                      >
                        <span>
                          {activeOpt.id === 'sedms'
                            ? 'SEDMS 에서 열기 (새 탭 작업창)'
                            : `${activeOpt.label}에서 열기`}
                        </span>
                        <ExternalLink className="h-4 w-4" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                );
              })()}

              {/* Quick SGW Workspace Shortcuts (NAS 폴더 · SG Talk) */}
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={safeNasHref}
                  onClick={(e) => {
                    if (isPreview) {
                      e.preventDefault();
                      if (onOpenPreviewBridge) {
                        onOpenPreviewBridge({
                          featureLabel: `NAS 폴더(${ship.code})`,
                          targetUrl: safeNasHref,
                          projectId: ship.id,
                          projectName: displayTitle,
                          kind: 'nas',
                        });
                      } else {
                        onPreviewLinkBlocked(`NAS 폴더(${ship.code})`);
                      }
                    }
                  }}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-teal-300 shrink-0" aria-hidden="true" />
                  <span>NAS 폴더</span>
                </a>
                <a
                  href={safeChatHref}
                  onClick={(e) => {
                    if (isPreview) {
                      e.preventDefault();
                      if (onOpenPreviewBridge) {
                        onOpenPreviewBridge({
                          featureLabel: `SG Talk(${ship.code})`,
                          targetUrl: safeChatHref,
                          projectId: ship.id,
                          projectName: displayTitle,
                          kind: 'talk',
                        });
                      } else {
                        onPreviewLinkBlocked(`SG Talk(${ship.code})`);
                      }
                    }
                  }}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  <MessageSquare className="h-3.5 w-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                  <span>SG Talk</span>
                </a>
              </div>
            </div>
          )}

          {/* TAB 2: 도면 (GET /api/meta/drawings/key) */}
          {activeTab === 'drawings' && (
            <div data-testid="onboard-pane-drawings" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="group"
                  aria-label="도면 필터"
                  className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5"
                >
                  {(
                    [
                      { id: 'latest', label: '최신 도면' },
                      { id: 'pending', label: '결재 진행' },
                      { id: 'urgent', label: '긴급' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      data-testid={`drawings-filter-${opt.id}`}
                      aria-label={`${opt.label} 필터 보기`}
                      aria-pressed={drawingsFilter === opt.id}
                      onClick={() => setDrawingsFilter(opt.id)}
                      className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-sky-400 ${
                        drawingsFilter === opt.id
                          ? 'bg-sky-700 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => triggerSedmsWorkspace(sedmsProjectHref, `${displayTitle} 도면`)}
                  aria-label="SEDMS 도면 뷰어·결재 작업창 새 탭 열기"
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-sky-500/60 bg-sky-950/70 px-2.5 py-1 text-xs font-semibold text-sky-100 hover:bg-sky-900"
                >
                  <span>도면 뷰어·결재 (새 탭)</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>

              {drawingsData?.kpi && (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg border border-slate-800 bg-slate-950/85 px-2.5 py-2">
                    <p className="text-[11px] text-slate-300">개정 도면</p>
                    <p className="font-mono text-sm font-bold text-white tabular-nums">
                      {formatNullableKpiValue(drawingsData.kpi.drawingRevisionCount)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/85 px-2.5 py-2">
                    <p className="text-[11px] text-slate-300">결재 진행</p>
                    <p className="font-mono text-sm font-bold text-amber-200 tabular-nums">
                      {formatNullableKpiValue(drawingsData.kpi.drawingPendingApproval)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-950/85 px-2.5 py-2">
                    <p className="text-[11px] text-slate-300">긴급 코멘트</p>
                    <p
                      title={
                        drawingsData.kpi.urgentComments === null ? '원천 없음' : undefined
                      }
                      className="font-mono text-sm font-bold text-slate-200 tabular-nums"
                    >
                      {formatNullableKpiValue(drawingsData.kpi.urgentComments)}
                    </p>
                  </div>
                </div>
              )}

              {drawingsLoading ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3.5 py-4 text-center text-xs text-slate-300">
                  SEDMS 도면 목록을 불러오는 중...
                </div>
              ) : drawingsError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/60 bg-rose-950/60 px-3.5 py-3 text-xs text-rose-100"
                >
                  {drawingsError}
                </div>
              ) : drawingsData?.unsupported ? (
                <div
                  data-testid="drawings-urgent-unsupported"
                  className="rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-4 text-center text-xs font-semibold text-slate-200"
                >
                  {DRAWINGS_URGENT_UNSUPPORTED_MESSAGE}
                </div>
              ) : drawingsData && drawingsData.items.length > 0 ? (
                <ul className="space-y-2">
                  {drawingsData.items.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-xl border border-slate-800 bg-slate-950/85 p-3 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs">
                            <FileText
                              className="h-3.5 w-3.5 text-sky-400 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="font-mono font-bold text-sky-200">{item.code}</span>
                            <span className="text-slate-300">{String(item.metric || '—')}</span>
                            {shouldRenderItemSeverityBadge(item) && item.severity && (
                              <span className="text-[10px] font-semibold text-amber-200">
                                {item.severity}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs font-semibold text-white">{item.title}</p>
                        </div>
                        <span className="shrink-0 text-[11px] text-slate-400">
                          {item.updatedAt ? formatRelativeUpdatedAt(item.updatedAt) : '날짜 없음'}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {onOpenPdfHologram && (
                          <button
                            type="button"
                            onClick={() => onOpenPdfHologram(ship.id, item)}
                            aria-label={`${item.code} PDF 홀로그램 화상미팅 열기`}
                            className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-cyan-500/55 bg-cyan-950/60 px-2.5 py-1 text-[11px] font-bold text-cyan-100 hover:bg-cyan-900/75"
                          >
                            <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>PDF 홀로그램</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={!item.deepLinkUrl}
                          onClick={() =>
                            triggerSedmsWorkspace(item.deepLinkUrl, `${item.code} ${item.title}`)
                          }
                          aria-label={`${item.code} SEDMS 작업창 새 탭 열기`}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <span>SEDMS 작업창</span>
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-4 py-5 text-center text-xs text-slate-300">
                  {drawingsData && drawingsData.status === 'planned'
                    ? '준비 중'
                    : '표시할 도면 항목이 없습니다.'}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: 케이블 (GET /api/meta/cables/key) */}
          {activeTab === 'cables' && (
            <div data-testid="onboard-pane-cables" className="space-y-3">
              {cablesLoading ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3.5 py-4 text-center text-xs text-slate-300">
                  SEcMS 케이블 정보를 불러오는 중...
                </div>
              ) : cablesError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/60 bg-rose-950/60 px-3.5 py-3 text-xs text-rose-100"
                >
                  {cablesError}
                </div>
              ) : secmsLinkReq?.required && secmsLinkReq.entryUrl ? (
                <div
                  data-testid="cables-secms-link-card"
                  className="rounded-xl border border-amber-400/55 bg-amber-950/35 p-4 space-y-2.5"
                >
                  <p className="text-sm font-bold text-amber-100">{secmsLinkReq.message}</p>
                  <p className="text-xs text-amber-200/90">
                    SEcMS 계정을 한 번 연결하면 이 프로젝트의 케이블 포설 진척률과 미포설 목록이
                    표시됩니다.
                  </p>
                  <a
                    href={secmsLinkReq.entryUrl}
                    onClick={(e) => {
                      if (isPreview) {
                        e.preventDefault();
                        onPreviewLinkBlocked('SEcMS 연결');
                      }
                    }}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300"
                  >
                    <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{secmsLinkReq.buttonLabel}</span>
                  </a>
                </div>
              ) : cablesData?.status === 'planned' ? (
                <div
                  data-testid="cables-planned-notice"
                  className="rounded-xl border border-dashed border-slate-600 bg-slate-950/75 px-4 py-5 text-center text-xs font-semibold text-slate-200"
                >
                  준비 중
                </div>
              ) : cablesData ? (
                <>
                  {cableProgress && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/85 p-3.5 space-y-2">
                      <div className="grid grid-cols-3 gap-2 text-center text-xs">
                        <div>
                          <p className="text-[11px] text-slate-400">포설 진척률</p>
                          <p className="font-mono text-sm font-bold text-white tabular-nums">
                            {formatNullableKpiValue(cableProgress.progressPct, { suffix: '%' })}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-400">포설 / 전체</p>
                          <p className="font-mono text-sm font-bold text-sky-200 tabular-nums">
                            {formatNullableKpiValue(cableProgress.cablesLaid)} /{' '}
                            {formatNullableKpiValue(cableProgress.cablesTotal)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[11px] text-slate-400">트레이 경고</p>
                          <p className="font-mono text-sm font-bold text-slate-200 tabular-nums">
                            {formatNullableKpiValue(cablesData.kpi?.cableTrayWarningCount)}
                          </p>
                        </div>
                      </div>
                      {cableProgress.hasNumbers && cableProgress.progressPct !== null && (
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full rounded-full bg-emerald-400"
                            style={{
                              width: `${Math.max(0, Math.min(100, cableProgress.progressPct))}%`,
                            }}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  <div
                    role="group"
                    aria-label="케이블 포설 상태 필터"
                    className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5"
                  >
                    {CABLE_STATUS_SUBFILTER_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-label={`케이블 ${opt.label} 보기`}
                        aria-pressed={cableSubFilter === opt.id}
                        onClick={() => setCableSubFilter(opt.id)}
                        className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                          cableSubFilter === opt.id
                            ? 'bg-sky-700 text-white'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {filteredCables.length > 0 ? (
                    <ul className="space-y-1.5">
                      {filteredCables.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/85 px-3 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <Cable
                                className="h-3.5 w-3.5 text-amber-300 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="font-mono font-bold text-amber-200">
                                {item.code}
                              </span>
                              <span className="text-slate-200">{String(item.metric || '—')}</span>
                            </div>
                            <p className="mt-0.5 truncate text-slate-100">{item.title}</p>
                          </div>
                          <span className="shrink-0 text-[11px] text-slate-400">
                            {item.updatedAt
                              ? formatRelativeUpdatedAt(item.updatedAt)
                              : '날짜 없음'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-4 py-4 text-center text-xs text-slate-300">
                      표시할 케이블 항목이 없습니다.
                    </div>
                  )}
                </>
              ) : null}
            </div>
          )}

          {/* TAB 4: 팀 (overview.members + presence) */}
          {activeTab === 'team' && (
            <div data-testid="onboard-pane-team" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-slate-300">
                  프로젝트 구성원과 SGW 실시간 접속 현황을 함께 표시합니다.
                </p>
                {onOpenPdfHologram && (
                  <button
                    type="button"
                    onClick={() => onOpenPdfHologram(ship.id, null)}
                    aria-label={`${displayTitle} 팀 SGMEET 화상미팅 열기`}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-cyan-500/60 bg-cyan-950/60 px-2.5 py-1 text-xs font-semibold text-cyan-100 hover:bg-cyan-900"
                  >
                    <Video className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>SGMEET 화상미팅</span>
                  </button>
                )}
              </div>

              {overviewLoading ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3.5 py-4 text-center text-xs text-slate-300">
                  구성원 정보를 불러오는 중...
                </div>
              ) : !overviewData ||
                overviewData.status === 'planned' ||
                overviewData.members.length === 0 ? (
                <div
                  data-testid="project-team-empty"
                  className="rounded-xl border border-dashed border-slate-600 bg-slate-950/80 px-4 py-6 text-center space-y-1.5"
                >
                  <Users className="mx-auto h-5 w-5 text-slate-400" aria-hidden="true" />
                  <p className="text-xs font-bold text-slate-200">{PROJECT_TEAM_EMPTY_MESSAGE}</p>
                  <p className="text-[11px] text-slate-400">
                    서버에 프로젝트 구성원 목록이 연결되면 접속 상태와 함께 표시됩니다.
                  </p>
                </div>
              ) : (
                <ul data-testid="project-team-list" className="space-y-2">
                  {overviewData.members.map((member, idx) => {
                    const matchedPerson = member.sgw_sub
                      ? peopleBySub.get(member.sgw_sub) ?? null
                      : null;
                    const presenceLabel = matchedPerson
                      ? matchedPerson.presenceStatus === 'online'
                        ? '온라인'
                        : matchedPerson.presenceStatus === 'away'
                          ? '자리비움'
                          : matchedPerson.presenceStatus === 'leave'
                            ? '오늘 연차'
                            : '오프라인'
                      : member.sgw_sub
                        ? '오프라인'
                        : 'SGW 미연동';
                    const dmHref = member.sgw_sub ? buildTalkDmUrl(member.sgw_sub) : null;
                    return (
                      <li
                        key={`${member.display_name}-${member.sgw_sub ?? idx}`}
                        data-testid={`project-team-member-${member.sgw_sub ?? idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/85 px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-white">{member.display_name}</span>
                            <span className="text-slate-400" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-slate-200">{member.role}</span>
                            {matchedPerson && (
                              <>
                                <span className="text-slate-400" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-slate-300">{matchedPerson.dept}</span>
                              </>
                            )}
                          </div>
                          <p
                            className={`mt-0.5 text-[11px] font-semibold ${
                              matchedPerson?.presenceStatus === 'online'
                                ? 'text-emerald-300'
                                : matchedPerson?.presenceStatus === 'away'
                                  ? 'text-amber-300'
                                  : 'text-slate-400'
                            }`}
                          >
                            {presenceLabel}
                          </p>
                        </div>
                        {dmHref && isSafeNavigationUrl(dmHref) && (
                          <a
                            href={dmHref}
                            onClick={(e) => {
                              if (isPreview) {
                                e.preventDefault();
                                onPreviewLinkBlocked(`1:1 메시지(${member.display_name})`);
                              }
                            }}
                            className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-slate-800"
                          >
                            <MessageSquare className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>메시지</span>
                          </a>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}

          {/* TAB 5: 자료 (NAS 프로젝트 폴더) */}
          {activeTab === 'files' && (
            <div data-testid="onboard-pane-files" className="space-y-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950/85 p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-950 text-teal-300 border border-teal-500/40">
                    <FolderOpen className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-white">NAS 프로젝트 폴더</h3>
                    <p className="mt-0.5 text-xs text-slate-300">
                      {displayTitle} ({ship.code}) 관련 도면·사양서·회의 자료를 SGW NAS 공유
                      폴더에서 확인합니다.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={safeNasHref}
                    data-testid="project-files-nas-link"
                    onClick={(e) => {
                      if (isPreview) {
                        e.preventDefault();
                        if (onOpenPreviewBridge) {
                          onOpenPreviewBridge({
                            featureLabel: `NAS 폴더(${ship.code})`,
                            targetUrl: safeNasHref,
                            projectId: ship.id,
                            projectName: displayTitle,
                            kind: 'nas',
                          });
                        } else {
                          onPreviewLinkBlocked(`NAS 폴더(${ship.code})`);
                        }
                      }
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-bold text-white hover:bg-teal-600 focus-visible:outline-2 focus-visible:outline-sky-300"
                  >
                    <Building2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>NAS 프로젝트 폴더 열기</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                  {onOpenPdfHologram && (
                    <button
                      type="button"
                      onClick={() => onOpenPdfHologram(ship.id, null)}
                      aria-label={`${displayTitle} PDF 홀로그램 검토실 열기`}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-500/60 bg-cyan-950/60 px-4 py-2 text-xs font-bold text-cyan-100 hover:bg-cyan-900"
                    >
                      <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>PDF 홀로그램 검토실</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: 대화 (SG Talk 프로젝트 방 + SGMEET) */}
          {activeTab === 'chat' && (
            <div data-testid="onboard-pane-chat" className="space-y-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950/85 p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-950 text-sky-300 border border-sky-500/40">
                    <MessageSquare className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-white">SG Talk 프로젝트 대화방</h3>
                    <p className="mt-0.5 text-xs text-slate-300">
                      {displayTitle} ({ship.code}) 프로젝트 전용 대화방으로 연결하거나 화상미팅과
                      공유 노트를 바로 시작합니다.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={safeChatHref}
                    data-testid="project-chat-room-link"
                    onClick={(e) => {
                      if (isPreview) {
                        e.preventDefault();
                        if (onOpenPreviewBridge) {
                          onOpenPreviewBridge({
                            featureLabel: `SG Talk 프로젝트 방(${ship.code})`,
                            targetUrl: safeChatHref,
                            projectId: ship.id,
                            projectName: displayTitle,
                            kind: 'talk',
                          });
                        } else {
                          onPreviewLinkBlocked(`SG Talk 프로젝트 방(${ship.code})`);
                        }
                      }
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-sky-700 px-4 py-2 text-xs font-bold text-white hover:bg-sky-600 focus-visible:outline-2 focus-visible:outline-sky-300"
                  >
                    <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>SG Talk 프로젝트 방 열기</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </a>
                  {onOpenPdfHologram && (
                    <button
                      type="button"
                      onClick={() => onOpenPdfHologram(ship.id, null)}
                      aria-label={`${displayTitle} SGMEET 화상미팅 및 공유 노트 시작`}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-500/60 bg-cyan-950/60 px-4 py-2 text-xs font-bold text-cyan-100 hover:bg-cyan-900"
                    >
                      <Video className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>SGMEET 화상미팅 · 공유 노트</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: 리포트 (GET /api/meta/reports/generate) */}
          {activeTab === 'report' && (
            <div data-testid="onboard-pane-report" className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="group"
                  aria-label="리포트 기간 선택"
                  className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5"
                >
                  {REPORT_DAY_OPTIONS.map((days) => (
                    <button
                      key={days}
                      type="button"
                      aria-label={`최근 ${days}일 리포트 보기`}
                      aria-pressed={reportDays === days}
                      onClick={() => setReportDays(days)}
                      className={`min-h-[30px] rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                        reportDays === days
                          ? 'bg-sky-700 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {days}일
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyReportMarkdown()}
                    aria-label="마크다운 리포트 복사"
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                  >
                    {copiedReportMd ? (
                      <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{copiedReportMd ? '복사됨' : 'Markdown 복사'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadReportMarkdown()}
                    aria-label="마크다운 리포트 다운로드"
                    className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs font-semibold text-slate-200 hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>.md 다운로드</span>
                  </button>
                  {onOpenReport && (
                    <button
                      type="button"
                      onClick={() => onOpenReport(ship.id)}
                      aria-label="전체 리포트 모달로 크게 보기"
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-lg bg-sky-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-600"
                    >
                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                      <span>전체 보기</span>
                    </button>
                  )}
                </div>
              </div>

              {reportLoading ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950/75 px-3.5 py-4 text-center text-xs text-slate-300">
                  통합 리포트를 생성하는 중...
                </div>
              ) : reportError ? (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-500/60 bg-rose-950/60 px-3.5 py-3 text-xs text-rose-100"
                >
                  {reportError}
                </div>
              ) : reportData ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                    <span>
                      기간: 최근 {reportData.rangeDays}일 · v{reportData.reportVersion}
                    </span>
                    <span
                      className={`font-semibold ${
                        reportVerified ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      무결성: {reportVerified ? '검증됨' : '확인 필요'}
                    </span>
                  </div>

                  {reportKpiCards.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {reportKpiCards.map((card) => (
                        <div
                          key={card.key}
                          className="rounded-xl border border-slate-800 bg-slate-950/85 px-3 py-2"
                        >
                          <p className="truncate text-[11px] text-slate-400">{card.label}</p>
                          <p
                            title={card.tooltip ?? undefined}
                            className="mt-0.5 font-mono text-sm font-bold text-white tabular-nums"
                          >
                            {card.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2">
                    {reportData.sections.map((section) => (
                      <div
                        key={section.moduleId}
                        className="rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-white uppercase">
                            {section.moduleId}
                          </span>
                          <span className="text-[11px] font-semibold text-sky-300">
                            {getMetaModuleStatusLabel(section.status)}
                          </span>
                        </div>
                        {section.highlights.length > 0 ? (
                          <ul className="mt-1.5 space-y-1 text-[11px] text-slate-200">
                            {section.highlights.slice(0, 3).map((item) => (
                              <li key={item.id} className="truncate">
                                [{item.code}] {item.title} ({String(item.metric || '—')})
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-1 text-[11px] text-slate-400">
                            {section.status === 'planned'
                              ? '준비 중'
                              : section.status === 'nosource'
                                ? '원천 없음'
                                : '주요 항목 없음'}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* INTEGRATED SEARCH TAB (preserves Stage 3 unified search & key items compatibility) */}
          {activeTab === 'key-items' && (
            <div data-testid="onboard-pane-key-items" className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs text-slate-300">
                <Search className="h-3.5 w-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                <span>프로젝트 통합 검색 (SGW · SEDMS · SEcMS)</span>
              </div>
              <ShipKeyItemsTab
                projectId={ship.id}
                runtimeEnv={runtimeEnv}
                registry={hubRegistry}
                onHighlightShip={onHighlightShip}
                onOpenPdfHologram={
                  onOpenPdfHologram ? (item) => onOpenPdfHologram(ship.id, item) : undefined
                }
                onOpenSedmsWorkspace={(pid, url) => triggerSedmsWorkspace(url, pid)}
                onPreviewLinkBlocked={onPreviewLinkBlocked}
                onToast={onToast}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
