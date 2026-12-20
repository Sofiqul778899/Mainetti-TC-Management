import crypto from 'node:crypto';
import { promisify } from 'node:util';
import sql from 'mssql';
import {
  UserPermissions,
  buildPermissionsFromModules,
  createFullAccessModules,
  createNoAccessModules,
  sanitizeUserPermissions,
} from '../src/utils/userPermissions.ts';

export type { UserPermissions };

const scryptAsync = promisify(crypto.scrypt);

export type UserRole = 'Admin' | 'Manager' | 'Operator';

export interface PublicAuthUser {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  isActive: boolean;
  permissions: UserPermissions;
  lastLoginAt?: string | null;
  createdAt?: string | null;
}

interface StoredUserRecord extends PublicAuthUser {
  passwordHash: string;
}

export function parsePermissionsJson(raw: unknown): UserPermissions {
  return sanitizeUserPermissions(raw);
}

export interface SessionTokenPayload {
  jti: string;
  sub: string;
  username: string;
  displayName: string;
  role: UserRole;
  iat: number;
  exp: number;
}

// Ephemeral fallback secret generated once per server process if AUTH_SESSION_SECRET is unset
const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');

export function getSessionSecret(): string {
  const fromEnv = process.env.AUTH_SESSION_SECRET?.trim();
  return fromEnv && fromEnv.length >= 16 ? fromEnv : EPHEMERAL_SESSION_SECRET;
}

export function normalizeUsername(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ').toLowerCase() : '';
}

export function getEnvAdminConfig(): {
  configured: boolean;
  username: string;
  displayName: string;
  passcode: string;
} {
  const passcode = process.env.APP_ADMIN_PASSCODE?.trim() || '';
  const rawName = process.env.APP_ADMIN_USERNAME?.trim().replace(/\s+/g, ' ') || '';
  const username = normalizeUsername(rawName || 'admin');
  return {
    configured: passcode.length > 0,
    username,
    displayName: rawName || 'System Administrator',
    passcode,
  };
}

export function validateUsername(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const normalized = normalizeUsername(raw);
  if (normalized.length < 3 || normalized.length > 80) {
    return { ok: false, error: 'Username must be between 3 and 80 characters.' };
  }
  if (!/^[a-z0-9._@+ -]+$/.test(normalized)) {
    return {
      ok: false,
      error: 'Username may only contain letters, numbers, spaces, and . _ @ + -',
    };
  }
  return { ok: true, value: normalized };
}

export function validatePassword(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Password is required.' };
  }
  if (raw.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters long.' };
  }
  if (raw.length > 128) {
    return { ok: false, error: 'Password cannot exceed 128 characters.' };
  }
  return { ok: true, value: raw };
}

export function normalizeRole(raw: unknown): UserRole {
  if (raw === 'Admin' || raw === 'Manager' || raw === 'Operator') return raw;
  return 'Operator';
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!password || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;
  try {
    const expected = Buffer.from(hexDigest, 'hex');
    const actual = (await scryptAsync(password, salt, 64)) as Buffer;
    if (expected.length !== actual.length) return false;
    return crypto.timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

export function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

const revokedTokenIds = new Set<string>();

export function createSessionToken(
  user: Pick<PublicAuthUser, 'id' | 'username' | 'displayName' | 'role'>,
  secret = getSessionSecret(),
  ttlSeconds = 60 * 60 * 12 // 12 hours
): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionTokenPayload = {
    jti: crypto.randomUUID(),
    sub: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    iat: now,
    exp: now + ttlSeconds,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(
  token: string,
  secret = getSessionSecret()
): SessionTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const encodedPayload = token.slice(0, dotIdx);
  const signature = token.slice(dotIdx + 1);
  if (!encodedPayload || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encodedPayload)
    .digest('base64url');

  if (!safeEqualStrings(signature, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as SessionTokenPayload;
    if (!parsed || !parsed.sub || !parsed.username || !parsed.jti) return null;
    if (revokedTokenIds.has(parsed.jti)) return null;
    const now = Math.floor(Date.now() / 1000);
    if (typeof parsed.exp !== 'number' || parsed.exp <= now) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string, secret = getSessionSecret()): void {
  const verified = verifySessionToken(token, secret);
  if (verified?.jti) {
    revokedTokenIds.add(verified.jti);
  }
}

// In-memory store used when SQL Server Express is not configured (e.g., browser preview)
const memoryUsers = new Map<string, StoredUserRecord>();
let setupLockInProgress = false;

function toPublicUser(u: StoredUserRecord): PublicAuthUser {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    role: u.role,
    isActive: u.isActive,
    permissions: u.permissions || { canWrite: true, allowedTabs: [] },
    lastLoginAt: u.lastLoginAt ?? null,
    createdAt: u.createdAt ?? null,
  };
}

export async function getAuthStatus(pool: sql.ConnectionPool | null): Promise<{
  initialized: boolean;
  envConfigured: boolean;
  userCount: number;
  storageMode: 'sql' | 'memory';
}> {
  const envCfg = getEnvAdminConfig();
  if (pool) {
    const res = await pool.request().query('SELECT COUNT(*) AS cnt FROM dbo.app_users');
    const userCount = Number(res.recordset[0]?.cnt || 0);
    return {
      initialized: envCfg.configured || userCount > 0,
      envConfigured: envCfg.configured,
      userCount,
      storageMode: 'sql',
    };
  }
  return {
    initialized: envCfg.configured || memoryUsers.size > 0,
    envConfigured: envCfg.configured,
    userCount: memoryUsers.size,
    storageMode: 'memory',
  };
}

export async function setupInitialAdmin(
  pool: sql.ConnectionPool | null,
  input: { username: unknown; displayName: unknown; password: unknown }
): Promise<{ ok: true; user: PublicAuthUser } | { ok: false; status: number; error: string }> {
  if (setupLockInProgress) {
    return { ok: false, status: 409, error: 'Admin setup is already in progress.' };
  }
  setupLockInProgress = true;
  try {
    const status = await getAuthStatus(pool);
    if (status.initialized) {
      return {
        ok: false,
        status: 409,
        error: 'An administrator account has already been configured.',
      };
    }

    const uCheck = validateUsername(input.username);
    if (!uCheck.ok) return { ok: false, status: 400, error: uCheck.error };

    const pCheck = validatePassword(input.password);
    if (!pCheck.ok) return { ok: false, status: 400, error: pCheck.error };

    const displayName =
      typeof input.displayName === 'string' && input.displayName.trim()
        ? input.displayName.trim().replace(/\s+/g, ' ').slice(0, 80)
        : uCheck.value;

    const passwordHash = await hashPassword(pCheck.value);
    const userId = `usr_${crypto.randomUUID()}`;
    const nowIso = new Date().toISOString();
    const adminPermissions: UserPermissions = { canWrite: true, allowedTabs: [] };
    const permissionsJsonStr = JSON.stringify(adminPermissions);

    if (pool) {
      const tx = new sql.Transaction(pool);
      await tx.begin();
      try {
        const countRes = await new sql.Request(tx).query(
          'SELECT COUNT(*) AS cnt FROM dbo.app_users WITH (UPDLOCK, HOLDLOCK)'
        );
        if (Number(countRes.recordset[0]?.cnt || 0) > 0) {
          await tx.rollback();
          return {
            ok: false,
            status: 409,
            error: 'An administrator account already exists.',
          };
        }

        await new sql.Request(tx)
          .input('id', sql.NVarChar(100), userId)
          .input('username', sql.NVarChar(128), uCheck.value)
          .input('display_name', sql.NVarChar(128), displayName)
          .input('role', sql.NVarChar(32), 'Admin')
          .input('password_hash', sql.NVarChar(512), passwordHash)
          .input('permissions_json', sql.NVarChar(sql.MAX), permissionsJsonStr)
          .query(`
            INSERT INTO dbo.app_users (id, username, display_name, role, password_hash, is_active, permissions_json, last_login_at)
            VALUES (@id, @username, @display_name, @role, @password_hash, 1, @permissions_json, SYSUTCDATETIME())
          `);
        await tx.commit();
      } catch (err) {
        try {
          await tx.rollback();
        } catch {
          // ignore
        }
        throw err;
      }
    } else {
      memoryUsers.set(uCheck.value, {
        id: userId,
        username: uCheck.value,
        displayName,
        role: 'Admin',
        passwordHash,
        isActive: true,
        permissions: adminPermissions,
        createdAt: nowIso,
        lastLoginAt: nowIso,
      });
    }

    return {
      ok: true,
      user: {
        id: userId,
        username: uCheck.value,
        displayName,
        role: 'Admin',
        isActive: true,
        permissions: adminPermissions,
        createdAt: nowIso,
        lastLoginAt: nowIso,
      },
    };
  } finally {
    setupLockInProgress = false;
  }
}

export async function authenticateUser(
  pool: sql.ConnectionPool | null,
  input: { username: unknown; password: unknown }
): Promise<{ ok: true; user: PublicAuthUser } | { ok: false; error: string }> {
  const username = normalizeUsername(input.username);
  const password = typeof input.password === 'string' ? input.password : '';
  if (!username || !password) {
    return { ok: false, error: 'Username and password are required.' };
  }

  // 1. Check APP_ADMIN_PASSCODE override from environment
  const envCfg = getEnvAdminConfig();
  if (
    envCfg.configured &&
    safeEqualStrings(username, envCfg.username) &&
    safeEqualStrings(password, envCfg.passcode)
  ) {
    return {
      ok: true,
      user: {
        id: 'env_admin',
        username: envCfg.username,
        displayName: envCfg.displayName,
        role: 'Admin',
        isActive: true,
        permissions: { canWrite: true, allowedTabs: [] },
        lastLoginAt: new Date().toISOString(),
      },
    };
  }

  // 2. Check SQL Server or Memory store
  if (pool) {
    const res = await pool
      .request()
      .input('username', sql.NVarChar(128), username)
      .query(`
        SELECT id, username, display_name, role, password_hash, is_active, permissions_json, last_login_at, created_at
        FROM dbo.app_users
        WHERE username = @username
      `);

    const row = res.recordset[0];
    if (!row || !row.is_active) {
      return { ok: false, error: 'Invalid username or password.' };
    }

    const valid = await verifyPassword(password, String(row.password_hash || ''));
    if (!valid) {
      return { ok: false, error: 'Invalid username or password.' };
    }

    await pool
      .request()
      .input('id', sql.NVarChar(100), row.id)
      .query('UPDATE dbo.app_users SET last_login_at = SYSUTCDATETIME() WHERE id = @id');

    return {
      ok: true,
      user: {
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        role: normalizeRole(row.role),
        isActive: Boolean(row.is_active),
        permissions: parsePermissionsJson(row.permissions_json),
        lastLoginAt: new Date().toISOString(),
        createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
      },
    };
  }

  const record = memoryUsers.get(username);
  if (!record || !record.isActive) {
    return { ok: false, error: 'Invalid username or password.' };
  }
  const valid = await verifyPassword(password, record.passwordHash);
  if (!valid) {
    return { ok: false, error: 'Invalid username or password.' };
  }
  record.lastLoginAt = new Date().toISOString();
  return { ok: true, user: toPublicUser(record) };
}

export async function listAuthUsers(pool: sql.ConnectionPool | null): Promise<PublicAuthUser[]> {
  if (pool) {
    const res = await pool.request().query(`
      SELECT id, username, display_name, role, is_active, permissions_json, last_login_at, created_at
      FROM dbo.app_users
      ORDER BY created_at ASC
    `);
    return res.recordset.map((r) => ({
      id: r.id,
      username: r.username,
      displayName: r.display_name,
      role: normalizeRole(r.role),
      isActive: Boolean(r.is_active),
      permissions: parsePermissionsJson(r.permissions_json),
      lastLoginAt: r.last_login_at ? new Date(r.last_login_at).toISOString() : null,
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
    }));
  }

  return Array.from(memoryUsers.values()).map(toPublicUser);
}

export async function getAuthUserById(
  pool: sql.ConnectionPool | null,
  userId: string
): Promise<PublicAuthUser | null> {
  if (!userId) return null;
  if (userId === 'env_admin') {
    const envCfg = getEnvAdminConfig();
    if (!envCfg.configured) return null;
    return {
      id: 'env_admin',
      username: envCfg.username,
      displayName: envCfg.displayName,
      role: 'Admin',
      isActive: true,
      permissions: buildPermissionsFromModules(createFullAccessModules()),
    };
  }
  if (pool) {
    const res = await pool
      .request()
      .input('id', sql.NVarChar(100), userId)
      .query(`
        SELECT id, username, display_name, role, is_active, permissions_json, last_login_at, created_at
        FROM dbo.app_users
        WHERE id = @id
      `);
    const r = res.recordset[0];
    if (!r || !r.is_active) return null;
    return {
      id: r.id,
      username: r.username,
      displayName: r.display_name,
      role: normalizeRole(r.role),
      isActive: Boolean(r.is_active),
      permissions: parsePermissionsJson(r.permissions_json),
      lastLoginAt: r.last_login_at ? new Date(r.last_login_at).toISOString() : null,
      createdAt: r.created_at ? new Date(r.created_at).toISOString() : null,
    };
  }
  for (const record of memoryUsers.values()) {
    if (record.id === userId && record.isActive) {
      return toPublicUser(record);
    }
  }
  return null;
}

export async function createAuthUser(
  pool: sql.ConnectionPool | null,
  input: { username: unknown; displayName: unknown; role: unknown; password: unknown; permissions?: unknown }
): Promise<{ ok: true; user: PublicAuthUser } | { ok: false; status: number; error: string }> {
  const uCheck = validateUsername(input.username);
  if (!uCheck.ok) return { ok: false, status: 400, error: uCheck.error };

  const pCheck = validatePassword(input.password);
  if (!pCheck.ok) return { ok: false, status: 400, error: pCheck.error };

  const displayName =
    typeof input.displayName === 'string' && input.displayName.trim()
      ? input.displayName.trim().replace(/\s+/g, ' ').slice(0, 80)
      : uCheck.value;
  const role = normalizeRole(input.role);
  const permissions: UserPermissions =
    role === 'Admin'
      ? buildPermissionsFromModules(createFullAccessModules())
      : input.permissions !== undefined
        ? parsePermissionsJson(input.permissions)
        : buildPermissionsFromModules(createNoAccessModules());
  const permissionsJsonStr = JSON.stringify(permissions);
  const passwordHash = await hashPassword(pCheck.value);
  const userId = `usr_${crypto.randomUUID()}`;
  const nowIso = new Date().toISOString();

  if (pool) {
    const existing = await pool
      .request()
      .input('username', sql.NVarChar(128), uCheck.value)
      .query('SELECT id FROM dbo.app_users WHERE username = @username');
    if (existing.recordset.length > 0) {
      return { ok: false, status: 409, error: 'A user with this username already exists.' };
    }

    await pool
      .request()
      .input('id', sql.NVarChar(100), userId)
      .input('username', sql.NVarChar(128), uCheck.value)
      .input('display_name', sql.NVarChar(128), displayName)
      .input('role', sql.NVarChar(32), role)
      .input('password_hash', sql.NVarChar(512), passwordHash)
      .input('permissions_json', sql.NVarChar(sql.MAX), permissionsJsonStr)
      .query(`
        INSERT INTO dbo.app_users (id, username, display_name, role, password_hash, is_active, permissions_json)
        VALUES (@id, @username, @display_name, @role, @password_hash, 1, @permissions_json)
      `);
  } else {
    if (memoryUsers.has(uCheck.value)) {
      return { ok: false, status: 409, error: 'A user with this username already exists.' };
    }
    memoryUsers.set(uCheck.value, {
      id: userId,
      username: uCheck.value,
      displayName,
      role,
      passwordHash,
      isActive: true,
      permissions,
      createdAt: nowIso,
      lastLoginAt: null,
    });
  }

  return {
    ok: true,
    user: {
      id: userId,
      username: uCheck.value,
      displayName,
      role,
      isActive: true,
      permissions,
      createdAt: nowIso,
      lastLoginAt: null,
    },
  };
}

export async function changeUserPassword(
  pool: sql.ConnectionPool | null,
  input: { username: string; userId: string; currentPassword: unknown; newPassword: unknown }
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (input.userId === 'env_admin') {
    return {
      ok: false,
      status: 400,
      error: 'Environment-configured admin passcode can only be updated in your .env file.',
    };
  }

  const currentPassword = typeof input.currentPassword === 'string' ? input.currentPassword : '';
  if (!currentPassword) {
    return { ok: false, status: 400, error: 'Current password is required.' };
  }

  const pCheck = validatePassword(input.newPassword);
  if (!pCheck.ok) return { ok: false, status: 400, error: pCheck.error };

  const newHash = await hashPassword(pCheck.value);

  if (pool) {
    const res = await pool
      .request()
      .input('id', sql.NVarChar(100), input.userId)
      .query('SELECT id, password_hash FROM dbo.app_users WHERE id = @id');
    const row = res.recordset[0];
    if (!row) {
      return { ok: false, status: 404, error: 'User account not found.' };
    }
    const valid = await verifyPassword(currentPassword, String(row.password_hash || ''));
    if (!valid) {
      return { ok: false, status: 401, error: 'Current password is incorrect.' };
    }
    await pool
      .request()
      .input('id', sql.NVarChar(100), input.userId)
      .input('password_hash', sql.NVarChar(512), newHash)
      .query('UPDATE dbo.app_users SET password_hash = @password_hash WHERE id = @id');
    return { ok: true };
  }

  const record = memoryUsers.get(normalizeUsername(input.username));
  if (!record) {
    return { ok: false, status: 404, error: 'User account not found.' };
  }
  const valid = await verifyPassword(currentPassword, record.passwordHash);
  if (!valid) {
    return { ok: false, status: 401, error: 'Current password is incorrect.' };
  }
  record.passwordHash = newHash;
  return { ok: true };
}

export async function updateAuthUserPermissions(
  pool: sql.ConnectionPool | null,
  targetUserId: string,
  rawPermissions: unknown
): Promise<{ ok: true; user: PublicAuthUser } | { ok: false; status: number; error: string }> {
  if (!targetUserId) {
    return { ok: false, status: 400, error: 'Target user ID is required.' };
  }
  if (targetUserId === 'env_admin') {
    return {
      ok: false,
      status: 400,
      error: 'Administrator accounts always have full access.',
    };
  }

  const sanitized = sanitizeUserPermissions(rawPermissions);

  if (pool) {
    const existingRes = await pool
      .request()
      .input('id', sql.NVarChar(100), targetUserId)
      .query(`
        SELECT id, username, display_name, role, is_active, permissions_json, last_login_at, created_at
        FROM dbo.app_users
        WHERE id = @id
      `);
    const row = existingRes.recordset[0];
    if (!row) {
      return { ok: false, status: 404, error: 'User account not found.' };
    }
    const role = normalizeRole(row.role);
    const finalPermissions =
      role === 'Admin'
        ? buildPermissionsFromModules(createFullAccessModules())
        : sanitized;
    await pool
      .request()
      .input('id', sql.NVarChar(100), targetUserId)
      .input('permissions_json', sql.NVarChar(sql.MAX), JSON.stringify(finalPermissions))
      .query('UPDATE dbo.app_users SET permissions_json = @permissions_json WHERE id = @id');

    return {
      ok: true,
      user: {
        id: row.id,
        username: row.username,
        displayName: row.display_name,
        role,
        isActive: Boolean(row.is_active),
        permissions: finalPermissions,
        lastLoginAt: row.last_login_at ? new Date(row.last_login_at).toISOString() : null,
        createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
      },
    };
  }

  for (const record of memoryUsers.values()) {
    if (record.id === targetUserId) {
      record.permissions =
        record.role === 'Admin'
          ? buildPermissionsFromModules(createFullAccessModules())
          : sanitized;
      return { ok: true, user: toPublicUser(record) };
    }
  }
  return { ok: false, status: 404, error: 'User account not found.' };
}

export async function deleteAuthUser(
  pool: sql.ConnectionPool | null,
  targetUserId: string,
  actingUserId: string
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  if (!targetUserId || targetUserId === actingUserId) {
    return { ok: false, status: 400, error: 'You cannot delete your own active account.' };
  }

  if (pool) {
    const res = await pool
      .request()
      .input('id', sql.NVarChar(100), targetUserId)
      .query('DELETE FROM dbo.app_users WHERE id = @id');
    if ((res.rowsAffected[0] || 0) === 0) {
      return { ok: false, status: 404, error: 'User not found.' };
    }
    return { ok: true };
  }

  for (const [uname, rec] of memoryUsers.entries()) {
    if (rec.id === targetUserId) {
      memoryUsers.delete(uname);
      return { ok: true };
    }
  }
  return { ok: false, status: 404, error: 'User not found.' };
}

export function __resetMemoryUsersForTest(): void {
  memoryUsers.clear();
  revokedTokenIds.clear();
}
