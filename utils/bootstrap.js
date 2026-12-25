/**
 * Bootstrap helpers — multi-tenant startup tasks.
 * These run once at server start against the MAIN DB (Workspace registry).
 * Per-workspace seeding is done inside platform.controller when a company is created.
 */
import Workspace from '../models/schemas/Workspace.js';

/** No-op in multi-tenant mode — each workspace has its own DB from creation. */
export async function ensureWorkspacesMigrated() {
  return null;
}

/** No-op — legacy single-DB indexes don't apply in multi-tenant mode. */
export async function fixLegacyIndexes() {
  return null;
}

/** No-op — hierarchy is seeded per-workspace when users are created. */
export async function ensureHierarchySeeded() {
  return null;
}
