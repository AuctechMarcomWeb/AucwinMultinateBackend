/**
 * ensureOwner — no-op in multi-tenant mode.
 * Owner account is created via POST /api/platform/companies.
 * Each workspace's super_admin is the owner of that workspace.
 */
export async function ensureOwner() {
  // In multi-tenant mode, there is no single "owner" in the main DB.
  // The first company + super_admin is created through the platform API.
  return null;
}
