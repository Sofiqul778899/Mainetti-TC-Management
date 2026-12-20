import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PERMISSION_PAGES,
  applyModulePermissionChange,
  buildPermissionsFromModules,
  canUserAccessTab,
  canUserWriteTab,
  createFullAccessModules,
  createNoAccessModules,
  createReadOnlyModules,
  resolveUserModuleMap,
  sanitizeUserPermissions,
  summarizeUserPermissions,
} from './userPermissions.ts';

describe('userPermissions', () => {
  it('enforces access/read/write hierarchy on checkbox toggles', () => {
    const initial = { access: false, read: false, write: false };
    const withWrite = applyModulePermissionChange(initial, 'write', true);
    assert.deepEqual(withWrite, { access: true, read: true, write: true });

    const withoutWrite = applyModulePermissionChange(withWrite, 'write', false);
    assert.deepEqual(withoutWrite, { access: true, read: true, write: false });

    const withoutRead = applyModulePermissionChange(withWrite, 'read', false);
    assert.deepEqual(withoutRead, { access: false, read: false, write: false });

    const withAccess = applyModulePermissionChange(initial, 'access', true);
    assert.deepEqual(withAccess, { access: true, read: true, write: false });

    const withoutAccess = applyModulePermissionChange(withWrite, 'access', false);
    assert.deepEqual(withoutAccess, { access: false, read: false, write: false });
  });

  it('distinguishes explicit no-access from legacy empty allowedTabs', () => {
    const noAccess = buildPermissionsFromModules(createNoAccessModules());
    assert.equal(noAccess.canWrite, false);
    assert.deepEqual(noAccess.allowedTabs, []);
    assert.equal(
      canUserAccessTab({ role: 'Operator', permissions: noAccess }, 'Commercial Follow-up'),
      false
    );
    assert.equal(
      canUserAccessTab({ role: 'Operator', permissions: noAccess }, 'TC Master'),
      false
    );
    assert.equal(
      canUserAccessTab({ role: 'Operator', permissions: noAccess }, 'Dashboard'),
      true
    );
    assert.equal(
      canUserAccessTab({ role: 'Operator', permissions: noAccess }, 'App Setting'),
      true
    );

    const legacy = sanitizeUserPermissions({ canWrite: true, allowedTabs: [] });
    assert.equal(legacy.modules, undefined);
    assert.equal(
      canUserAccessTab({ role: 'Operator', permissions: legacy }, 'Commercial Follow-up'),
      true
    );
  });

  it('supports mixed per-page access, read-only, and write permissions', () => {
    const modules = createNoAccessModules();
    modules['TC Master'] = { access: true, read: true, write: false };
    modules['Commercial Follow-up'] = { access: true, read: true, write: true };
    const perms = buildPermissionsFromModules(modules);

    assert.equal(perms.canWrite, true);
    assert.deepEqual(perms.allowedTabs, ['TC Master', 'Commercial Follow-up']);

    const operator = { role: 'Operator' as const, permissions: perms };
    assert.equal(canUserAccessTab(operator, 'TC Master'), true);
    assert.equal(canUserWriteTab(operator, 'TC Master'), false);
    assert.equal(canUserAccessTab(operator, 'Commercial Follow-up'), true);
    assert.equal(canUserWriteTab(operator, 'Commercial Follow-up'), true);
    assert.equal(canUserAccessTab(operator, 'Mass Balance'), false);
    assert.equal(summarizeUserPermissions(operator), '2 Pages · 1 Write');
  });

  it('keeps Admin users with full access regardless of stored module map', () => {
    const noAccess = buildPermissionsFromModules(createNoAccessModules());
    const admin = { role: 'Admin' as const, permissions: noAccess };
    for (const page of PERMISSION_PAGES) {
      assert.equal(canUserAccessTab(admin, page.id), true);
      assert.equal(canUserWriteTab(admin, page.id), true);
    }
    assert.equal(summarizeUserPermissions(admin), 'Full Access');
  });

  it('handles preset builders and Document alias cleanly', () => {
    const ro = buildPermissionsFromModules(createReadOnlyModules());
    assert.equal(ro.canWrite, false);
    assert.equal(ro.allowedTabs.length, PERMISSION_PAGES.length);
    assert.equal(canUserAccessTab({ role: 'Manager', permissions: ro }, 'Documents'), true);
    assert.equal(canUserWriteTab({ role: 'Manager', permissions: ro }, 'Documents'), false);

    const full = buildPermissionsFromModules(createFullAccessModules());
    assert.equal(full.canWrite, true);
    assert.deepEqual(resolveUserModuleMap(full, 'Operator')['Document'], {
      access: true,
      read: true,
      write: true,
    });
  });
});
