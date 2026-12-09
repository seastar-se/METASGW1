/**
 * SGW role classification helper for admin-only UI entry points.
 *
 * NOTE: Hiding admin UI entry points in the client is a UX convenience only;
 * actual access control and authorization are always enforced by the SGW server.
 *
 * SGW roles: admin / manager / user / partner / guest (owner is admin-equivalent).
 * External / vendor roles are never treated as administrators.
 */
const SGW_ADMIN_ROLES = new Set<string>([
  'admin',
  'manager',
  'owner',
  'super',
  'superadmin',
]);

export function isSgwAdminRole(role: unknown): boolean {
  if (typeof role !== 'string') return false;
  const normalized = role.trim().toLowerCase();
  return normalized.length > 0 && SGW_ADMIN_ROLES.has(normalized);
}
