import type { PIData, UploadedFileInfo } from '../types/tc';
import type { PurchaseTCBatch, MassBalanceLedgerEntry } from '../components/MassBalancePage';
import {
  GlobalTableLayouts,
  TableColumnLayout,
  TableLayoutKey,
  normalizeAllTableLayouts,
} from './tableColumnLayouts';
import type { UserPermissions } from './userPermissions';

// In-memory Bearer token held strictly in JS runtime memory (never stored in localStorage/sessionStorage)
let inMemoryAuthToken: string | null = null;

export function setApiAuthToken(token: string | null): void {
  inMemoryAuthToken = token && token.trim() ? token.trim() : null;
}

export function getApiAuthToken(): string | null {
  return inMemoryAuthToken;
}

function buildAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  if (inMemoryAuthToken) {
    headers['Authorization'] = `Bearer ${inMemoryAuthToken}`;
  }
  return headers;
}

export interface AuthUser {
  id: string;
  username: string;
  displayName: string;
  role: 'Admin' | 'Manager' | 'Operator';
  isActive: boolean;
  permissions?: UserPermissions;
  lastLoginAt?: string | null;
  createdAt?: string | null;
}

export interface AuthStatusInfo {
  initialized: boolean;
  envConfigured: boolean;
  userCount: number;
  storageMode: 'sql' | 'memory';
}

export async function fetchAuthStatus(): Promise<AuthStatusInfo | null> {
  try {
    const res = await fetch('/api/auth/status');
    if (!res.ok) return null;
    const json = await res.json();
    if (!json.ok) return null;
    return {
      initialized: Boolean(json.initialized),
      envConfigured: Boolean(json.envConfigured),
      userCount: Number(json.userCount || 0),
      storageMode: json.storageMode === 'sql' ? 'sql' : 'memory',
    };
  } catch {
    return null;
  }
}

export async function setupInitialAdminApi(input: {
  username: string;
  displayName: string;
  password: string;
}): Promise<{ ok: true; token: string; user: AuthUser } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/auth/setup-admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return { ok: false, error: json.error || 'Failed to create administrator account.' };
    }
    setApiAuthToken(json.token);
    return { ok: true, token: json.token, user: json.user };
  } catch {
    return { ok: false, error: 'Network error while connecting to server.' };
  }
}

export async function loginWithCredentialsApi(input: {
  username: string;
  password: string;
}): Promise<{ ok: true; token: string; user: AuthUser } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return { ok: false, error: json.error || 'Invalid username or password.' };
    }
    setApiAuthToken(json.token);
    return { ok: true, token: json.token, user: json.user };
  } catch {
    return { ok: false, error: 'Network error while signing in.' };
  }
}

export async function logoutSessionApi(): Promise<void> {
  try {
    if (inMemoryAuthToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: buildAuthHeaders(),
      });
    }
  } catch {
    // ignore network errors on logout
  } finally {
    setApiAuthToken(null);
  }
}

export async function verifySessionApi(): Promise<{
  ok: boolean;
  user?: AuthUser;
  status?: number;
}> {
  if (!inMemoryAuthToken) {
    return { ok: false, status: 401 };
  }
  try {
    const res = await fetch('/api/auth/me', {
      headers: buildAuthHeaders(),
    });
    if (!res.ok) {
      return { ok: false, status: res.status };
    }
    const json = await res.json();
    if (!json.ok || !json.user) {
      return { ok: false, status: res.status };
    }
    return { ok: true, user: json.user as AuthUser, status: res.status };
  } catch {
    return { ok: false };
  }
}

export async function changeMyPasswordApi(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(input),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return { ok: false, error: json.error || 'Could not update password.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Network error while updating password.' };
  }
}

export async function fetchAuthUsersApi(): Promise<{ ok: true; users: AuthUser[] } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/auth/users', { headers: buildAuthHeaders() });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return { ok: false, error: json.error || 'Failed to load user list.' };
    }
    return { ok: true, users: Array.isArray(json.users) ? json.users : [] };
  } catch {
    return { ok: false, error: 'Network error while loading users.' };
  }
}

export async function createAuthUserApi(input: {
  username: string;
  displayName: string;
  role: 'Admin' | 'Manager' | 'Operator';
  password: string;
  permissions?: UserPermissions;
}): Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/auth/users', {
      method: 'POST',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(input),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return { ok: false, error: json.error || 'Failed to create user.' };
    }
    return { ok: true, user: json.user };
  } catch {
    return { ok: false, error: 'Network error while creating user.' };
  }
}

export async function updateAuthUserPermissionsApi(
  userId: string,
  permissions: UserPermissions
): Promise<{ ok: true; user: AuthUser } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/auth/users/${encodeURIComponent(userId)}/permissions`, {
      method: 'PUT',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ permissions }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return { ok: false, error: json.error || 'Failed to save user permissions.' };
    }
    return { ok: true, user: json.user };
  } catch {
    return { ok: false, error: 'Network error while saving user permissions.' };
  }
}

export async function deleteAuthUserApi(
  userId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const res = await fetch(`/api/auth/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: buildAuthHeaders(),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      return { ok: false, error: json.error || 'Failed to delete user.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Network error while deleting user.' };
  }
}

export interface SqlHealthStatus {
  configured: boolean;
  connected: boolean;
  server: string | null;
  instanceName: string | null;
  database: string | null;
  schemaReady: boolean;
  message: string;
}

export async function fetchSqlHealth(): Promise<SqlHealthStatus | null> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return null;
    const json = await res.json();
    return {
      configured: Boolean(json.configured),
      connected: Boolean(json.connected),
      server: json.server ?? null,
      instanceName: json.instanceName ?? null,
      database: json.database ?? null,
      schemaReady: Boolean(json.schemaReady),
      message: json.message || '',
    };
  } catch {
    return null;
  }
}

export async function initSqlConnection(): Promise<SqlHealthStatus | null> {
  try {
    const res = await fetch('/api/db/init', {
      method: 'POST',
      headers: buildAuthHeaders(),
    });
    const json = await res.json();
    return {
      configured: Boolean(json.configured),
      connected: Boolean(json.connected),
      server: json.server ?? null,
      instanceName: json.instanceName ?? null,
      database: json.database ?? null,
      schemaReady: Boolean(json.schemaReady),
      message: json.message || '',
    };
  } catch {
    return null;
  }
}

export async function fetchPisFromSql(): Promise<{
  ok: boolean;
  data: PIData[];
  fileInfo: UploadedFileInfo | null;
} | null> {
  try {
    const res = await fetch('/api/pis', { headers: buildAuthHeaders() });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json.ok) return null;
    return {
      ok: true,
      data: Array.isArray(json.data) ? json.data : [],
      fileInfo: json.fileInfo ?? null,
    };
  } catch {
    return null;
  }
}

export interface ReplaceAllSqlResult {
  ok: boolean;
  count?: number;
  error?: string;
  status?: number;
}

export async function replaceAllPisInSqlDetailed(
  data: PIData[],
  fileInfo: UploadedFileInfo | null
): Promise<ReplaceAllSqlResult> {
  try {
    const res = await fetch('/api/pis/replace-all', {
      method: 'PUT',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ data, fileInfo }),
    });
    let json: Record<string, any> = {};
    try {
      json = await res.json();
    } catch {
      json = {};
    }
    if (!res.ok || !json.ok) {
      const errMsg =
        res.status === 401
          ? 'Session expired (401). Please sign out and sign in again so SQL Server can save.'
          : json.error || `SQL Server returned HTTP ${res.status}.`;
      return { ok: false, error: errMsg, status: res.status };
    }
    return {
      ok: true,
      count: typeof json.count === 'number' ? json.count : data.length,
      status: res.status,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error while saving to SQL Server.',
    };
  }
}

export async function replaceAllPisInSql(
  data: PIData[],
  fileInfo: UploadedFileInfo | null
): Promise<boolean> {
  const result = await replaceAllPisInSqlDetailed(data, fileInfo);
  return result.ok;
}

export async function updateSinglePiInSql(pi: PIData): Promise<boolean> {
  try {
    const res = await fetch(`/api/pis/${encodeURIComponent(pi.id)}`, {
      method: 'PUT',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(pi),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function batchUpdatePisInSql(items: PIData[]): Promise<boolean> {
  if (items.length === 0) return true;
  try {
    const res = await fetch('/api/pis/batch', {
      method: 'PATCH',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ items }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function clearPisInSql(): Promise<boolean> {
  try {
    const res = await fetch('/api/pis', {
      method: 'DELETE',
      headers: buildAuthHeaders(),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchMassBalanceFromSql(): Promise<{
  purchases: PurchaseTCBatch[];
  ledger: MassBalanceLedgerEntry[];
  lossRate: number | null;
} | null> {
  try {
    const res = await fetch('/api/mass-balance', { headers: buildAuthHeaders() });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json.ok) return null;
    return {
      purchases: Array.isArray(json.purchases) ? json.purchases : [],
      ledger: Array.isArray(json.ledger) ? json.ledger : [],
      lossRate: typeof json.lossRate === 'number' ? json.lossRate : null,
    };
  } catch {
    return null;
  }
}

export async function saveMassBalanceToSql(
  purchases: PurchaseTCBatch[],
  ledger: MassBalanceLedgerEntry[],
  lossRate: number
): Promise<boolean> {
  try {
    const res = await fetch('/api/mass-balance', {
      method: 'PUT',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ purchases, ledger, lossRate }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchAppSettingsFromSql(): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch('/api/settings/app_control_settings', {
      headers: buildAuthHeaders(),
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json.ok || !json.value || typeof json.value !== 'object') return null;
    return json.value as Record<string, unknown>;
  } catch {
    return null;
  }
}

export async function saveAppSettingsToSql(
  settings: Record<string, unknown>
): Promise<boolean> {
  try {
    const res = await fetch('/api/settings/app_control_settings', {
      method: 'PUT',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ value: settings }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchTableLayoutsFromServer(): Promise<GlobalTableLayouts | null> {
  try {
    const res = await fetch('/api/table-layouts', {
      headers: buildAuthHeaders(),
    });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json.ok || !json.layouts || typeof json.layouts !== 'object') return null;
    return normalizeAllTableLayouts(json.layouts);
  } catch {
    return null;
  }
}

export async function saveTableLayoutToServer(
  tableKey: TableLayoutKey,
  layout: TableColumnLayout
): Promise<{ ok: boolean; layouts?: GlobalTableLayouts; error?: string }> {
  try {
    const res = await fetch('/api/table-layouts', {
      method: 'PUT',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ tableKey, layout }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) {
      return { ok: false, error: json.error || 'Failed to save table layout.' };
    }
    return {
      ok: true,
      layouts: json.layouts ? normalizeAllTableLayouts(json.layouts) : undefined,
    };
  } catch {
    return { ok: false, error: 'Network error while saving table layout.' };
  }
}

export async function saveAllTableLayoutsToServer(
  layouts: GlobalTableLayouts
): Promise<{ ok: boolean; layouts?: GlobalTableLayouts; error?: string }> {
  try {
    const res = await fetch('/api/table-layouts', {
      method: 'PUT',
      headers: buildAuthHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ layouts }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) {
      return { ok: false, error: json.error || 'Failed to sync table layouts.' };
    }
    return {
      ok: true,
      layouts: json.layouts ? normalizeAllTableLayouts(json.layouts) : undefined,
    };
  } catch {
    return { ok: false, error: 'Network error while syncing table layouts.' };
  }
}

export async function resetTableLayoutsOnServer(): Promise<boolean> {
  try {
    const res = await fetch('/api/table-layouts', {
      method: 'DELETE',
      headers: buildAuthHeaders(),
    });
    return res.ok;
  } catch {
    return false;
  }
}
