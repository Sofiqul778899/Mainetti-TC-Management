export interface AppRouteDefinition {
  tabId: string;
  path: string;
  label: string;
  aliases?: string[];
}

export const APP_TITLE_SUFFIX = 'Mainetti TC Management Console';

export const APP_ROUTES: AppRouteDefinition[] = [
  {
    tabId: 'Dashboard',
    path: '/dashboard',
    label: 'Dashboard',
  },
  {
    tabId: 'TC Master',
    path: '/tc-master',
    label: 'TC Master',
  },
  {
    tabId: 'Commercial Follow-up',
    path: '/commercial-follow-up',
    label: 'Commercial Follow-up',
  },
  {
    tabId: 'CS Team Follow-up',
    path: '/cs-team-follow-up',
    label: 'CS Team Follow-up',
  },
  {
    tabId: 'TC Lead Time',
    path: '/tc-lead-time',
    label: 'TC Lead Time',
  },
  {
    tabId: 'Executive Summary',
    path: '/executive-summary',
    label: 'Executive Summary',
  },
  {
    tabId: 'Declaration',
    path: '/declaration',
    label: 'Declaration (90 / 180 Days)',
    aliases: ['/declaration-90-180-days'],
  },
  {
    tabId: 'Document',
    path: '/document',
    label: 'Document',
    aliases: ['/documents'],
  },
  {
    tabId: 'Excel Upload',
    path: '/excel-upload',
    label: 'Excel Import / Upload',
    aliases: ['/excel-import', '/excel-import-upload'],
  },
  {
    tabId: 'Commercial Doc Reader',
    path: '/commercial-doc-reader',
    label: 'Commercial Doc Reader',
  },
  {
    tabId: 'Mass Balance',
    path: '/mass-balance',
    label: 'Mass Balance',
  },
  {
    tabId: 'App Setting',
    path: '/app-setting',
    label: 'App Setting',
    aliases: ['/app-settings', '/settings'],
  },
  {
    tabId: 'Sample Customers',
    path: '/sample-customers',
    label: 'Sample Customers',
    aliases: ['/sample-delivery/customers'],
  },
  {
    tabId: 'Sample Invoice',
    path: '/sample-invoice',
    label: 'Sample Invoice',
    aliases: ['/sample-delivery/invoice'],
  },
  {
    tabId: 'Sample Invoice Print',
    path: '/sample-invoice-print',
    label: 'Sample Invoice Print / PDF',
    aliases: ['/sample-delivery/print'],
  },
  {
    tabId: 'Sample Register',
    path: '/sample-register',
    label: 'Sample Register',
    aliases: ['/sample-delivery/register'],
  },
];

const ROUTE_BY_TAB_ID = new Map<string, AppRouteDefinition>();
const ROUTE_BY_PATH = new Map<string, AppRouteDefinition>();

for (const route of APP_ROUTES) {
  ROUTE_BY_TAB_ID.set(route.tabId, route);
  ROUTE_BY_PATH.set(route.path, route);
  if (route.aliases) {
    for (const alias of route.aliases) {
      ROUTE_BY_PATH.set(alias, route);
    }
  }
}

ROUTE_BY_TAB_ID.set('Documents', ROUTE_BY_TAB_ID.get('Document')!);

export function normalizeRoutePathname(pathname: string): string {
  const trimmed = (pathname || '/').trim();
  const withoutQuery = trimmed.split('?')[0].split('#')[0];
  let decoded = withoutQuery;
  try {
    decoded = decodeURIComponent(withoutQuery);
  } catch {
    decoded = withoutQuery;
  }
  const lower = decoded.toLowerCase();
  const withLeadingSlash = lower.startsWith('/') ? lower : `/${lower}`;
  if (withLeadingSlash.length > 1) {
    return withLeadingSlash.replace(/\/+$/, '');
  }
  return '/';
}

export function getRouteForTab(tabId: string): AppRouteDefinition | null {
  return ROUTE_BY_TAB_ID.get(tabId) ?? null;
}

export function getPathForTab(tabId: string): string {
  const route = getRouteForTab(tabId);
  if (route) return route.path;
  const slug = tabId
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug ? `/${slug}` : '/dashboard';
}

export function getTabFromPathname(pathname: string): string | null {
  const normalized = normalizeRoutePathname(pathname);
  if (normalized === '/') return null;
  const route = ROUTE_BY_PATH.get(normalized);
  return route ? route.tabId : null;
}

export function getDocumentTitleForTab(tabId: string): string {
  const route = getRouteForTab(tabId);
  const label = route ? route.label : tabId;
  return label ? `${label} — ${APP_TITLE_SUFFIX}` : APP_TITLE_SUFFIX;
}
