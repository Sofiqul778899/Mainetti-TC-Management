import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  verifyPassword,
  createSessionToken,
  verifySessionToken,
  revokeSessionToken,
  validateUsername,
  validatePassword,
  setupInitialAdmin,
  authenticateUser,
  createAuthUser,
  __resetMemoryUsersForTest,
} from './auth';

test('hashPassword and verifyPassword securely validate credentials', async () => {
  const hash = await hashPassword('Mainetti@2026');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(await verifyPassword('Mainetti@2026', hash), true);
  assert.equal(await verifyPassword('WrongPass123', hash), false);
  assert.equal(await verifyPassword('Mainetti@2026', 'invalid-hash'), false);
});

test('createSessionToken, verifySessionToken, and revokeSessionToken work reliably', () => {
  const secret = 'test-signing-secret-with-enough-length';
  const token = createSessionToken(
    { id: 'u1', username: 'admin', displayName: 'Admin', role: 'Admin' },
    secret,
    3600
  );

  const verified = verifySessionToken(token, secret);
  assert.ok(verified);
  assert.equal(verified?.username, 'admin');
  assert.equal(verified?.role, 'Admin');

  // Tampered token fails
  assert.equal(verifySessionToken(`${token}x`, secret), null);

  // Revoked token fails
  revokeSessionToken(token, secret);
  assert.equal(verifySessionToken(token, secret), null);
});

test('validateUsername and validatePassword enforce safe boundaries', () => {
  assert.equal(validateUsername('ab').ok, false);
  assert.equal(validateUsername('bad!user').ok, false);
  assert.equal(validateUsername('  Admin.Ops  ').ok, true);
  assert.deepEqual(validateUsername('  Sofiqul   Islam  '), {
    ok: true,
    value: 'sofiqul islam',
  });

  assert.equal(validatePassword('12345').ok, false);
  assert.equal(validatePassword('123456').ok, true);
  assert.equal(validatePassword('StrongPass123').ok, true);
});

test('first-run setupInitialAdmin locks after claiming and authenticates created users', async () => {
  __resetMemoryUsersForTest();
  delete process.env.APP_ADMIN_PASSCODE;
  delete process.env.APP_ADMIN_USERNAME;

  const first = await setupInitialAdmin(null, {
    username: 'Sofiqul Islam',
    displayName: 'Sofiqul Islam',
    password: '123456',
  });
  assert.equal(first.ok, true);
  if (first.ok) {
    assert.equal(first.user.username, 'sofiqul islam');
    assert.equal(first.user.displayName, 'Sofiqul Islam');
    assert.equal(first.user.role, 'Admin');
  }

  // Second setup attempt must be rejected
  const second = await setupInitialAdmin(null, {
    username: 'attacker',
    displayName: 'Attacker',
    password: 'Password123!',
  });
  assert.equal(second.ok, false);
  if (!second.ok) {
    assert.equal(second.status, 409);
  }

  // Authenticate created admin regardless of letter case or extra whitespace
  const loginOk = await authenticateUser(null, {
    username: 'Sofiqul Islam',
    password: '123456',
  });
  assert.equal(loginOk.ok, true);

  const loginBad = await authenticateUser(null, {
    username: 'Sofiqul Islam',
    password: 'WrongPassword',
  });
  assert.equal(loginBad.ok, false);

  // Create team operator user
  const op = await createAuthUser(null, {
    username: 'cs.team',
    displayName: 'CS Team Lead',
    role: 'Operator',
    password: 'CsPassword123',
  });
  assert.equal(op.ok, true);
});

test('env admin credentials support spaced usernames and preserve display name', async () => {
  __resetMemoryUsersForTest();
  process.env.APP_ADMIN_USERNAME = 'Sofiqul Islam';
  process.env.APP_ADMIN_PASSCODE = 'test-pass-123';
  try {
    const res = await authenticateUser(null, {
      username: 'sofiqul islam',
      password: 'test-pass-123',
    });
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.user.displayName, 'Sofiqul Islam');
      assert.equal(res.user.role, 'Admin');
    }
  } finally {
    delete process.env.APP_ADMIN_USERNAME;
    delete process.env.APP_ADMIN_PASSCODE;
  }
});

