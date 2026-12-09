/**
 * Pure state helpers for Stage 14:
 *   - World Entry Gate decision (sgw unauthenticated -> gate, preview -> enter directly)
 *   - 2-second harbor entrance camera descent (omitted under prefers-reduced-motion)
 *   - Browser history state sync for boarding / back-button disembark
 *   - Open SEDMS workspace tab corner indicator state
 */

import type { RuntimeEnv } from './runtimeEnv';

export const WORLD_ENTRANCE_DESCENT_MS = 2000;
export const BOARDING_HISTORY_STATE_KEY = 'metasgwBoardedShipId';

export interface OpenSedmsWorkspaceItem {
  projectId: string | null;
  label: string;
  url: string;
  windowName: string;
  openedAtMs: number;
}

export function shouldShowWorldEntryGate(
  runtimeEnv: RuntimeEnv,
  authStatus: 'loading' | 'authenticated' | 'unauthenticated' | 'forbidden' | 'not_found' | 'error',
): boolean {
  if (runtimeEnv === 'preview') return false;
  return authStatus !== 'authenticated';
}

export function shouldPlayEntranceDescent(
  runtimeEnv: RuntimeEnv,
  reducedMotion: boolean,
): boolean {
  if (reducedMotion) return false;
  return runtimeEnv === 'sgw';
}

export function readBoardedShipIdFromHistoryState(state: unknown): string | null {
  if (!state || typeof state !== 'object' || Array.isArray(state)) return null;
  const val = (state as Record<string, unknown>)[BOARDING_HISTORY_STATE_KEY];
  return typeof val === 'string' && val.trim().length > 0 ? val.trim() : null;
}

export function buildBoardingHistoryState(
  existingState: unknown,
  shipId: string | null,
): Record<string, unknown> {
  const base: Record<string, unknown> =
    existingState && typeof existingState === 'object' && !Array.isArray(existingState)
      ? { ...(existingState as Record<string, unknown>) }
      : {};
  if (shipId) {
    base[BOARDING_HISTORY_STATE_KEY] = shipId;
  } else {
    delete base[BOARDING_HISTORY_STATE_KEY];
  }
  return base;
}

export function upsertOpenSedmsWorkspace(
  list: readonly OpenSedmsWorkspaceItem[],
  next: OpenSedmsWorkspaceItem,
): OpenSedmsWorkspaceItem[] {
  const filtered = list.filter((item) => item.windowName !== next.windowName);
  return [next, ...filtered].slice(0, 4);
}

export function removeOpenSedmsWorkspace(
  list: readonly OpenSedmsWorkspaceItem[],
  windowName: string,
): OpenSedmsWorkspaceItem[] {
  return list.filter((item) => item.windowName !== windowName);
}
