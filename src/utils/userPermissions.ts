export interface ModulePermission {
  visible?: boolean;
  access: boolean;
  read: boolean;
  write: boolean;
}

export interface UserPermissions {
  canWrite: boolean;
  allowedTabs: string[];
  modules?: Record<string, ModulePermission>;
}

export interface PermissionPageDefinition {
  id: string;
  label: string;
}

export const PERMISSION_PAGES: PermissionPageDefinition[] = [
  { id: 'TC Master', label: 'TC Master' },
  { id: 'Commercial Follow-up', label: 'Commercial Follow-up' },
  { id: 'CS Team Follow-up', label: 'CS Team Follow-up' },
  { id: 'TC Lead Time', label: 'TC Lead Time' },
  { id: 'Executive Summary', label: 'Executive Summary' },
  { id: 'Declaration', label: 'Declaration (90 / 180 Days)' },
  { id: 'Document', label: 'Document' },
  { id: 'Excel Upload', label: 'Excel Import / Upload' },
  { id: 'Commercial Doc Reader', label: 'Commercial Doc Reader' },
  { id: 'Mass Balance', label: 'Mass Balance' },
  { id: 'App Setting', label: 'App Setting' },
  { id: 'Sample Customers', label: 'Sample Delivery: Customers' },
  { id: 'Sample Invoice', label: 'Sample Delivery: Sample Invoice' },
  { id: 'Sample Register', label: 'Sample Delivery: Register' },
];

export const ALWAYS_ALLOWED_TABS = new Set<string>(['Dashboard']);
const VALID_PERMISSION_PAGE_IDS = new Set<string>(PERMISSION_PAGES.map((p) => p.id));

export function normalizePermissionTabId(tabId: string): string {
  return tabId === 'Documents' ? 'Document' : tabId;
}

export function sanitizeModulePermission(raw: unknown): ModulePermission {
  if (!raw || typeof raw !== 'object') {
    return { visible: false, access: false, read: false, write: false };
  }
  const obj = raw as Record<string, unknown>;
  const hasVisibleFlag = typeof obj.visible === 'boolean';
  const visible = hasVisibleFlag ? Boolean(obj.visible) : true;
  const access = Boolean(obj.access);
  const read = Boolean(obj.read);
  const write = Boolean(obj.write);

  // If explicitly hidden, revoke access/read/write
  if (hasVisibleFlag && !visible) {
    return { visible: false, access: false, read: false, write: false };
  }

  // Enforce hierarchy: write => read => access => visible
  if (write) {
    return { visible: true, access: true, read: true, write: true };
  }
  if (!access || !read) {
    return { visible: false, access: false, read: false, write: false };
  }
  return { visible: true, access: true, read: true, write: false };
}

export function applyModulePermissionChange(
  current: ModulePermission,
  field: keyof ModulePermission,
  checked: boolean
): ModulePermission {
  if (field === 'visible') {
    return checked
      ? { visible: true, access: true, read: true, write: current.write }
      : { visible: false, access: false, read: false, write: false };
  }
  if (field === 'access') {
    return checked
      ? { visible: true, access: true, read: true, write: current.write }
      : { visible: false, access: false, read: false, write: false };
  }
  if (field === 'read') {
    return checked
      ? { visible: true, access: true, read: true, write: current.write }
      : { visible: false, access: false, read: false, write: false };
  }
  // field === 'write'
  if (checked) {
    return { visible: true, access: true, read: true, write: true };
  }
  const keepVisible = Boolean(current.access || current.read || current.visible);
  return { visible: keepVisible, access: keepVisible, read: keepVisible, write: false };
}

export function createNoAccessModules(): Record<string, ModulePermission> {
  const modules: Record<string, ModulePermission> = {};
  for (const page of PERMISSION_PAGES) {
    modules[page.id] = { visible: false, access: false, read: false, write: false };
  }
  return modules;
}

export function createReadOnlyModules(): Record<string, ModulePermission> {
  const modules: Record<string, ModulePermission> = {};
  for (const page of PERMISSION_PAGES) {
    modules[page.id] = { visible: true, access: true, read: true, write: false };
  }
  return modules;
}

export function createFullAccessModules(): Record<string, ModulePermission> {
  const modules: Record<string, ModulePermission> = {};
  for (const page of PERMISSION_PAGES) {
    modules[page.id] = { visible: true, access: true, read: true, write: true };
  }
  return modules;
}

export function buildPermissionsFromModules(modules: Record<string, ModulePermission>): UserPermissions {
  const normalizedModules: Record<string, ModulePermission> = {};
  const allowedTabs: string[] = [];
  let canWrite = false;

  for (const page of PERMISSION_PAGES) {
    const clean = sanitizeModulePermission(modules[page.id]);
    normalizedModules[page.id] = clean;
    if (clean.access && clean.read) {
      allowedTabs.push(page.id);
    }
    if (clean.write) {
      canWrite = true;
    }
  }

  return {
    canWrite,
    allowedTabs,
    modules: normalizedModules,
  };
}

export function resolveUserModuleMap(
  permissions: UserPermissions | undefined | null,
  role: 'Admin' | 'Manager' | 'Operator'
): Record<string, ModulePermission> {
  if (role === 'Admin') {
    return createFullAccessModules();
  }

  if (permissions?.modules && typeof permissions.modules === 'object') {
    const resolved: Record<string, ModulePermission> = {};
    for (const page of PERMISSION_PAGES) {
      resolved[page.id] = sanitizeModulePermission(permissions.modules[page.id]);
    }
    return resolved;
  }

  // Legacy fallback for user records without granular `modules`
  const canWrite = permissions?.canWrite !== false;
  const legacyAllowed = Array.isArray(permissions?.allowedTabs)
    ? new Set(permissions.allowedTabs.map(normalizePermissionTabId))
    : new Set<string>();
  const hasExplicitTabs = legacyAllowed.size > 0;

  const resolved: Record<string, ModulePermission> = {};
  for (const page of PERMISSION_PAGES) {
    const allow = !hasExplicitTabs || legacyAllowed.has(page.id);
    resolved[page.id] = allow
      ? { visible: true, access: true, read: true, write: canWrite }
      : { visible: false, access: false, read: false, write: false };
  }
  return resolved;
}

export function sanitizeUserPermissions(raw: unknown): UserPermissions {
  let parsedObj: Record<string, unknown> | null = null;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        parsedObj = parsed as Record<string, unknown>;
      }
    } catch {
      parsedObj = null;
    }
  } else if (raw && typeof raw === 'object') {
    parsedObj = raw as Record<string, unknown>;
  }

  if (!parsedObj) {
    return buildPermissionsFromModules(createFullAccessModules());
  }

  if (parsedObj.modules && typeof parsedObj.modules === 'object') {
    const rawModules = parsedObj.modules as Record<string, unknown>;
    const normalized: Record<string, ModulePermission> = {};
    for (const page of PERMISSION_PAGES) {
      normalized[page.id] = sanitizeModulePermission(rawModules[page.id]);
    }
    return buildPermissionsFromModules(normalized);
  }

  const canWrite = parsedObj.canWrite !== false;
  const allowedTabs = Array.isArray(parsedObj.allowedTabs)
    ? Array.from(
        new Set(
          parsedObj.allowedTabs
            .filter((t): t is string => typeof t === 'string')
            .map(normalizePermissionTabId)
            .filter((id) => VALID_PERMISSION_PAGE_IDS.has(id))
        )
      )
    : [];

  return { canWrite, allowedTabs };
}

export function canUserAccessTab(
  user: { role: 'Admin' | 'Manager' | 'Operator'; permissions?: UserPermissions | null } | null | undefined,
  tabId: string
): boolean {
  if (!user) return false;
  if (user.role === 'Admin') return true;
  const normalized = normalizePermissionTabId(tabId);
  if (normalized === 'Sample Invoice Print') {
    return canUserAccessTab(user, 'Sample Invoice') || canUserAccessTab(user, 'Sample Register');
  }
  if (ALWAYS_ALLOWED_TABS.has(normalized)) return true;
  if (!VALID_PERMISSION_PAGE_IDS.has(normalized)) return true;

  const moduleMap = resolveUserModuleMap(user.permissions, user.role);
  const perm = moduleMap[normalized];
  return Boolean(perm?.visible !== false && perm?.access && perm?.read);
}

export function canUserWriteTab(
  user: { role: 'Admin' | 'Manager' | 'Operator'; permissions?: UserPermissions | null } | null | undefined,
  tabId: string
): boolean {
  if (!user) return false;
  if (user.role === 'Admin') return true;
  const normalized = normalizePermissionTabId(tabId);
  if (normalized === 'Sample Invoice Print') {
    return canUserWriteTab(user, 'Sample Invoice') || canUserWriteTab(user, 'Sample Register');
  }
  if (!VALID_PERMISSION_PAGE_IDS.has(normalized)) {
    return user.permissions?.canWrite !== false;
  }
  const moduleMap = resolveUserModuleMap(user.permissions, user.role);
  const perm = moduleMap[normalized];
  return Boolean(perm?.visible !== false && perm?.access && perm?.read && perm?.write);
}

export function getModulePermissionStatus(perm: ModulePermission): 'read_write' | 'read_only' | 'no_access' {
  if (perm.visible === false || !perm.access || !perm.read) return 'no_access';
  return perm.write ? 'read_write' : 'read_only';
}

export function summarizeUserPermissions(
  user: { role: 'Admin' | 'Manager' | 'Operator'; permissions?: UserPermissions | null }
): string {
  if (user.role === 'Admin') return 'Full Access';
  const map = resolveUserModuleMap(user.permissions, user.role);
  let readCount = 0;
  let writeCount = 0;
  for (const page of PERMISSION_PAGES) {
    const p = map[page.id];
    if (p.access && p.read) {
      readCount++;
      if (p.write) writeCount++;
    }
  }
  if (readCount === 0) return 'No Pages Assigned';
  if (readCount === PERMISSION_PAGES.length && writeCount === PERMISSION_PAGES.length) {
    return 'All Pages · Read-Write';
  }
  if (readCount === PERMISSION_PAGES.length && writeCount === 0) {
    return 'All Pages · Read-Only';
  }
  if (writeCount === 0) return `${readCount} Pages · Read-Only`;
  if (writeCount === readCount) return `${readCount} Pages · Read-Write`;
  return `${readCount} Pages · ${writeCount} Write`;
}
