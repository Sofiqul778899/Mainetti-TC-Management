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
  it('enforces visible/access/read/write hierarchy on checkbox and toggle changes', () => {
    const initial = { visible: false, access: false, read: false, write: false };
    const shown = applyModulePermissionChange(initial, 'visible', true);
    assert.deepEqual(shown, { visible: true, access: true, read: true, write: false });

    const withWrite = applyModulePermissionChange(initial, 'write', true);
    assert.deepEqual(withWrite, { visible: true, access: true, read: true, write: true });

    const hiddenFromWrite = applyModulePermissionChange(withWrite, 'visible', false);
    assert.deepEqual(hiddenFromWrite, { visible: false, access: false, read: false, write: false });

    const withoutWrite = applyModulePermissionChange(withWrite, 'write', false);
    assert.deepEqual(withoutWrite, { visible: true, access: true, read: true, write: false });

    const withoutRead = applyModulePermissionChange(withWrite, 'read', false);
    assert.deepEqual(withoutRead, { visible: false, access: false, read: false, write: false });

    const withAccess = applyModulePermissionChange(initial, 'access', true);
    assert.deepEqual(withAccess, { visible: true, access: true, read: true, write: false });

    const withoutAccess = applyModulePermissionChange(withWrite, 'access', false);
    assert.deepEqual(withoutAccess, { visible: false, access: false, read: false, write: false });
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
      false
    );

    const legacy = sanitizeUserPermissions({ canWrite: true, allowedTabs: [] });
    assert.equal(legacy.modules, undefined);
    assert.equal(
      canUserAccessTab({ role: 'Operator', permissions: legacy }, 'Commercial Follow-up'),
      true
    );
  });

  it('supports mixed per-page visible/hide, read-only, and write permissions', () => {
    const modules = createNoAccessModules();
    modules['TC Master'] = { visible: true, access: true, read: true, write: false };
    modules['Commercial Follow-up'] = { visible: true, access: true, read: true, write: true };
    modules['Mass Balance'] = { visible: false, access: true, read: true, write: true };
    const perms = buildPermissionsFromModules(modules);

    assert.equal(perms.canWrite, true);
    assert.deepEqual(perms.allowedTabs, ['TC Master', 'Commercial Follow-up']);

    const operator = { role: 'Operator' as const, permissions: perms };
    assert.equal(canUserAccessTab(operator, 'TC Master'), true);
    assert.equal(canUserWriteTab(operator, 'TC Master'), false);
    assert.equal(canUserAccessTab(operator, 'Commercial Follow-up'), true);
    assert.equal(canUserWriteTab(operator, 'Commercial Follow-up'), true);
    assert.equal(canUserAccessTab(operator, 'Mass Balance'), false);
    assert.equal(canUserWriteTab(operator, 'Mass Balance'), false);
    assert.equal(canUserAccessTab(operator, 'App Setting'), false);
    assert.equal(summarizeUserPermissions(operator), '2 Pages · 1 Write');

    modules['App Setting'] = { visible: true, access: true, read: true, write: false };
    const withSettings = buildPermissionsFromModules(modules);
    assert.equal(canUserAccessTab({ role: 'Operator', permissions: withSettings }, 'App Setting'), true);
    assert.equal(canUserWriteTab({ role: 'Operator', permissions: withSettings }, 'App Setting'), false);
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
      visible: true,
      access: true,
      read: true,
      write: true,
    });
  });

  it('derives Sample Invoice Print access from Sample Invoice or Sample Register permissions', () => {
    const noAccess = buildPermissionsFromModules(createNoAccessModules());
    assert.equal(canUserAccessTab({ role: 'Operator', permissions: noAccess }, 'Sample Invoice Print'), false);

    const invoiceOnly = createNoAccessModules();
    invoiceOnly['Sample Invoice'] = { visible: true, access: true, read: true, write: false };
    const invoiceOnlyUser = { role: 'Operator' as const, permissions: buildPermissionsFromModules(invoiceOnly) };
    assert.equal(canUserAccessTab(invoiceOnlyUser, 'Sample Invoice Print'), true);
    assert.equal(canUserWriteTab(invoiceOnlyUser, 'Sample Invoice Print'), false);

    const registerWrite = createNoAccessModules();
    registerWrite['Sample Register'] = { visible: true, access: true, read: true, write: true };
    const registerUser = { role: 'Operator' as const, permissions: buildPermissionsFromModules(registerWrite) };
    assert.equal(canUserAccessTab(registerUser, 'Sample Invoice Print'), true);
    assert.equal(canUserWriteTab(registerUser, 'Sample Invoice Print'), true);
  });
});
