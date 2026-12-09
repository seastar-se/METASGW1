import React, { useEffect, useRef, useState } from 'react';
import { Move, Pause, Play, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type { VesselSilhouetteId } from '../scene/projectVesselTypes';
import type { ShipAssetPreviewHandle } from '../scene/shipAssetPreview3D';

export interface ShipAssetPreview3DProps {
  vesselType: VesselSilhouetteId;
  hullColorHex?: string | null;
  label?: string;
  compact?: boolean;
  testId?: string;
}

export const ShipAssetPreview3D: React.FC<ShipAssetPreview3DProps> = ({
  vesselType,
  hullColorHex = null,
  label,
  compact = false,
  testId = 'ship-asset-preview-3d',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<ShipAssetPreviewHandle | null>(null);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [yawDeg, setYawDeg] = useState<number>(36);
  const [webglUnavailable, setWebglUnavailable] = useState<boolean>(false);

  // Dynamically import the Three.js preview module so `three` never enters the main entry bundle
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let instance: ShipAssetPreviewHandle | null = null;

    void import('../scene/shipAssetPreview3D')
      .then((mod) => {
        if (cancelled || !containerRef.current) return;
        instance = mod.createShipAssetPreviewController(containerRef.current, {
          vesselType,
          hullColorHex,
          autoRotate,
          onAngleChange: (deg) => setYawDeg(deg),
          onWebGLUnavailable: () => setWebglUnavailable(true),
        });
        controllerRef.current = instance;
      })
      .catch(() => {
        if (!cancelled) setWebglUnavailable(true);
      });

    return () => {
      cancelled = true;
      if (instance) {
        instance.dispose();
      }
      if (controllerRef.current === instance) {
        controllerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    controllerRef.current?.updateModel(vesselType, hullColorHex ?? null);
  }, [vesselType, hullColorHex]);

  useEffect(() => {
    controllerRef.current?.setAutoRotate(autoRotate);
  }, [autoRotate]);

  const heightClass = compact ? 'h-44 sm:h-48' : 'h-52 sm:h-56';

  return (
    <div
      data-testid={testId}
      className="relative overflow-hidden rounded-xl border border-slate-700/90 bg-slate-950"
    >
      {/* Top Overlay Header */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 bg-gradient-to-b from-slate-950/90 via-slate-950/50 to-transparent px-3 py-2">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-bold text-sky-200">
            3D 선박 미리보기{label ? ` · ${label}` : ''}
          </p>
          <p className="inline-flex items-center gap-1 text-[10px] text-slate-300">
            <Move className="h-3 w-3 text-sky-400 shrink-0" aria-hidden="true" />
            <span>드래그하여 360° 회전 · 스크롤 확대/축소</span>
          </p>
        </div>

        <div className="pointer-events-auto flex items-center gap-1 shrink-0">
          <span
            data-testid={`${testId}-yaw-deg`}
            className="rounded border border-slate-700 bg-slate-950/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300 tabular-nums"
          >
            {yawDeg}°
          </span>
          {hullColorHex && (
            <span
              data-testid={`${testId}-hull-swatch`}
              title={`선체 색상 ${hullColorHex}`}
              className="h-4 w-4 rounded border border-white/60 shadow-sm"
              style={{ backgroundColor: hullColorHex }}
              aria-hidden="true"
            />
          )}
        </div>
      </div>

      {/* 3D WebGL Canvas Mount */}
      <div
        ref={containerRef}
        className={`w-full ${heightClass} select-none bg-slate-950`}
        aria-label="선박 에셋 360도 3D 미리보기 뷰어"
      >
        {webglUnavailable && (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 px-4 text-center text-xs text-slate-300">
            <p className="font-semibold text-white">3D 미리보기 WebGL을 사용할 수 없습니다.</p>
            <p className="text-[11px] text-slate-400">
              선택한 선종({vesselType}) 및 선체 색상({hullColorHex ?? '기본 도색'})은 저장 시 항구에 적용됩니다.
            </p>
          </div>
        )}
      </div>

      {/* Bottom Interactive Controls */}
      <div className="absolute inset-x-0 bottom-0 z-10 flex items-center justify-between gap-1.5 bg-gradient-to-t from-slate-950/90 via-slate-950/55 to-transparent px-2.5 py-2">
        <button
          type="button"
          data-testid={`${testId}-autorotate-btn`}
          aria-label={autoRotate ? '3D 미리보기 자동 회전 정지' : '3D 미리보기 자동 회전 시작'}
          aria-pressed={autoRotate}
          onClick={() => setAutoRotate((v) => !v)}
          className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/90 px-2 py-1 text-[10px] font-semibold text-slate-100 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          {autoRotate ? (
            <Pause className="h-3 w-3 text-amber-300" aria-hidden="true" />
          ) : (
            <Play className="h-3 w-3 text-emerald-300" aria-hidden="true" />
          )}
          <span>{autoRotate ? '회전 정지' : '자동 회전'}</span>
        </button>

        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid={`${testId}-zoom-in-btn`}
            aria-label="3D 미리보기 확대"
            onClick={() => controllerRef.current?.zoomBy(0.84)}
            className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 text-slate-200 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid={`${testId}-zoom-out-btn`}
            aria-label="3D 미리보기 축소"
            onClick={() => controllerRef.current?.zoomBy(1.18)}
            className="inline-flex min-h-[28px] min-w-[28px] items-center justify-center rounded-lg border border-slate-700 bg-slate-900/90 text-slate-200 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid={`${testId}-reset-btn`}
            aria-label="3D 미리보기 시점 초기화"
            onClick={() => controllerRef.current?.resetView()}
            className="inline-flex min-h-[28px] items-center gap-1 rounded-lg border border-slate-700 bg-slate-900/90 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>초기화</span>
          </button>
        </div>
      </div>
    </div>
  );
};
