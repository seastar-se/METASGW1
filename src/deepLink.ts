/**
 * SGW · SEDMS · SGTALK · bmail deep-link builders & URL safety guard.
 *
 * FROZEN CONTRACT (§9):
 *   - SEDMS entry MUST use `/api/sedms-sso?return=<allowed-path>`
 *   - Allowed return paths: `/projects`, `/project/<id>`, `/app`
 *   - Never rename the `return` query parameter.
 */

const SAFE_PROJECT_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const SAFE_SUB_RE = /^[A-Za-z0-9._:@-]{1,128}$/;
const SAFE_TALK_ID_RE = /^[A-Za-z0-9][A-Za-z0-9:_.@-]{0,199}$/;
const SAFE_NAS_PROJECT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const UNSAFE_URL_CONTROL_RE = /[\u0000-\u001F\u007F\u202A-\u202E\u2066-\u2069]/;
const ALLOWED_SEDMS_RETURN_PATH_RE =
  /^(\/projects|\/app|\/project\/[A-Za-z0-9][A-Za-z0-9._-]{0,127})$/;

export const SGW_LOGIN_REDIRECT_URL = '/?next=/meta/';
export const SGW_LOGOUT_REDIRECT_URL = '/';
export const SGW_LOGOUT_FALLBACK_URL = '/auth/logout';
export const SEDMS_PROJECTS_LOGIN_URL = '/api/sedms-sso?return=/projects';

/**
 * Resolves the post-logout redirect target.
 * - `ok === true`: SGW home (`/`).
 * - `ok === false`: `/auth/logout` GET fallback so the SGW server clears the cookie and redirects.
 */
export function resolveLogoutRedirect(ok: boolean): string {
  return ok ? SGW_LOGOUT_REDIRECT_URL : SGW_LOGOUT_FALLBACK_URL;
}

const SGW_MESSENGER_HOME_URL = `/?tab=${encodeURIComponent('메신저')}`;
const SGW_MEET_HOME_URL = `/?tab=${encodeURIComponent('화상회의')}`;

export const SGW_PORTAL_LINKS = {
  talkHome: SGW_MESSENGER_HOME_URL,
  talkAiAssistant: SGW_MESSENGER_HOME_URL,
  nas: '/?tab=nas',
  bmail: 'bmail://inbox',
  admin: '/?menu=admin',
  meet: SGW_MEET_HOME_URL,
  sedmsProjects: '/api/sedms-sso?return=%2Fprojects',
} as const;

export function isValidSubIdentifier(sub: string): boolean {
  if (typeof sub !== 'string') return false;
  const trimmed = sub.trim();
  if (!trimmed || trimmed.includes('..')) return false;
  return SAFE_SUB_RE.test(trimmed);
}

/**
 * Validates that a navigation URL is safe against XSS / protocol injection / credential phishing.
 * Allows:
 *   - Same-origin root-relative paths starting with single `/` (rejects `//` and `/\`)
 *   - Explicit `http:`, `https:`, and `bmail:` schemes without embedded credentials
 * Rejects:
 *   - `javascript:`, `data:`, `vbscript:`, `file:`, `blob:`, control/bidi chars, empty strings
 */
export function isSafeNavigationUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;

  // Reject ASCII control characters & unicode bidirectional override characters
  if (UNSAFE_URL_CONTROL_RE.test(trimmed)) return false;

  // Root-relative same-origin path (must NOT be protocol-relative // or backslash /\)
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//') && !trimmed.startsWith('/\\') && !trimmed.includes('\\');
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return false;
    return (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'bmail:'
    );
  } catch {
    return false;
  }
}

export function isValidProjectId(projectId: string): boolean {
  if (typeof projectId !== 'string') return false;
  if (projectId === '.' || projectId === '..' || projectId.includes('..')) return false;
  return SAFE_PROJECT_ID_RE.test(projectId);
}

/**
 * Verifies the frozen SEDMS SSO contract: `/api/sedms-sso?return=<allowed-path>`
 * where `<allowed-path>` is strictly `/projects`, `/app`, or `/project/<valid-id>`.
 */
export function isValidSedmsSsoUrl(rawUrl: string): boolean {
  if (!isSafeNavigationUrl(rawUrl)) return false;
  if (!rawUrl.startsWith('/api/sedms-sso?')) return false;
  try {
    const parsed = new URL(rawUrl, 'https://sgw.local');
    if (parsed.pathname !== '/api/sedms-sso') return false;
    const ret = parsed.searchParams.get('return');
    if (!ret || ret.includes('..')) return false;
    return ALLOWED_SEDMS_RETURN_PATH_RE.test(ret);
  } catch {
    return false;
  }
}

/**
 * Frozen contract: builds `/api/sedms-sso?return=<encodedPath>` strictly for
 * `/projects`, `/project/<id>`, or `/app`.
 */
export function buildSedmsReturnUrl(
  target: { kind: 'projects' } | { kind: 'app' } | { kind: 'project'; projectId: string },
): string {
  let returnPath: string;
  if (target.kind === 'projects') {
    returnPath = '/projects';
  } else if (target.kind === 'app') {
    returnPath = '/app';
  } else {
    if (!isValidProjectId(target.projectId)) {
      throw new Error(`Invalid SEDMS project id: ${target.projectId}`);
    }
    returnPath = `/project/${target.projectId}`;
  }
  return `/api/sedms-sso?return=${encodeURIComponent(returnPath)}`;
}

export function buildSedmsProjectUrl(projectId: string): string {
  return buildSedmsReturnUrl({ kind: 'project', projectId });
}

/**
 * Safely invokes a URL builder for an untrusted ID so malformed inputs
 * never throw out of UI render paths. Returns null on throw or unsafe URL.
 */
export function tryBuildHref(builder: (id: string) => string, id: string): string | null {
  try {
    const url = builder(id);
    return isSafeNavigationUrl(url) ? url : null;
  } catch {
    return null;
  }
}

export function buildTalkDmUrl(sub: string): string {
  if (typeof sub !== 'string') {
    return SGW_PORTAL_LINKS.talkHome;
  }
  const clean = sub.trim();
  if (!SAFE_TALK_ID_RE.test(clean) || clean.includes('..')) {
    return SGW_PORTAL_LINKS.talkHome;
  }
  return `/?talk_dm=${encodeURIComponent(clean)}`;
}

export function buildTalkRoomUrl(projectId: string): string {
  if (typeof projectId !== 'string') {
    return SGW_PORTAL_LINKS.talkHome;
  }
  const clean = projectId.trim();
  if (!SAFE_TALK_ID_RE.test(clean) || clean.includes('..')) {
    return SGW_PORTAL_LINKS.talkHome;
  }
  return `/?talk_project=${encodeURIComponent(clean)}`;
}

/**
 * Builds the SGW server-side redirect URL for a ship/project's NAS folder.
 * Server resolves `/api/meta/nas-folder?project=<id>` to a 302 into the project's NAS folder.
 */
export function buildProjectNasUrl(projectId: string): string {
  if (typeof projectId !== 'string' || !SAFE_NAS_PROJECT_ID_RE.test(projectId)) {
    return SGW_PORTAL_LINKS.nas;
  }
  return `/api/meta/nas-folder?project=${encodeURIComponent(projectId)}`;
}

export function extractSedmsProjectIdFromUrl(rawUrl: string): string | null {
  if (!isValidSedmsSsoUrl(rawUrl)) return null;
  try {
    const parsed = new URL(rawUrl, 'https://sgw.local');
    const ret = parsed.searchParams.get('return') ?? '';
    const match = /^\/project\/([A-Za-z0-9][A-Za-z0-9._-]{0,127})$/.exec(ret);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

export function getSedmsWorkspaceWindowName(projectId?: string | null): string {
  if (projectId && isValidProjectId(projectId)) {
    return `sedms-${projectId}`;
  }
  return 'sedms-projects';
}

export interface SedmsWorkspaceOpenResult {
  opened: boolean;
  url: string | null;
  windowName: string | null;
}

export type WindowOpenLike = (
  url?: string | URL,
  target?: string,
  features?: string,
) => WindowProxy | null;

/**
 * Opens the SEDMS workspace in a dedicated named browser tab (`sedms-<projectId>`)
 * synchronously inside a user click handler so METASGW stays mounted and unchanged.
 * Strictly validates `/api/sedms-sso?return=<allowed-path>` and passes `noopener`.
 */
export function openSedmsWorkspaceTab(
  target: string | { projectId?: string | null; url?: string | null },
  options?: { openImpl?: WindowOpenLike },
): SedmsWorkspaceOpenResult {
  let resolvedUrl: string | null = null;
  let resolvedProjectId: string | null = null;

  if (typeof target === 'string') {
    if (isValidSedmsSsoUrl(target)) {
      resolvedUrl = target;
      resolvedProjectId = extractSedmsProjectIdFromUrl(target);
    } else if (isValidProjectId(target)) {
      resolvedProjectId = target;
      resolvedUrl = buildSedmsProjectUrl(target);
    }
  } else {
    if (target.url && isValidSedmsSsoUrl(target.url)) {
      resolvedUrl = target.url;
      resolvedProjectId =
        target.projectId && isValidProjectId(target.projectId)
          ? target.projectId
          : extractSedmsProjectIdFromUrl(target.url);
    } else if (target.projectId && isValidProjectId(target.projectId)) {
      resolvedProjectId = target.projectId;
      resolvedUrl = buildSedmsProjectUrl(target.projectId);
    } else {
      resolvedUrl = SEDMS_PROJECTS_LOGIN_URL;
    }
  }

  if (!resolvedUrl || !isValidSedmsSsoUrl(resolvedUrl)) {
    return { opened: false, url: null, windowName: null };
  }

  const windowName = getSedmsWorkspaceWindowName(resolvedProjectId);
  const openFn: WindowOpenLike | null =
    options?.openImpl ?? (typeof window !== 'undefined' ? window.open.bind(window) : null);
  if (openFn) {
    openFn(resolvedUrl, windowName, 'noopener');
  }
  return { opened: true, url: resolvedUrl, windowName };
}

/**
 * Performs safe navigation on explicit user interaction:
 * - SEDMS links (`/api/sedms-sso?return=...`) ALWAYS open in a named new tab
 *   (`sedms-<projectId>`, `noopener`) via `openSedmsWorkspaceTab` so METASGW stays open.
 * - SGW same-origin apps (`/?tab=...`, `/?menu=admin`, `bmail://`) navigate in the same window.
 */
export function navigateSafely(
  url: string,
  options?: { openImpl?: WindowOpenLike },
): boolean {
  if (!isSafeNavigationUrl(url)) {
    return false;
  }
  if (isValidSedmsSsoUrl(url)) {
    return openSedmsWorkspaceTab(url, options).opened;
  }
  if (typeof window === 'undefined') {
    return true;
  }
  window.location.assign(url);
  return true;
}

