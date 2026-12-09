/**
 * Stage 17 · 프로젝트 공간 라우트 & 승선 상태 영속화.
 *
 * 목표(사이클3):
 *   - 승선한 프로젝트를 URL 해시 `#/ship/<projectId>` 로 남겨 새로고침·공유·뒤로가기에서 복귀 가능하게 한다.
 *   - 해시가 사라진 새로고침(예: SGW 가 URL 을 되돌린 경우)을 대비해 sessionStorage 에 같은 값을 미러링한다.
 *   - 해시가 세션 저장값보다 우선한다. 알 수 없는 id / 권한 없는 id 는 오류 없이 폐기한다.
 *
 * 순수 함수만 둔다(브라우저·React 의존 없음) — 서버 렌더/유닛 테스트에서 그대로 검증한다.
 */

export const SHIP_ROUTE_HASH_PREFIX = '#/ship/';
export const BOARDING_SESSION_KEY = 'metasgw:boardedShipId';

const SAFE_SHIP_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function isValidShipRouteId(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('..')) return false;
  return SAFE_SHIP_ID_RE.test(trimmed);
}

export function buildShipRouteHash(shipId: string): string {
  if (!isValidShipRouteId(shipId)) return '';
  return `${SHIP_ROUTE_HASH_PREFIX}${shipId.trim()}`;
}

/**
 * `#/ship/proj01`, `#/ship/proj01?tab=cables`, `/ship/proj01` 형태를 모두 받아 projectId 만 돌려준다.
 * 규칙에 맞지 않으면 null.
 */
export function parseShipRouteHash(hash: string | null | undefined): string | null {
  if (typeof hash !== 'string') return null;
  let value = hash.trim();
  if (value.startsWith('#')) value = value.slice(1);
  if (!value.startsWith('/ship/')) return null;
  let candidate = value.slice('/ship/'.length);
  const cut = candidate.search(/[/?#]/);
  if (cut >= 0) candidate = candidate.slice(0, cut);
  try {
    candidate = decodeURIComponent(candidate);
  } catch {
    return null;
  }
  return isValidShipRouteId(candidate) ? candidate.trim() : null;
}

export function readBoardingSession(storage: StorageLike | null | undefined): string | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(BOARDING_SESSION_KEY);
    return isValidShipRouteId(raw) ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function writeBoardingSession(
  storage: StorageLike | null | undefined,
  shipId: string,
): boolean {
  if (!storage || !isValidShipRouteId(shipId)) return false;
  try {
    storage.setItem(BOARDING_SESSION_KEY, shipId.trim());
    return true;
  } catch {
    return false;
  }
}

export function clearBoardingSession(storage: StorageLike | null | undefined): void {
  if (!storage) return;
  try {
    storage.removeItem(BOARDING_SESSION_KEY);
  } catch {
    /* storage 차단(사생활 모드 등) — 복귀 상태는 해시로만 유지된다 */
  }
}

export type BoardingRestoreSource = 'hash' | 'session' | 'none';

export interface BoardingRestoreResolution {
  /** 복귀할 projectId (없으면 null = 본항). */
  shipId: string | null;
  /** 어느 출처로 복귀했는지. */
  source: BoardingRestoreSource;
  /** 알 수 없는 id 라서 폐기한 값(있으면 호출측이 해시·세션을 정리한다). */
  discardedId: string | null;
}

/**
 * 해시 → 세션 순으로 복귀 대상을 고른다. 알려진 선박 목록에 없는 id 는 폐기한다.
 */
export function resolveBoardingRestore(input: {
  hash?: string | null;
  stored?: string | null;
  knownShipIds: Iterable<string>;
}): BoardingRestoreResolution {
  const known = new Set<string>();
  for (const id of input.knownShipIds) known.add(id);

  const fromHash = parseShipRouteHash(input.hash ?? null);
  if (fromHash) {
    if (known.has(fromHash)) return { shipId: fromHash, source: 'hash', discardedId: null };
    return { shipId: null, source: 'none', discardedId: fromHash };
  }

  const fromSession = isValidShipRouteId(input.stored) ? input.stored.trim() : null;
  if (fromSession) {
    if (known.has(fromSession)) return { shipId: fromSession, source: 'session', discardedId: null };
    return { shipId: null, source: 'none', discardedId: fromSession };
  }

  return { shipId: null, source: 'none', discardedId: null };
}

/** 브라우저 sessionStorage 안전 접근(차단·미지원이면 null). */
export function getBoardingSessionStorage(): StorageLike | null {
  try {
    if (typeof window === 'undefined') return null;
    return window.sessionStorage ?? null;
  } catch {
    return null;
  }
}
