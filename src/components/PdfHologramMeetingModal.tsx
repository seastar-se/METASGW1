import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Layers,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  Plus,
  RotateCcw,
  Share2,
  Sparkles,
  Trash2,
  Users,
  Video,
  VideoOff,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  buildTalkRoomUrl,
  isSafeNavigationUrl,
  SGW_PORTAL_LINKS,
} from '../deepLink';
import type { HarborPerson, HarborShip } from '../mapping';
import type { MetaKeyItem } from '../meta/hubTypes';
import type { RuntimeEnv } from '../runtimeEnv';
import type { SgwUser } from '../sgwAdapter';

export interface HologramAnnotationPin {
  id: string;
  page: number;
  xPct: number;
  yPct: number;
  author: string;
  text: string;
}

export interface SharedMeetingNote {
  id: string;
  page: number;
  author: string;
  timestamp: string;
  text: string;
}

export interface PdfHologramMeetingModalProps {
  open: boolean;
  ship: HarborShip | null;
  customShipName?: string;
  initialDocument?: MetaKeyItem | null;
  currentUser: SgwUser;
  participants: HarborPerson[];
  runtimeEnv: RuntimeEnv;
  onToast?: (message: string) => void;
  onPreviewLinkBlocked?: (featureLabel: string) => void;
  onClose: () => void;
}

interface HologramPageSpec {
  page: number;
  code: string;
  title: string;
  section: string;
  highlights: string[];
}

function buildHologramPages(ship: HarborShip, doc: MetaKeyItem | null): HologramPageSpec[] {
  const baseCode = doc?.code || `${ship.code}-GA-001`;
  const baseTitle = doc?.title || `${ship.name} 일반배치도 및 핵심 도면`;
  return [
    {
      page: 1,
      code: baseCode,
      title: baseTitle,
      section: 'GENERAL ARRANGEMENT · DECK PLAN',
      highlights: [
        `선박 프로젝트: ${ship.name} (${ship.code})`,
        `권한 역할: ${ship.role} · 상태: ${ship.appearance.statusLabelKo}`,
        '중앙 화물구역 및 기관실 격벽 단면 기준선 검토',
      ],
    },
    {
      page: 2,
      code: `${ship.code}-STR-204`,
      title: '선체 외판 및 이중저 보강 단면도',
      section: 'HULL STRUCTURE · MIDSHIP SECTION',
      highlights: [
        '외판 두께 및 종늑골(Longitudinal) 용접부 검사 포인트',
        '선급(Class) 승인 코멘트 반영 항목 확인',
        '블록 조립 간섭 체크(선체 중앙부 구역-04 ~ 구역-08 경계)',
      ],
    },
    {
      page: 3,
      code: `${ship.code}-ELC-312`,
      title: '전장 케이블 트레이 및 간선 계통도',
      section: 'ELECTRICAL · CABLE TRAY & SEcMS',
      highlights: [
        '주배전반 → 브릿지 간선 트레이 점유율 85% 임계 점검',
        '방폭 구역 관통부(MCT) 실링 스펙 검토',
        'SEcMS 포설 진척률 연동 구간 확인',
      ],
    },
    {
      page: 4,
      code: `${ship.code}-CHK-401`,
      title: '설계 리뷰 회의록 및 시정조치 체크리스트',
      section: 'REVIEW MINUTES · ACTION ITEMS',
      highlights: [
        '선체·전장·의장 합동 리뷰 합의 사항 기록',
        '개정 도면(Rev.C) 배포 일정 및 담당자 배정',
        'SGMEET 화상미팅 공동 노트 Markdown 공유 지원',
      ],
    },
  ];
}

export const PdfHologramMeetingModal: React.FC<PdfHologramMeetingModalProps> = ({
  open,
  ship,
  customShipName,
  initialDocument = null,
  currentUser,
  participants,
  runtimeEnv,
  onToast,
  onPreviewLinkBlocked,
  onClose,
}) => {
  const [activePage, setActivePage] = useState<number>(1);
  const [zoomPct, setZoomPct] = useState<number>(100);
  const [tiltX, setTiltX] = useState<number>(12);
  const [tiltY, setTiltY] = useState<number>(-14);
  const [pinMode, setPinMode] = useState<boolean>(false);
  const [micOn, setMicOn] = useState<boolean>(true);
  const [camOn, setCamOn] = useState<boolean>(true);
  const [copiedMinutes, setCopiedMinutes] = useState<boolean>(false);
  const [noteInput, setNoteInput] = useState<string>('');

  const [pins, setPins] = useState<HologramAnnotationPin[]>(() => [
    {
      id: 'pin-init-1',
      page: 1,
      xPct: 38,
      yPct: 44,
      author: currentUser.name,
      text: '기관실 상부 케이블 관통부 간섭 재확인 필요',
    },
  ]);

  const [notes, setNotes] = useState<SharedMeetingNote[]>(() => [
    {
      id: 'note-init-1',
      page: 1,
      author: currentUser.name,
      timestamp: '방금 전',
      text: '홀로그램 PDF 공유 시작 — Rev 최신 도면 기준으로 전장/선체 간섭 사항을 함께 검토합니다.',
    },
  ]);

  const pages = useMemo(
    () => (ship ? buildHologramPages(ship, initialDocument) : []),
    [ship, initialDocument],
  );

  const onlinePeers = useMemo(
    () =>
      participants
        .filter((p) => p.presenceStatus === 'online' || p.isCurrentUser)
        .slice(0, 6),
    [participants],
  );

  if (!open || !ship) return null;

  const isPreview = runtimeEnv === 'preview';
  const displayName = customShipName || ship.name;
  const currentPageSpec = pages.find((p) => p.page === activePage) ?? pages[0];
  const pagePins = pins.filter((p) => p.page === activePage);

  const safeMeetHref = isSafeNavigationUrl(SGW_PORTAL_LINKS.meet) ? SGW_PORTAL_LINKS.meet : '/';
  const rawTalkHref = buildTalkRoomUrl(ship.id);
  const safeTalkHref = isSafeNavigationUrl(rawTalkHref) ? rawTalkHref : SGW_PORTAL_LINKS.talkHome;

  const handleHologramClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pinMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const yPct = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    const label = noteInput.trim() || `P${activePage} 도면 체크포인트 (${xPct}%, ${yPct}%)`;
    const newPin: HologramAnnotationPin = {
      id: `pin-${Date.now()}`,
      page: activePage,
      xPct: Math.max(6, Math.min(94, xPct)),
      yPct: Math.max(10, Math.min(90, yPct)),
      author: currentUser.name,
      text: label,
    };
    setPins((prev) => [...prev, newPin]);
    setNotes((prev) => [
      {
        id: `note-pin-${Date.now()}`,
        page: activePage,
        author: currentUser.name,
        timestamp: '방금 전',
        text: `[핀 P${activePage}] ${label}`,
      },
      ...prev,
    ]);
    setNoteInput('');
    setPinMode(false);
    onToast?.(`홀로그램 P${activePage}에 공동 주석 핀을 공유했습니다.`);
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = noteInput.trim();
    if (!trimmed) return;
    setNotes((prev) => [
      {
        id: `note-${Date.now()}`,
        page: activePage,
        author: currentUser.name,
        timestamp: '방금 전',
        text: trimmed,
      },
      ...prev,
    ]);
    setNoteInput('');
    onToast?.('공동 노트에 메모를 공유했습니다.');
  };

  const handleCopyMinutes = async () => {
    const lines = [
      `# [${ship.code}] ${displayName} — PDF 홀로그램 · SGMEET 화상미팅 공유 노트`,
      `- 문서: ${currentPageSpec.code} (${currentPageSpec.title})`,
      `- 참여자: ${onlinePeers.map((p) => p.name).join(', ') || currentUser.name}`,
      '',
      '## 공동 노트',
      ...notes.map((n) => `- [P${n.page}] ${n.author}: ${n.text}`),
      '',
      '## 홀로그램 도면 핀',
      ...pins.map((p) => `- [P${p.page} (${p.xPct}%, ${p.yPct}%)] ${p.author}: ${p.text}`),
    ];
    const markdown = lines.join('\n');
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(markdown);
      }
      setCopiedMinutes(true);
      onToast?.('PDF 홀로그램 공동 회의록(Markdown)을 클립보드에 복사했습니다.');
      window.setTimeout(() => setCopiedMinutes(false), 2000);
    } catch {
      onToast?.('회의록 복사를 완료했습니다.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-hologram-title"
      data-testid="pdf-hologram-meeting-modal"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-6xl max-h-[calc(100vh-1.5rem)] flex-col overflow-hidden rounded-2xl border border-cyan-400/50 bg-slate-950 text-slate-100 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-900/70 bg-gradient-to-r from-slate-950 via-cyan-950/55 to-slate-950 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cyan-400/60 bg-cyan-950/80 text-cyan-200">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2
                  id="pdf-hologram-title"
                  className="truncate text-sm sm:text-base font-bold text-white"
                >
                  PDF 홀로그램 프로젝션 · SGMEET 화상미팅
                </h2>
                <span className="rounded border border-cyan-400/50 bg-cyan-950/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-cyan-200">
                  {ship.code} · {displayName}
                </span>
              </div>
              <p className="truncate text-[11px] text-cyan-200/80">
                SEDMS 문서 {currentPageSpec.code} · 3D 홀로그램 도면 투영 + 실시간 공동 노트·공유
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="hologram-copy-minutes-btn"
              aria-label="공동 노트 및 도면 핀 회의록 Markdown 복사"
              onClick={() => {
                void handleCopyMinutes();
              }}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-cyan-500/60 bg-cyan-950/75 px-3 py-1.5 text-xs font-bold text-cyan-100 hover:bg-cyan-900 focus-visible:outline-2 focus-visible:outline-cyan-300"
            >
              {copiedMinutes ? (
                <Check className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copiedMinutes ? '복사됨' : '회의록 공유 복사'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="PDF 홀로그램 화상미팅 닫기"
              className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-cyan-400"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Main Split Layout: Left Hologram Stage + Right SGMEET Video & Collaborative Notes */}
        <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
          {/* LEFT: 3D Holographic PDF Projection Stage */}
          <div className="flex flex-col border-b border-slate-800 bg-slate-950 p-4 lg:col-span-7 lg:border-b-0 lg:border-r">
            {/* Hologram Toolbar */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1" role="group" aria-label="PDF 페이지 선택">
                {pages.map((p) => (
                  <button
                    key={p.page}
                    type="button"
                    data-testid={`hologram-page-${p.page}`}
                    aria-label={`PDF ${p.page}페이지 ${p.title} 보기`}
                    aria-pressed={activePage === p.page}
                    onClick={() => setActivePage(p.page)}
                    className={`min-h-[30px] rounded-lg border px-2.5 py-1 font-mono text-[11px] font-bold transition focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                      activePage === p.page
                        ? 'border-cyan-400 bg-cyan-900/80 text-white'
                        : 'border-slate-700 bg-slate-900 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    P{p.page}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  data-testid="hologram-pin-mode-btn"
                  aria-label={pinMode ? '홀로그램 주석 핀 모드 끄기' : '홀로그램 도면에 공동 핀 찍기'}
                  aria-pressed={pinMode}
                  onClick={() => setPinMode((v) => !v)}
                  className={`inline-flex min-h-[30px] items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                    pinMode
                      ? 'border-amber-400 bg-amber-900/80 text-amber-100'
                      : 'border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800'
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{pinMode ? '도면 클릭하여 핀 추가' : '핀 주석 추가'}</span>
                </button>
                <button
                  type="button"
                  aria-label="홀로그램 확대"
                  onClick={() => setZoomPct((z) => Math.min(145, z + 15))}
                  className="inline-flex min-h-[30px] min-w-[30px] items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
                >
                  <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="홀로그램 축소"
                  onClick={() => setZoomPct((z) => Math.max(75, z - 15))}
                  className="inline-flex min-h-[30px] min-w-[30px] items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
                >
                  <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="홀로그램 각도 초기화"
                  onClick={() => {
                    setTiltX(12);
                    setTiltY(-14);
                    setZoomPct(100);
                  }}
                  className="inline-flex min-h-[30px] min-w-[30px] items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-200 hover:bg-slate-800"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* 3D Perspective Hologram Viewport */}
            <div
              className="relative flex flex-1 min-h-[300px] items-center justify-center overflow-hidden rounded-2xl border border-cyan-500/40 bg-gradient-to-b from-slate-950 via-cyan-950/35 to-slate-950 p-4"
              style={{ perspective: '1000px' }}
              data-testid="pdf-hologram-stage"
            >
              {/* Holographic Emitter Base Glow */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-10 bottom-3 h-4 rounded-full bg-cyan-400/25 blur-xl"
              />

              {/* Tilted Holographic PDF Sheet */}
              <div
                onClick={handleHologramClick}
                data-testid="pdf-hologram-sheet"
                className={`relative w-full max-w-lg rounded-xl border-2 border-cyan-400/75 bg-slate-900/80 p-4 shadow-[0_0_40px_rgba(34,211,238,0.22)] backdrop-blur-sm transition-transform duration-200 ${
                  pinMode ? 'cursor-crosshair' : 'cursor-default'
                }`}
                style={{
                  transform: `rotateX(${tiltX}deg) rotateY(${tiltY}deg) scale(${zoomPct / 100})`,
                  transformStyle: 'preserve-3d',
                }}
              >
                {/* Blueprint Grid Header */}
                <div className="flex items-center justify-between gap-2 border-b border-cyan-400/40 pb-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 text-cyan-300 shrink-0" aria-hidden="true" />
                    <span className="truncate font-mono text-xs font-bold text-cyan-200">
                      {currentPageSpec.code}
                    </span>
                  </div>
                  <span className="shrink-0 rounded border border-cyan-400/50 bg-cyan-950/80 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
                    HOLO-PDF P{currentPageSpec.page}/{pages.length}
                  </span>
                </div>

                {/* Schematic Blueprint Vector Drawing */}
                <div className="my-3 rounded-lg border border-cyan-500/35 bg-slate-950/85 p-3">
                  <p className="font-mono text-[10px] tracking-wider text-cyan-400">
                    {currentPageSpec.section}
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-white">{currentPageSpec.title}</p>

                  <svg
                    viewBox="0 0 420 110"
                    className="mt-2.5 h-24 w-full"
                    role="img"
                    aria-label={`${currentPageSpec.title} 홀로그램 도면 와이어프레임`}
                  >
                    <defs>
                      <pattern id="holoGrid" width="20" height="20" patternUnits="userSpaceOnUse">
                        <path
                          d="M 20 0 L 0 0 0 20"
                          fill="none"
                          stroke="rgba(56,189,248,0.18)"
                          strokeWidth="0.7"
                        />
                      </pattern>
                    </defs>
                    <rect x="0" y="0" width="420" height="110" fill="url(#holoGrid)" />
                    {/* Hull elevation profile */}
                    <path
                      d="M 26 74 L 68 88 L 348 88 L 392 60 L 360 54 L 315 54 L 315 24 L 268 24 L 268 54 L 58 54 Z"
                      fill="rgba(14,165,233,0.14)"
                      stroke="#38bdf8"
                      strokeWidth="1.8"
                    />
                    {/* Hold / Dome / Compartment schematic lines */}
                    <circle cx="122" cy="54" r="20" fill="none" stroke="#67e8f9" strokeWidth="1.2" strokeDasharray="4 3" />
                    <circle cx="178" cy="54" r="20" fill="none" stroke="#67e8f9" strokeWidth="1.2" strokeDasharray="4 3" />
                    <circle cx="234" cy="54" r="20" fill="none" stroke="#67e8f9" strokeWidth="1.2" strokeDasharray="4 3" />
                    <line x1="20" y1="88" x2="400" y2="88" stroke="#22d3ee" strokeWidth="0.9" strokeDasharray="6 4" />
                    <text x="28" y="20" fill="#7dd3fc" fontSize="9" fontFamily="monospace">
                      {ship.code} · L.O.A 292.0m · B 45.6m · SCALE 1:250
                    </text>
                  </svg>

                  <ul className="mt-2 space-y-1 text-[11px] text-slate-200">
                    {currentPageSpec.highlights.map((h, i) => (
                      <li key={i} className="flex items-start gap-1.5">
                        <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" aria-hidden="true" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Spatial Hologram Pins */}
                {pagePins.map((pin, idx) => (
                  <div
                    key={pin.id}
                    data-testid={`hologram-pin-${pin.id}`}
                    style={{ left: `${pin.xPct}%`, top: `${pin.yPct}%` }}
                    title={`${pin.author}: ${pin.text}`}
                    className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 rounded-full border border-amber-300 bg-amber-500/95 px-2 py-0.5 text-[10px] font-bold text-slate-950 shadow-lg"
                  >
                    <span>#{idx + 1}</span>
                    <span className="max-w-[120px] truncate">{pin.text}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Hologram 3D Tilt Sliders */}
            <div className="mt-3 grid grid-cols-2 gap-3 rounded-xl border border-slate-800 bg-slate-900/75 px-3 py-2 text-[11px]">
              <label className="flex items-center gap-2 text-slate-300">
                <span className="shrink-0">수평 각도 ({tiltY}°)</span>
                <input
                  type="range"
                  min={-32}
                  max={32}
                  value={tiltY}
                  aria-label="홀로그램 수평 투영 각도 조절"
                  onChange={(e) => setTiltY(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </label>
              <label className="flex items-center gap-2 text-slate-300">
                <span className="shrink-0">수직 각도 ({tiltX}°)</span>
                <input
                  type="range"
                  min={-20}
                  max={28}
                  value={tiltX}
                  aria-label="홀로그램 수직 투영 각도 조절"
                  onChange={(e) => setTiltX(Number(e.target.value))}
                  className="w-full accent-cyan-400"
                />
              </label>
            </div>
          </div>

          {/* RIGHT: SGMEET Video Meeting + Collaborative Notes & Sharing */}
          <div className="flex flex-col bg-slate-900/60 p-4 lg:col-span-5 space-y-3">
            {/* SGMEET Live Room Header */}
            <div className="rounded-xl border border-emerald-500/45 bg-emerald-950/35 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Video className="h-4 w-4 text-emerald-300 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <h3 className="truncate text-xs font-bold text-white">
                      SGMEET 화상미팅 · {ship.code} 협업실
                    </h3>
                    <p className="truncate text-[10px] text-emerald-200/85">
                      Sgmeet 연동 · 실시간 참석자 {onlinePeers.length}명
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-label={micOn ? '마이크 음소거' : '마이크 켜기'}
                    aria-pressed={micOn}
                    onClick={() => setMicOn((v) => !v)}
                    className={`inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-lg border ${
                      micOn
                        ? 'border-emerald-500/60 bg-emerald-900/80 text-emerald-100'
                        : 'border-rose-500/60 bg-rose-950/80 text-rose-200'
                    }`}
                  >
                    {micOn ? (
                      <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label={camOn ? '카메라 끄기' : '카메라 켜기'}
                    aria-pressed={camOn}
                    onClick={() => setCamOn((v) => !v)}
                    className={`inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-lg border ${
                      camOn
                        ? 'border-emerald-500/60 bg-emerald-900/80 text-emerald-100'
                        : 'border-rose-500/60 bg-rose-950/80 text-rose-200'
                    }`}
                  >
                    {camOn ? (
                      <Video className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <VideoOff className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              {/* Active Participant Tiles */}
              <div className="grid grid-cols-3 gap-1.5">
                {onlinePeers.map((peer) => (
                  <div
                    key={peer.sub}
                    className="rounded-lg border border-slate-700/80 bg-slate-950/85 px-2 py-1.5 text-center"
                  >
                    <div className="mx-auto flex h-7 w-7 items-center justify-center rounded-full bg-sky-900/90 text-[11px] font-bold text-sky-100">
                      {peer.name.slice(0, 1)}
                    </div>
                    <p className="mt-1 truncate text-[10px] font-semibold text-white">
                      {peer.name}
                    </p>
                    <p className="truncate text-[9px] text-emerald-300">{peer.dept}</p>
                  </div>
                ))}
              </div>

              {/* External SGMEET & SGTALK Launch Actions */}
              <div className="grid grid-cols-2 gap-1.5">
                <a
                  href={safeMeetHref}
                  onClick={(e) => {
                    if (isPreview) {
                      e.preventDefault();
                      onPreviewLinkBlocked?.(`SGMEET 화상미팅룸 (${ship.code})`);
                    }
                  }}
                  aria-label="SGMEET 화상미팅 전체화면 방 열기"
                  className="inline-flex min-h-[32px] items-center justify-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-600"
                >
                  <Video className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>SGMEET 방 열기</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
                <a
                  href={safeTalkHref}
                  onClick={(e) => {
                    if (isPreview) {
                      e.preventDefault();
                      onPreviewLinkBlocked?.(`SGTALK 프로젝트 공유방 (${ship.code})`);
                    }
                  }}
                  aria-label="SGTALK 프로젝트 팀 채팅방에 공유하기"
                  className="inline-flex min-h-[32px] items-center justify-center gap-1 rounded-lg border border-sky-500/55 bg-sky-950/80 px-2.5 py-1 text-[11px] font-bold text-sky-100 hover:bg-sky-900"
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>SGTALK 공유</span>
                </a>
              </div>
            </div>

            {/* Shared Collaborative Notes */}
            <div className="flex flex-1 flex-col rounded-xl border border-slate-800 bg-slate-950/90 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                  <Layers className="h-3.5 w-3.5 text-cyan-300" aria-hidden="true" />
                  <span>공동 노트 · 리뷰 공유 ({notes.length})</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                  <Share2 className="h-3 w-3" aria-hidden="true" />
                  현재 P{activePage} 연동
                </span>
              </div>

              <form onSubmit={handleAddNote} className="flex gap-1.5">
                <input
                  type="text"
                  data-testid="hologram-shared-note-input"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder={`P${activePage} 공동 노트 또는 핀 메모 입력...`}
                  aria-label="공동 노트 내용 입력"
                  className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
                />
                <button
                  type="submit"
                  data-testid="hologram-shared-note-submit"
                  aria-label="공동 노트 추가 및 공유"
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg bg-cyan-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-cyan-600 focus-visible:outline-2 focus-visible:outline-cyan-300"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>공유</span>
                </button>
              </form>

              <div
                className="max-h-[210px] flex-1 space-y-1.5 overflow-y-auto pr-0.5"
                data-testid="hologram-shared-notes-list"
              >
                {notes.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
                        <span className="rounded bg-cyan-950 px-1 py-0.5 font-mono font-bold text-cyan-200">
                          P{n.page}
                        </span>
                        <span className="font-semibold text-slate-200">{n.author}</span>
                        <span>· {n.timestamp}</span>
                      </div>
                      <p className="mt-0.5 break-words text-[11px] text-slate-100">{n.text}</p>
                    </div>
                    <button
                      type="button"
                      aria-label="공동 노트 항목 삭제"
                      onClick={() => setNotes((prev) => prev.filter((item) => item.id !== n.id))}
                      className="shrink-0 rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between border-t border-slate-800 pt-2 text-[10px] text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                  SGMEET 화상미팅 모듈 (Sgmeet 호환)
                </span>
                <span>핀 {pins.length}개 공유 중</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
