/**
 * Single source of truth for counting online colleagues across all HUD & panel surfaces
 * (HudTopBar, SGW Groupware hub chip, PeopleFinder badge/drawer, Quick Radar, and Workspace modal).
 */

import type { PresenceStatus } from './mapping';
import type { MetaKpiMap } from './meta/hubTypes';

export interface ColleaguePresenceLike {
  presenceStatus: PresenceStatus;
}

export interface ColleaguePresenceCounts {
  total: number;
  online: number;
  away: number;
  leave: number;
  offline: number;
}

export interface ReconciledSgwChipPresence {
  summaryText: string;
  kpi: MetaKpiMap;
  adjustedToAppBasis: boolean;
}

export const SGW_CHIP_APP_PRESENCE_BASIS_LABEL = '앱 접속 기준';

const SGW_SUMMARY_ONLINE_PATTERN = /(접속\s*동료|온라인\s*동료|접속|온라인)\s*(\d+)\s*명/;
const SGW_ONLINE_KPI_KEYS = [
  'onlineColleagues',
  'onlineCount',
  'online',
  'activeMembers',
] as const;

/**
 * Counts online colleagues strictly from the employee presence status list
 * (`online` / `away` / `leave` / `offline`).
 */
export function selectOnlineColleagueCount(
  people: ReadonlyArray<ColleaguePresenceLike>,
): number {
  let online = 0;
  for (const person of people) {
    if (person.presenceStatus === 'online') {
      online += 1;
    }
  }
  return online;
}

/**
 * Computes full presence breakdown (`online`, `away`, `leave`, `offline`, `total`),
 * delegating the canonical online count to `selectOnlineColleagueCount`.
 */
export function selectColleaguePresenceCounts(
  people: ReadonlyArray<ColleaguePresenceLike>,
): ColleaguePresenceCounts {
  const online = selectOnlineColleagueCount(people);
  let away = 0;
  let leave = 0;
  let offline = 0;

  for (const person of people) {
    if (person.presenceStatus === 'away') away += 1;
    else if (person.presenceStatus === 'leave') leave += 1;
    else if (person.presenceStatus === 'offline') offline += 1;
  }

  return {
    total: people.length,
    online,
    away,
    leave,
    offline,
  };
}

function appendAppBasisLabel(summaryText: string): string {
  const trimmed = summaryText.trim();
  if (!trimmed) {
    return `접속 동료 0명 · ${SGW_CHIP_APP_PRESENCE_BASIS_LABEL}`;
  }
  if (trimmed.includes(SGW_CHIP_APP_PRESENCE_BASIS_LABEL)) {
    return trimmed;
  }
  return `${trimmed} · ${SGW_CHIP_APP_PRESENCE_BASIS_LABEL}`;
}

/**
 * Reconciles the SGW Groupware hub chip's backend summary text and KPI against
 * the app's canonical `selectOnlineColleagueCount` value.
 *
 * When the SGW backend reports a different online headcount than `appOnlineCount`,
 * replaces the displayed count with `appOnlineCount` and appends `앱 접속 기준` to the
 * chip description.
 */
export function reconcileSgwChipPresenceSummary(
  summaryText: string,
  kpi: MetaKpiMap,
  appOnlineCount: number,
): ReconciledSgwChipPresence {
  const normalizedAppCount = Math.max(0, Math.floor(Number.isFinite(appOnlineCount) ? appOnlineCount : 0));
  const nextKpi: MetaKpiMap = { ...kpi };
  let nextSummary = summaryText.trim();
  let adjusted = false;

  const textMatch = SGW_SUMMARY_ONLINE_PATTERN.exec(nextSummary);
  if (textMatch) {
    const backendCount = Number.parseInt(textMatch[2], 10);
    if (backendCount !== normalizedAppCount) {
      nextSummary = nextSummary.replace(
        SGW_SUMMARY_ONLINE_PATTERN,
        (_full, label: string) => `${label} ${normalizedAppCount}명`,
      );
      nextSummary = appendAppBasisLabel(nextSummary);
      adjusted = true;
    }
  }

  let kpiMismatch = false;
  for (const key of SGW_ONLINE_KPI_KEYS) {
    const val = nextKpi[key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      if (val !== normalizedAppCount) {
        nextKpi[key] = normalizedAppCount;
        kpiMismatch = true;
      }
    }
  }

  if (kpiMismatch && !adjusted) {
    // Only inject headcount when summaryText didn't already carry one AND either
    // an explicit online KPI key existed or activeMembers was positive.
    const hasExplicitOnlineKpi =
      typeof kpi.onlineColleagues === 'number' ||
      typeof kpi.onlineCount === 'number' ||
      typeof kpi.online === 'number';
    const hasPositiveActiveMembers =
      typeof kpi.activeMembers === 'number' && kpi.activeMembers > 0;

    if (hasExplicitOnlineKpi || hasPositiveActiveMembers) {
      nextSummary = nextSummary
        ? `${nextSummary} · 접속 동료 ${normalizedAppCount}명 (${SGW_CHIP_APP_PRESENCE_BASIS_LABEL})`
        : `접속 동료 ${normalizedAppCount}명 · ${SGW_CHIP_APP_PRESENCE_BASIS_LABEL}`;
      adjusted = true;
    }
  }

  return {
    summaryText: nextSummary,
    kpi: nextKpi,
    adjustedToAppBasis: adjusted,
  };
}
