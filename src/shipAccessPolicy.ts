import type { HarborShip } from './mapping';
import type { RuntimeEnv } from './runtimeEnv';
import type { SgwUser } from './sgwAdapter';
import type { ProjectedLabel } from './scene/harborSceneTypes';

export type ShipAccessVerificationStatus =
  | 'verified'
  | 'checking'
  | 'denied'
  | 'unmapped'
  | 'unavailable'
  | 'preview';

export interface ShipAccessServerState {
  status: 'idle' | 'checking' | 'verified' | 'denied' | 'error';
  serverRole: string | null;
  checkedAtMs: number | null;
  message?: string | null;
}

export interface ShipAccessEvaluation {
  status: ShipAccessVerificationStatus;
  canBoard: boolean;
  badgeLabel: string;
  roleLabel: string;
  detailMessage: string;
  capabilities: string[];
  checkedAtMs: number | null;
}

export type ProjectsAccessState =
  | 'loading'
  | 'ready'
  | 'unmapped'
  | 'unavailable'
  | 'pending'
  | 'forbidden'
  | 'error';

const ROLE_LABELS_KO: Record<string, string> = {
  ADMIN: '시스템 관리자',
  SUPER_ADMIN: '최고 관리자',
  PROJECT_ADMIN: '프로젝트 관리자',
  MANAGER: '설계 매니저',
  PM: '프로젝트 매니저',
  DESIGNER: '설계 담당자',
  ENGINEER: '엔지니어',
  REVIEWER: '검토자',
  EDITOR: '편집자',
  VIEWER: '열람 전용',
  MEMBER: '프로젝트 멤버',
  PARTNER: '협력사',
};

export function formatShipRoleLabelKo(role: string | null | undefined): string {
  const raw = (role ?? '').trim();
  if (!raw) return '권한 미확인';
  const upper = raw.toUpperCase();
  return ROLE_LABELS_KO[upper] ?? raw;
}

export function resolveShipRoleCapabilities(role: string | null | undefined): string[] {
  const upper = (role ?? '').trim().toUpperCase();
  if (!upper) return [];

  if (
    upper.includes('ADMIN') ||
    upper === 'MANAGER' ||
    upper === 'PM'
  ) {
    return ['도면 조회', '도면 개정·배포', '결재·승인', '리포트 생성', '케이블 조회'];
  }
  if (
    upper === 'DESIGNER' ||
    upper === 'ENGINEER' ||
    upper === 'EDITOR'
  ) {
    return ['도면 조회', '도면 업로드·개정', '리포트 생성', '케이블 조회'];
  }
  if (upper === 'REVIEWER') {
    return ['도면 조회', '검토 의견 작성', '리포트 조회'];
  }
  if (upper === 'VIEWER' || upper === 'PARTNER' || upper === 'MEMBER') {
    return ['도면 조회', '진행률 확인'];
  }
  return ['도면 조회'];
}

export interface EvaluateShipAccessInput {
  ship: Pick<HarborShip, 'id' | 'name' | 'role'> | null;
  user: Pick<SgwUser, 'sub' | 'role' | 'name'> | null;
  projectsState: ProjectsAccessState;
  runtimeEnv: RuntimeEnv;
  serverState?: ShipAccessServerState | null;
}

/**
 * Pure ship access permission evaluator:
 * - Never fabricates access when SEDMS is unmapped, forbidden, or server returned 403.
 * - Distinguishes live SGW server-verified permission from preview demonstration mode.
 */
export function evaluateShipAccessPermission(
  input: EvaluateShipAccessInput,
): ShipAccessEvaluation {
  const { ship, user, projectsState, runtimeEnv, serverState } = input;

  if (!user) {
    return {
      status: 'denied',
      canBoard: false,
      badgeLabel: '접근 불가 · 로그인 필요',
      roleLabel: '미인증',
      detailMessage: 'SGW 세션 로그인 후 프로젝트 선박에 접근할 수 있습니다.',
      capabilities: [],
      checkedAtMs: null,
    };
  }

  if (!ship) {
    return {
      status: 'denied',
      canBoard: false,
      badgeLabel: '선박 정보 없음',
      roleLabel: '권한 미확인',
      detailMessage: '선택된 프로젝트 선박 정보를 찾을 수 없습니다.',
      capabilities: [],
      checkedAtMs: null,
    };
  }

  if (projectsState === 'unmapped') {
    return {
      status: 'unmapped',
      canBoard: false,
      badgeLabel: 'SEDMS 계정 연결 필요',
      roleLabel: '계정 미연결',
      detailMessage: 'SEDMS 계정 연결을 완료한 뒤 이 선박의 도면·권한을 확인할 수 있습니다.',
      capabilities: [],
      checkedAtMs: null,
    };
  }

  if (projectsState === 'forbidden') {
    return {
      status: 'denied',
      canBoard: false,
      badgeLabel: '접근 권한 없음',
      roleLabel: '접근 차단',
      detailMessage: '현재 계정에는 SEDMS 프로젝트 접근 권한이 부여되지 않았습니다.',
      capabilities: [],
      checkedAtMs: serverState?.checkedAtMs ?? null,
    };
  }

  if (projectsState === 'unavailable' || projectsState === 'error') {
    return {
      status: 'unavailable',
      canBoard: false,
      badgeLabel: '권한 서버 일시 오류',
      roleLabel: formatShipRoleLabelKo(ship.role),
      detailMessage: '권한 확인 서버와 통신이 지연되고 있습니다. 잠시 후 다시 확인해 주세요.',
      capabilities: [],
      checkedAtMs: serverState?.checkedAtMs ?? null,
    };
  }

  if (serverState?.status === 'checking') {
    const role = serverState.serverRole || ship.role;
    return {
      status: 'checking',
      canBoard: false,
      badgeLabel: '접근 권한 확인 중...',
      roleLabel: formatShipRoleLabelKo(role),
      detailMessage: `${ship.name} 프로젝트 접근 권한을 서버에서 검증하고 있습니다.`,
      capabilities: resolveShipRoleCapabilities(role),
      checkedAtMs: serverState.checkedAtMs,
    };
  }

  if (serverState?.status === 'denied') {
    return {
      status: 'denied',
      canBoard: false,
      badgeLabel: '접근 권한 없음 (403)',
      roleLabel: '권한 없음',
      detailMessage:
        serverState.message?.trim() ||
        `${ship.name} 프로젝트에 대한 접근 권한이 없습니다. 프로젝트 관리자에게 권한을 요청하세요.`,
      capabilities: [],
      checkedAtMs: serverState.checkedAtMs,
    };
  }

  if (serverState?.status === 'error') {
    return {
      status: 'unavailable',
      canBoard: true,
      badgeLabel: '권한 재확인 필요',
      roleLabel: formatShipRoleLabelKo(ship.role),
      detailMessage:
        serverState.message?.trim() ||
        '서버 권한 재확인에 실패했습니다. 다시 확인 버튼을 눌러 검증해 주세요.',
      capabilities: resolveShipRoleCapabilities(ship.role),
      checkedAtMs: serverState.checkedAtMs,
    };
  }

  const effectiveRole = (serverState?.serverRole || ship.role || '').trim();
  if (!effectiveRole) {
    return {
      status: 'denied',
      canBoard: false,
      badgeLabel: '할당 역할 없음',
      roleLabel: '역할 미지정',
      detailMessage: '이 프로젝트 선박에 할당된 역할이 없어 승선이 제한됩니다.',
      capabilities: [],
      checkedAtMs: serverState?.checkedAtMs ?? null,
    };
  }

  const roleLabel = formatShipRoleLabelKo(effectiveRole);
  const capabilities = resolveShipRoleCapabilities(effectiveRole);

  if (runtimeEnv === 'preview') {
    return {
      status: 'preview',
      canBoard: true,
      badgeLabel: `접근 권한 확인됨 · ${roleLabel} (미리보기)`,
      roleLabel,
      detailMessage: `${user.name} 계정(${roleLabel}) 권한으로 ${ship.name} 승선 및 미리보기 데이터를 열람할 수 있습니다.`,
      capabilities,
      checkedAtMs: serverState?.checkedAtMs ?? null,
    };
  }

  if (serverState?.status === 'verified') {
    return {
      status: 'verified',
      canBoard: true,
      badgeLabel: `서버 권한 확인 완료 · ${roleLabel}`,
      roleLabel,
      detailMessage: `SEDMS 서버가 ${user.name} 계정의 ${ship.name} 접근 권한(${roleLabel})을 확인했습니다.`,
      capabilities,
      checkedAtMs: serverState.checkedAtMs,
    };
  }

  return {
    status: 'verified',
    canBoard: true,
    badgeLabel: `접근 가능 · ${roleLabel}`,
    roleLabel,
    detailMessage: `프로젝트 목록 기준 ${roleLabel} 권한이 확인되었습니다. 승선 시 서버에서 권한을 실시간 재검증합니다.`,
    capabilities,
    checkedAtMs: serverState?.checkedAtMs ?? null,
  };
}

export function isPersonProjectedLabel(label: Pick<ProjectedLabel, 'id' | 'kind'>): boolean {
  return (
    label.id.startsWith('person:') ||
    label.kind === 'person-online' ||
    label.kind === 'person-away' ||
    label.kind === 'person-offline' ||
    label.kind === 'person-partner'
  );
}

/**
 * Pure filter ensuring that when people nameplates are toggled OFF,
 * zero person labels leak through while ship/portal/landmark markers remain untouched.
 */
export function applyPeopleNameplateVisibility(
  labels: ProjectedLabel[],
  showPeopleNameplates: boolean,
): ProjectedLabel[] {
  if (showPeopleNameplates) return labels;
  return labels.filter((label) => !isPersonProjectedLabel(label));
}
