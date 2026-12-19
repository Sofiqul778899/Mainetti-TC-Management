import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTH_TOKEN_KEY,
  AUTH_USER_KEY,
  clearAuthSession,
  loadAuthSession,
  saveAuthSession,
} from './authSessionStorage';
import type { AuthUser } from './sqlApiClient';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

const sampleUser: AuthUser = {
  id: 'usr_1',
  username: 'admin',
  displayName: 'Admin User',
  role: 'Admin',
  isActive: true,
};

test('saveAuthSession writes to sessionStorage only and purges legacy localStorage', () => {
  const session = createMemoryStorage();
  const local = createMemoryStorage();
  local.setItem(AUTH_TOKEN_KEY, 'legacy-token');
  local.setItem(AUTH_USER_KEY, JSON.stringify(sampleUser));

  saveAuthSession('session-token', sampleUser, { session, local });

  assert.equal(session.getItem(AUTH_TOKEN_KEY), 'session-token');
  assert.deepEqual(JSON.parse(session.getItem(AUTH_USER_KEY) || '{}'), sampleUser);
  assert.equal(local.getItem(AUTH_TOKEN_KEY), null);
  assert.equal(local.getItem(AUTH_USER_KEY), null);
});

test('loadAuthSession restores session from sessionStorage within the same tab', () => {
  const session = createMemoryStorage();
  const local = createMemoryStorage();

  saveAuthSession('tab-token', sampleUser, { session, local });
  const loaded = loadAuthSession({ session, local });

  assert.ok(loaded);
  assert.equal(loaded.token, 'tab-token');
  assert.equal(loaded.user.username, 'admin');
});

test('loadAuthSession returns null for a new tab and ignores/purges legacy localStorage', () => {
  const newTabSession = createMemoryStorage();
  const local = createMemoryStorage();
  local.setItem(AUTH_TOKEN_KEY, 'old-persisted-token');
  local.setItem(AUTH_USER_KEY, JSON.stringify(sampleUser));

  const loaded = loadAuthSession({ session: newTabSession, local });

  assert.equal(loaded, null);
  assert.equal(local.getItem(AUTH_TOKEN_KEY), null);
  assert.equal(local.getItem(AUTH_USER_KEY), null);
});

test('loadAuthSession returns null when stored user JSON is invalid', () => {
  const session = createMemoryStorage();
  const local = createMemoryStorage();
  session.setItem(AUTH_TOKEN_KEY, 'tok');
  session.setItem(AUTH_USER_KEY, '{broken');

  assert.equal(loadAuthSession({ session, local }), null);
});

test('clearAuthSession removes entries from both sessionStorage and localStorage', () => {
  const session = createMemoryStorage();
  const local = createMemoryStorage();
  session.setItem(AUTH_TOKEN_KEY, 'tok');
  session.setItem(AUTH_USER_KEY, JSON.stringify(sampleUser));
  local.setItem(AUTH_TOKEN_KEY, 'old-tok');
  local.setItem(AUTH_USER_KEY, JSON.stringify(sampleUser));

  clearAuthSession({ session, local });

  assert.equal(session.getItem(AUTH_TOKEN_KEY), null);
  assert.equal(session.getItem(AUTH_USER_KEY), null);
  assert.equal(local.getItem(AUTH_TOKEN_KEY), null);
  assert.equal(local.getItem(AUTH_USER_KEY), null);
});
