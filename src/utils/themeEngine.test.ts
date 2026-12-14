import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_APPEARANCE_SETTINGS,
  THEME_PRESETS,
  normalizeHex,
  isDarkHex,
  getContrastForeground,
  normalizeAppearanceSettings,
  computeThemeTokens,
} from './themeEngine';

test('normalizeHex normalizes 3-char and 6-char hex codes and rejects invalid inputs', () => {
  assert.equal(normalizeHex('#abc', '#000000'), '#aabbcc');
  assert.equal(normalizeHex('  #0B1B3D ', '#000000'), '#0b1b3d');
  assert.equal(normalizeHex('not-a-color', '#123456'), '#123456');
  assert.equal(normalizeHex(null, '#123456'), '#123456');
});

test('isDarkHex and getContrastForeground preserve readable contrast', () => {
  assert.equal(isDarkHex('#08152e'), true);
  assert.equal(isDarkHex('#ffffff'), false);
  assert.equal(getContrastForeground('#08152e'), '#ffffff');
  assert.equal(getContrastForeground('#f8fafc'), '#0f172a');
});

test('normalizeAppearanceSettings validates fonts, scales, modes, and hex colors', () => {
  const normalized = normalizeAppearanceSettings({
    presetId: 'midnight-slate',
    mode: 'dark',
    primaryColor: '#3B82F6',
    accentColor: '#F43F5E',
    sidebarBg: '#060a14',
    canvasBg: '#0b1120',
    surfaceBg: '#131c31',
    textColor: '#f1f5f9',
    fontFamily: 'Manrope',
    monoFontFamily: 'JetBrains Mono',
    fontScale: 'comfortable',
    radiusStyle: 'balanced',
  });

  assert.equal(normalized.presetId, 'midnight-slate');
  assert.equal(normalized.mode, 'dark');
  assert.equal(normalized.primaryColor, '#3b82f6');
  assert.equal(normalized.fontFamily, 'Manrope');
  assert.equal(normalized.monoFontFamily, 'JetBrains Mono');
  assert.equal(normalized.fontScale, 'comfortable');
  assert.equal(normalized.radiusStyle, 'balanced');

  const fallback = normalizeAppearanceSettings({
    presetId: 'unknown-preset',
    fontFamily: 'Comic Sans MS',
    monoFontFamily: 'Courier',
    fontScale: 'huge',
    primaryColor: 'red',
  });

  assert.equal(fallback.presetId, DEFAULT_APPEARANCE_SETTINGS.presetId);
  assert.equal(fallback.fontFamily, DEFAULT_APPEARANCE_SETTINGS.fontFamily);
  assert.equal(fallback.monoFontFamily, DEFAULT_APPEARANCE_SETTINGS.monoFontFamily);
  assert.equal(fallback.fontScale, DEFAULT_APPEARANCE_SETTINGS.fontScale);
  assert.equal(fallback.primaryColor, DEFAULT_APPEARANCE_SETTINGS.primaryColor);
});

test('computeThemeTokens protects text contrast even when dark surface is chosen with dark text', () => {
  const tokens = computeThemeTokens({
    ...DEFAULT_APPEARANCE_SETTINGS,
    mode: 'dark',
    surfaceBg: '#111827',
    canvasBg: '#0b1120',
    textColor: '#000000', // deliberately bad dark text on dark surface
    primaryColor: '#0b1b3d',
  });

  assert.equal(tokens.effectiveDark, true);
  assert.equal(isDarkHex(tokens.vars['--app-text-primary']), false);
  assert.equal(isDarkHex(tokens.vars['--app-primary-text']), false);
  assert.equal(tokens.vars['--app-primary-fg'], '#ffffff');
});

test('all curated THEME_PRESETS yield valid computed tokens', () => {
  for (const preset of THEME_PRESETS) {
    const tokens = computeThemeTokens({
      ...DEFAULT_APPEARANCE_SETTINGS,
      ...preset,
    });
    assert.equal(tokens.effectiveDark, preset.mode === 'dark');
    assert.ok(tokens.vars['--app-font-sans'].includes('Plus Jakarta Sans'));
    assert.ok(tokens.vars['--app-primary'].startsWith('#'));
  }
});
