import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_OPTIONAL_NAV_TABS,
  DEFAULT_APP_SETTINGS,
  normalizeAppSettings,
  resolveInitialTab,
  buildFullBackupPayload,
  parseBackupPayload,
} from './appSettings';

test('normalizeAppSettings preserves protected tabs and clamps invalid values', () => {
  const normalized = normalizeAppSettings({
    fiscalPeriodLabel: '  FY 2027 · Q1  ',
    defaultStartupTab: 'Mass Balance',
    operatorName: '  Ops Lead  ',
    sqlPollIntervalSeconds: 999,
    hiddenNavTabs: ['Dashboard', 'TC Master', 'App Setting', 'Document', 'Document'],
    declarationThresholdDays: 5,
    defaultLossRatePercent: 8.56,
  });

  assert.equal(normalized.fiscalPeriodLabel, 'FY 2027 · Q1');
  assert.equal(normalized.defaultStartupTab, 'Mass Balance');
  assert.equal(normalized.operatorName, 'Ops Lead');
  assert.equal(normalized.sqlPollIntervalSeconds, DEFAULT_APP_SETTINGS.sqlPollIntervalSeconds);
  assert.deepEqual(normalized.hiddenNavTabs, ['Document']);
  assert.equal(normalized.declarationThresholdDays, DEFAULT_APP_SETTINGS.declarationThresholdDays);
  assert.equal(normalized.defaultLossRatePercent, 8.6);
});

test('resolveInitialTab falls back cleanly for Auto and hidden tabs', () => {
  assert.equal(resolveInitialTab(DEFAULT_APP_SETTINGS, true), 'Dashboard');
  assert.equal(resolveInitialTab(DEFAULT_APP_SETTINGS, false), 'Excel Upload');

  const customSettings = normalizeAppSettings({
    defaultStartupTab: 'Document',
    hiddenNavTabs: ['Document'],
  });
  assert.equal(resolveInitialTab(customSettings, true), 'Dashboard');

  const explicitSettings = normalizeAppSettings({
    defaultStartupTab: 'App Setting',
  });
  assert.equal(resolveInitialTab(explicitSettings, false), 'App Setting');
});

test('buildFullBackupPayload and parseBackupPayload round-trip cleanly and reject invalid JSON', () => {
  const backup = buildFullBackupPayload({
    appSettings: {
      ...DEFAULT_APP_SETTINGS,
      fiscalPeriodLabel: 'FY 2027 · Q2',
      appearance: {
        ...DEFAULT_APP_SETTINGS.appearance,
        presetId: 'midnight-slate',
        mode: 'dark',
        fontFamily: 'Outfit',
      },
    },
    piData: [{ id: 'pi-1', piNumber: 'MPBL/001/2026' }],
    fileInfo: { fileName: 'test.xlsx' },
    massBalancePurchases: [{ tcNo: '03512485' }],
    massBalanceLedger: [{ id: 'mb-1' }],
  });

  const parsed = parseBackupPayload(JSON.stringify(backup));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.payload.appSettings.fiscalPeriodLabel, 'FY 2027 · Q2');
    assert.equal(parsed.payload.appSettings.appearance.presetId, 'midnight-slate');
    assert.equal(parsed.payload.appSettings.appearance.fontFamily, 'Outfit');
    assert.equal(parsed.payload.piData.length, 1);
    assert.equal(parsed.payload.massBalancePurchases.length, 1);
  }

  const bad = parseBackupPayload('{not-json');
  assert.equal(bad.ok, false);

  const wrongVersion = parseBackupPayload(JSON.stringify({ version: 99, piData: [] }));
  assert.equal(wrongVersion.ok, false);
});

test('Sample Delivery tabs are hideable through ALL_OPTIONAL_NAV_TABS and hiddenNavTabs', () => {
  const ids = ALL_OPTIONAL_NAV_TABS.map((t) => t.id);
  assert.ok(ids.includes('Sample Customers'));
  assert.ok(ids.includes('Sample Invoice'));
  assert.ok(ids.includes('Sample Register'));

  const normalized = normalizeAppSettings({
    hiddenNavTabs: ['Sample Customers', 'Sample Invoice', 'Sample Register', 'Dashboard'],
  });
  assert.deepEqual(normalized.hiddenNavTabs, [
    'Sample Customers',
    'Sample Invoice',
    'Sample Register',
  ]);
});


