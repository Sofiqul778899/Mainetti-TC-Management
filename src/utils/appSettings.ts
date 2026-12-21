import {
  AppAppearanceSettings,
  DEFAULT_APPEARANCE_SETTINGS,
  normalizeAppearanceSettings,
} from './themeEngine';

export const APP_SETTINGS_STORAGE_KEY = 'mainetti_app_control_settings_v1';
export const APP_SETTINGS_UPDATED_EVENT = 'app_settings_updated';

export const PROTECTED_NAV_TABS = new Set<string>([
  'Dashboard',
  'TC Master',
  'App Setting',
]);

export const ALL_OPTIONAL_NAV_TABS: Array<{ id: string; label: string }> = [
  { id: 'Commercial Follow-up', label: 'Commercial Follow-up' },
  { id: 'CS Team Follow-up', label: 'CS Team Follow-up' },
  { id: 'TC Lead Time', label: 'TC Lead Time' },
  { id: 'Executive Summary', label: 'Executive Summary' },
  { id: 'Declaration', label: 'Declaration (90 / 180 Days)' },
  { id: 'Document', label: 'Document' },
  { id: 'Excel Upload', label: 'Excel Import / Upload' },
  { id: 'Commercial Doc Reader', label: 'Commercial Doc Reader' },
  { id: 'Mass Balance', label: 'Mass Balance' },
  { id: 'Sample Customers', label: 'Sample Delivery: Customers' },
  { id: 'Sample Invoice', label: 'Sample Delivery: Sample Invoice' },
  { id: 'Sample Register', label: 'Sample Delivery: Register' },
];

export const VALID_STARTUP_TABS = [
  'Auto',
  'Dashboard',
  'TC Master',
  'Commercial Follow-up',
  'CS Team Follow-up',
  'TC Lead Time',
  'Executive Summary',
  'Declaration',
  'Document',
  'Excel Upload',
  'Commercial Doc Reader',
  'Mass Balance',
  'App Setting',
] as const;

export interface AppControlSettings {
  fiscalPeriodLabel: string;
  defaultStartupTab: string;
  operatorName: string;
  sqlPollIntervalSeconds: number;
  hiddenNavTabs: string[];
  declarationThresholdDays: number;
  defaultLossRatePercent: number;
  appearance: AppAppearanceSettings;
}

export const DEFAULT_APP_SETTINGS: AppControlSettings = {
  fiscalPeriodLabel: 'FY 2026 · Q3',
  defaultStartupTab: 'Auto',
  operatorName: 'Mainetti Operations',
  sqlPollIntervalSeconds: 30,
  hiddenNavTabs: [],
  declarationThresholdDays: 90,
  defaultLossRatePercent: 6,
  appearance: { ...DEFAULT_APPEARANCE_SETTINGS },
};

export function normalizeAppSettings(raw: unknown): AppControlSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_APP_SETTINGS,
      hiddenNavTabs: [],
      appearance: { ...DEFAULT_APPEARANCE_SETTINGS },
    };
  }

  const obj = raw as Record<string, unknown>;

  const fiscalPeriodLabel =
    typeof obj.fiscalPeriodLabel === 'string' && obj.fiscalPeriodLabel.trim()
      ? obj.fiscalPeriodLabel.trim().slice(0, 40)
      : DEFAULT_APP_SETTINGS.fiscalPeriodLabel;

  const defaultStartupTab =
    typeof obj.defaultStartupTab === 'string' &&
    (VALID_STARTUP_TABS as readonly string[]).includes(obj.defaultStartupTab)
      ? obj.defaultStartupTab
      : DEFAULT_APP_SETTINGS.defaultStartupTab;

  const operatorName =
    typeof obj.operatorName === 'string' && obj.operatorName.trim()
      ? obj.operatorName.trim().slice(0, 80)
      : DEFAULT_APP_SETTINGS.operatorName;

  const rawPoll = Number(obj.sqlPollIntervalSeconds);
  const allowedPolls = [0, 15, 30, 60, 120];
  const sqlPollIntervalSeconds = allowedPolls.includes(rawPoll)
    ? rawPoll
    : DEFAULT_APP_SETTINGS.sqlPollIntervalSeconds;

  const hiddenNavTabs = Array.isArray(obj.hiddenNavTabs)
    ? Array.from(
        new Set(
          obj.hiddenNavTabs
            .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
            .filter((t) => !PROTECTED_NAV_TABS.has(t))
        )
      )
    : [];

  const rawDeclDays = Math.trunc(Number(obj.declarationThresholdDays));
  const declarationThresholdDays =
    Number.isFinite(rawDeclDays) && rawDeclDays >= 15 && rawDeclDays <= 365
      ? rawDeclDays
      : DEFAULT_APP_SETTINGS.declarationThresholdDays;

  const rawLoss = Number(obj.defaultLossRatePercent);
  const defaultLossRatePercent =
    Number.isFinite(rawLoss) && rawLoss >= 0 && rawLoss <= 40
      ? Math.round(rawLoss * 10) / 10
      : DEFAULT_APP_SETTINGS.defaultLossRatePercent;

  return {
    fiscalPeriodLabel,
    defaultStartupTab,
    operatorName,
    sqlPollIntervalSeconds,
    hiddenNavTabs,
    declarationThresholdDays,
    defaultLossRatePercent,
    appearance: normalizeAppearanceSettings(obj.appearance),
  };
}

export function loadAppSettings(): AppControlSettings {
  if (typeof localStorage === 'undefined') {
    return {
      ...DEFAULT_APP_SETTINGS,
      hiddenNavTabs: [],
      appearance: { ...DEFAULT_APPEARANCE_SETTINGS },
    };
  }
  try {
    const raw = localStorage.getItem(APP_SETTINGS_STORAGE_KEY);
    if (!raw) {
      return {
        ...DEFAULT_APP_SETTINGS,
        hiddenNavTabs: [],
        appearance: { ...DEFAULT_APPEARANCE_SETTINGS },
      };
    }
    return normalizeAppSettings(JSON.parse(raw));
  } catch {
    return {
      ...DEFAULT_APP_SETTINGS,
      hiddenNavTabs: [],
      appearance: { ...DEFAULT_APPEARANCE_SETTINGS },
    };
  }
}

export function saveAppSettings(next: AppControlSettings): AppControlSettings {
  const normalized = normalizeAppSettings(next);
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(APP_SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
      localStorage.setItem('mainetti_mb_loss_rate', String(normalized.defaultLossRatePercent));
    } catch {
      // ignore quota error
    }
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(APP_SETTINGS_UPDATED_EVENT, { detail: normalized }));
  }
  return normalized;
}

export function resetAppSettings(): AppControlSettings {
  return saveAppSettings(DEFAULT_APP_SETTINGS);
}

export function resolveInitialTab(
  settings: AppControlSettings,
  hasPiData: boolean
): string {
  const normalized = normalizeAppSettings(settings);
  if (normalized.defaultStartupTab === 'Auto') {
    return hasPiData ? 'Dashboard' : 'Excel Upload';
  }
  if (normalized.hiddenNavTabs.includes(normalized.defaultStartupTab)) {
    return hasPiData ? 'Dashboard' : 'Excel Upload';
  }
  return normalized.defaultStartupTab;
}

export const TABLE_COLUMN_STORAGE_KEYS = [
  'mainetti_global_table_layouts_v1',
  'tc_master_column_order_v2',
  'commercial_followup_column_order_v1',
  'cs_followup_column_order_v1',
  'tc_leadtime_column_order_v1',
  'mainetti_tc_master_columns_v1',
  'mainetti_cs_followup_columns_v1',
  'mainetti_commercial_followup_columns_v1',
  'mainetti_tc_leadtime_columns_v1',
  'mainetti_mass_balance_columns_v1',
];

export function resetAllTableColumnLayouts(): number {
  if (typeof localStorage === 'undefined') return 0;
  let cleared = 0;
  for (const key of TABLE_COLUMN_STORAGE_KEYS) {
    if (localStorage.getItem(key) !== null) {
      localStorage.removeItem(key);
      cleared += 1;
    }
  }
  return cleared;
}

export interface FullAppBackupPayload {
  version: 1;
  exportedAt: string;
  appSettings: AppControlSettings;
  piData: unknown[];
  fileInfo: unknown | null;
  massBalancePurchases: unknown[];
  massBalanceLedger: unknown[];
}

export function buildFullBackupPayload(input: {
  appSettings: AppControlSettings;
  piData: unknown[];
  fileInfo: unknown | null;
  massBalancePurchases?: unknown[];
  massBalanceLedger?: unknown[];
}): FullAppBackupPayload {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    appSettings: normalizeAppSettings(input.appSettings),
    piData: Array.isArray(input.piData) ? input.piData : [],
    fileInfo: input.fileInfo ?? null,
    massBalancePurchases: Array.isArray(input.massBalancePurchases)
      ? input.massBalancePurchases
      : [],
    massBalanceLedger: Array.isArray(input.massBalanceLedger)
      ? input.massBalanceLedger
      : [],
  };
}

export function parseBackupPayload(rawJson: string): {
  ok: true;
  payload: FullAppBackupPayload;
} | {
  ok: false;
  error: string;
} {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Backup file does not contain a valid JSON object.' };
    }
    const obj = parsed as Record<string, unknown>;
    if (obj.version !== 1 || !Array.isArray(obj.piData)) {
      return {
        ok: false,
        error: 'Unsupported backup format. Please select a backup exported from App Setting.',
      };
    }

    return {
      ok: true,
      payload: {
        version: 1,
        exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
        appSettings: normalizeAppSettings(obj.appSettings),
        piData: obj.piData,
        fileInfo: obj.fileInfo ?? null,
        massBalancePurchases: Array.isArray(obj.massBalancePurchases)
          ? obj.massBalancePurchases
          : [],
        massBalanceLedger: Array.isArray(obj.massBalanceLedger)
          ? obj.massBalanceLedger
          : [],
      },
    };
  } catch {
    return { ok: false, error: 'Invalid JSON file. Could not parse backup.' };
  }
}
