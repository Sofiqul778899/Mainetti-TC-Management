import type { AuthUser } from './sqlApiClient';

export const AUTH_TOKEN_KEY = 'mainetti_auth_token_v1';
export const AUTH_USER_KEY = 'mainetti_auth_user_v1';

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface StorageEnv {
  session?: StorageLike | null;
  local?: StorageLike | null;
}

function getDefaultEnv(): StorageEnv {
  return {
    session: typeof sessionStorage !== 'undefined' ? sessionStorage : null,
    local: typeof localStorage !== 'undefined' ? localStorage : null,
  };
}

/**
 * Remove any legacy auth entries from localStorage so closing a browser tab
 * always ends the session instead of restoring an old token.
 */
function clearLegacyLocalAuth(local?: StorageLike | null): void {
  try {
    local?.removeItem(AUTH_TOKEN_KEY);
    local?.removeItem(AUTH_USER_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadAuthSession(
  env: StorageEnv = getDefaultEnv()
): { token: string; user: AuthUser } | null {
  clearLegacyLocalAuth(env.local);

  try {
    const token = env.session?.getItem(AUTH_TOKEN_KEY);
    const rawUser = env.session?.getItem(AUTH_USER_KEY);
    if (!token || !rawUser) return null;
    const user = JSON.parse(rawUser) as AuthUser;
    if (!user || typeof user !== 'object' || !user.id || !user.username) {
      return null;
    }
    return { token, user };
  } catch {
    return null;
  }
}

export function saveAuthSession(
  token: string,
  user: AuthUser,
  env: StorageEnv = getDefaultEnv()
): void {
  clearLegacyLocalAuth(env.local);
  try {
    env.session?.setItem(AUTH_TOKEN_KEY, token);
    env.session?.setItem(AUTH_USER_KEY, JSON.stringify(user));
  } catch {
    // ignore storage errors
  }
}

export function clearAuthSession(env: StorageEnv = getDefaultEnv()): void {
  clearLegacyLocalAuth(env.local);
  try {
    env.session?.removeItem(AUTH_TOKEN_KEY);
    env.session?.removeItem(AUTH_USER_KEY);
  } catch {
    // ignore storage errors
  }
}
