import React, { useState } from 'react';
import {
  AlertTriangle,
  Compass,
  ExternalLink,
  LogIn,
  MapPin,
  MessageSquare,
  Ship,
  UserCheck,
  X,
} from 'lucide-react';
import {
  buildSedmsProjectUrl,
  buildTalkDmUrl,
  isSafeNavigationUrl,
  SGW_LOGIN_REDIRECT_URL,
  SGW_PORTAL_LINKS,
  tryBuildHref,
} from '../deepLink';
import { getErrorDescriptor, type AppErrorCode } from '../errorCatalog';
import type { HarborPerson, HarborShip } from '../mapping';
import type { RuntimeEnv } from '../runtimeEnv';

export interface AuthGateOverlayProps {
  status: 'loading' | 'unauthenticated' | 'forbidden' | 'not_found' | 'error';
  errorCode?: AppErrorCode | null;
  message?: string;
  onRetry: () => void;
}

function resolveAuthGateErrorCode(
  status: AuthGateOverlayProps['status'],
  explicit?: AppErrorCode | null,
): AppErrorCode | null {
  if (explicit) return explicit;
  if (status === 'unauthenticated') return 'unauthorized';
  if (status === 'forbidden') return 'forbidden';
  if (status === 'not_found') return 'not_found';
  if (status === 'error') return 'network_offline';
  return null;
}

export const AuthGateOverlay: React.FC<AuthGateOverlayProps> = ({
  status,
  errorCode = null,
  message,
  onRetry,
}) => {
  const loginHref = isSafeNavigationUrl(SGW_LOGIN_REDIRECT_URL) ? SGW_LOGIN_REDIRECT_URL : '/';
  const accessRequestHref = isSafeNavigationUrl(SGW_PORTAL_LINKS.talkHome)
    ? SGW_PORTAL_LINKS.talkHome
    : '/';
  const resolvedCode = resolveAuthGateErrorCode(status, errorCode);
  const descriptor = resolvedCode ? getErrorDescriptor(resolvedCode) : null;
  const displayTitle = descriptor ? descriptor.title : 'SGW 세션 확인 중';
  const displayMessage = descriptor ? descriptor.message : (message || 'SGW 세션 상태를 확인하고 있습니다...');

  const isWorldGate = status === 'unauthenticated' && descriptor?.actionKind === 'login';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden bg-slate-950 px-4 py-6 text-slate-100"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-gate-title"
      data-testid="auth-gate-overlay"
      data-world-entry-gate={isWorldGate ? 'true' : 'false'}
      data-error-code={resolvedCode ?? 'loading'}
    >
      {/* Distant Harbor Panorama + SEASTAR Sign Backdrop (pure SVG, zero WebGL, zero external CDN) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden bg-gradient-to-b from-slate-950 via-sky-950/90 to-slate-950"
      >
        <svg
          viewBox="0 0 1440 900"
          preserveAspectRatio="xMidYMid slice"
          className="h-full w-full opacity-75"
        >
          <defs>
            <linearGradient id="gateSkyGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#071121" />
              <stop offset="52%" stopColor="#0f294a" />
              <stop offset="100%" stopColor="#091a30" />
            </linearGradient>
            <linearGradient id="gateSeaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0c2a4d" />
              <stop offset="100%" stopColor="#050d1a" />
            </linearGradient>
          </defs>
          <rect width="1440" height="900" fill="url(#gateSkyGrad)" />
          {/* Distant coastal mountains */}
          <path
            d="M 0 470 Q 180 395 360 445 T 760 430 T 1150 450 T 1440 415 L 1440 540 L 0 540 Z"
            fill="#0a1f38"
          />
          {/* Gwangan Bridge suspension silhouette */}
          <g stroke="#38bdf8" strokeOpacity="0.45" fill="none" strokeWidth="2.5">
            <line x1="80" y1="455" x2="1360" y2="455" />
            <line x1="80" y1="468" x2="1360" y2="468" strokeOpacity="0.3" />
            <rect x="425" y="310" width="16" height="165" fill="#1e3a5f" stroke="#7dd3fc" strokeWidth="1.5" />
            <rect x="995" y="310" width="16" height="165" fill="#1e3a5f" stroke="#7dd3fc" strokeWidth="1.5" />
            <path d="M 120 455 Q 275 420 433 320 Q 718 455 1003 320 Q 1165 420 1320 455" strokeWidth="3" strokeOpacity="0.55" />
          </g>
          {/* Floating SEASTAR sky-sign monument */}
          <g transform="translate(555 150)">
            <rect
              x="0"
              y="0"
              width="330"
              height="92"
              rx="10"
              fill="#0c2647"
              stroke="#38bdf8"
              strokeWidth="2.5"
            />
            <text
              x="165"
              y="47"
              textAnchor="middle"
              fill="#f0f9ff"
              fontSize="30"
              fontWeight="800"
              letterSpacing="6"
            >
              SEASTAR
            </text>
            <text
              x="165"
              y="72"
              textAnchor="middle"
              fill="#7dd3fc"
              fontSize="11"
              fontWeight="600"
              letterSpacing="3"
            >
              SHIP DESIGN · METASGW HARBOR
            </text>
          </g>
          {/* Harbor ocean & reflection */}
          <rect x="0" y="520" width="1440" height="380" fill="url(#gateSeaGrad)" />
          <ellipse cx="720" cy="545" rx="340" ry="20" fill="#38bdf8" fillOpacity="0.1" />
          {/* Quay & docked project ship silhouettes */}
          <rect x="160" y="510" width="1120" height="18" fill="#1e293b" />
          <path d="M 260 560 L 450 560 L 470 532 L 245 532 Z" fill="#1e3a5f" stroke="#38bdf8" strokeOpacity="0.35" />
          <rect x="290" y="505" width="70" height="27" fill="#334155" />
          <path d="M 970 565 L 1185 565 L 1205 535 L 955 535 Z" fill="#173854" stroke="#38bdf8" strokeOpacity="0.35" />
          <rect x="1070" y="502" width="64" height="33" fill="#334155" />
        </svg>
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-slate-950/60" />
      </div>

      <div className="relative z-10 w-full max-w-md rounded-2xl border border-sky-400/35 bg-slate-900/95 p-6 shadow-2xl space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sky-700 text-white">
            {descriptor && descriptor.actionKind !== 'login' ? (
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Compass className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-sky-300">
              {isWorldGate ? 'SEASTAR 항구 세계 입장 관문' : '메타SGW · SGW · SEDMS 항구 상황판'}
            </p>
            <h1 id="auth-gate-title" className="text-lg font-bold text-white">
              {isWorldGate ? 'SGW 로 로그인해 입장' : displayTitle}
            </h1>
          </div>
        </div>

        {isWorldGate && (
          <p className="text-xs font-semibold text-slate-300">{displayTitle}</p>
        )}

        <p className="text-sm leading-relaxed text-slate-200">{displayMessage}</p>

        {descriptor?.actionKind === 'login' && (
          <div className="flex flex-col gap-2.5">
            <a
              href={loginHref}
              data-testid="world-entry-login-btn"
              className="inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
            >
              <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>SGW 카카오 로그인으로 입장</span>
            </a>
            <p className="text-center text-[11px] text-slate-300">
              SGW 동일 오리진 세션으로 인증 후 항구 세계로 바로 복귀합니다.
            </p>
          </div>
        )}

        {descriptor?.actionKind === 'request_access' && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onRetry}
              aria-label="SGW 세션 다시 확인"
              className="flex-1 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              다시 확인
            </button>
            <a
              href={accessRequestHref}
              className="flex-1 inline-flex items-center justify-center rounded-xl bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              {descriptor.nextActionLabel}
            </a>
          </div>
        )}

        {descriptor?.actionKind === 'retry' && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onRetry}
              aria-label={descriptor.nextActionLabel}
              className="flex-1 rounded-xl bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-600 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              {descriptor.nextActionLabel}
            </button>
            <a
              href={loginHref}
              className="flex-1 inline-flex items-center justify-center rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              SGW 홈으로
            </a>
          </div>
        )}
      </div>
    </div>
  );
};

export interface ShipBriefingModalProps {
  ship: HarborShip | null;
  runtimeEnv: RuntimeEnv;
  onPreviewLinkBlocked: (featureLabel: string) => void;
  onClose: () => void;
}

export const ShipBriefingModal: React.FC<ShipBriefingModalProps> = ({
  ship,
  runtimeEnv,
  onPreviewLinkBlocked,
  onClose,
}) => {
  const [newTab, setNewTab] = useState(false);

  if (!ship) return null;

  const safeHref = tryBuildHref(buildSedmsProjectUrl, ship.id);
  const isPreview = runtimeEnv === 'preview';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ship-briefing-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-600/20 text-sky-300 border border-sky-500/40">
              <Ship className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="font-mono text-xs text-slate-300">
                {ship.berthLabel} · {ship.code}
              </p>
              <h2 id="ship-briefing-title" className="truncate text-base font-bold text-white">
                {ship.name}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <dl className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 text-xs">
          <div>
            <dt className="text-slate-400">프로젝트 ID</dt>
            <dd className="mt-0.5 font-mono font-semibold text-white">{ship.id}</dd>
          </div>
          <div>
            <dt className="text-slate-400">상태</dt>
            <dd className="mt-0.5 font-semibold text-sky-300">{ship.status}</dd>
          </div>
          <div>
            <dt className="text-slate-400">내 권한</dt>
            <dd className="mt-0.5 font-semibold text-white">{ship.role}</dd>
          </div>
          <div>
            <dt className="text-slate-400">최근 갱신</dt>
            <dd className="mt-0.5 font-mono text-slate-200">{ship.updatedAt}</dd>
          </div>
        </dl>

        <p className="text-xs leading-relaxed text-slate-300">
          {isPreview
            ? '미리보기 데모 선박입니다. 실제 SEDMS 프로젝트 입장 및 도면·배포·결재 화면 이동은 SGW 운영 환경에서만 동작합니다.'
            : '도면 조회·배포·결재 등 업무 기능은 SEDMS에서 직접 처리합니다. 접근 권한이 없는 프로젝트는 SEDMS에서 “없거나 권한 없음”으로 안내됩니다.'}
        </p>

        {!isPreview && (
          <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={newTab}
              onChange={(e) => setNewTab(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-800 accent-sky-500"
            />
            새 창으로 SEDMS 열기
          </label>
        )}

        <div className="flex items-center gap-2 pt-1">
          {safeHref ? (
            <a
              href={safeHref}
              target={!isPreview && newTab ? '_blank' : undefined}
              rel={!isPreview && newTab ? 'noopener noreferrer' : undefined}
              onClick={(e) => {
                if (isPreview) {
                  e.preventDefault();
                  onPreviewLinkBlocked(`SEDMS 프로젝트(${ship.code}) 입장`);
                }
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-600 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              SEDMS 프로젝트 열기
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          ) : (
            <button
              type="button"
              disabled
              aria-label={`${ship.name} SEDMS 링크 없음`}
              className="flex-1 inline-flex cursor-not-allowed items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-slate-300 opacity-75"
            >
              링크 없음
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="선박 상세 창 닫기"
            className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            닫기
          </button>
        </div>
      </div>
    </div>
  );
};

export interface PersonActionModalProps {
  person: HarborPerson | null;
  runtimeEnv: RuntimeEnv;
  canFocus3D: boolean;
  onFocus3D: (sub: string) => void;
  onPreviewLinkBlocked: (featureLabel: string) => void;
  onClose: () => void;
}

export const PersonActionModal: React.FC<PersonActionModalProps> = ({
  person,
  runtimeEnv,
  canFocus3D,
  onFocus3D,
  onPreviewLinkBlocked,
  onClose,
}) => {
  if (!person) return null;

  const dmHref = buildTalkDmUrl(person.sub);
  const safeHref = isSafeNavigationUrl(dmHref) ? dmHref : SGW_PORTAL_LINKS.talkHome;
  const isPreview = runtimeEnv === 'preview';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="person-action-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600/20 text-emerald-300 border border-emerald-500/40">
              <UserCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="person-action-title" className="text-base font-bold text-white">
                  {person.name}
                </h2>
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    person.presenceStatus === 'online'
                      ? 'bg-emerald-950/90 text-emerald-100 border border-emerald-400/50'
                      : person.presenceStatus === 'away'
                        ? 'bg-amber-950/90 text-amber-100 border border-amber-400/50'
                        : person.presenceStatus === 'leave'
                          ? 'bg-violet-950/90 text-violet-100 border border-violet-400/50'
                          : 'bg-slate-800 text-slate-200 border border-slate-600'
                  }`}
                >
                  {person.presenceLabelKo}
                </span>
              </div>
              <p className="text-xs text-slate-300">
                {person.dept} · {person.title}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <a
            href={safeHref}
            onClick={(e) => {
              if (isPreview) {
                e.preventDefault();
                onPreviewLinkBlocked(`메시지(${person.name})`);
              }
            }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-sky-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-600 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" />
            메시지 보내기
          </a>

          {canFocus3D && !person.isCurrentUser && person.presenceStatus !== 'leave' && (
            <button
              type="button"
              onClick={() => {
                onFocus3D(person.sub);
                onClose();
              }}
              aria-label={`3D 항구에서 ${person.name} 위치 찾아가기`}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <MapPin className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              3D 항구에서 위치 찾아가기
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
