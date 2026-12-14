export type AppFontFamilyId =
  | 'Plus Jakarta Sans'
  | 'DM Sans'
  | 'Manrope'
  | 'Outfit'
  | 'Public Sans'
  | 'Barlow'
  | 'Lora';

export type AppMonoFontId =
  | 'IBM Plex Mono'
  | 'JetBrains Mono'
  | 'Space Mono';

export type AppFontScale = 'compact' | 'standard' | 'comfortable' | 'large';
export type AppRadiusStyle = 'sharp' | 'balanced' | 'rounded';

export interface AppAppearanceSettings {
  presetId: string;
  mode: 'light' | 'dark';
  primaryColor: string;
  accentColor: string;
  sidebarBg: string;
  canvasBg: string;
  surfaceBg: string;
  textColor: string;
  fontFamily: AppFontFamilyId;
  monoFontFamily: AppMonoFontId;
  fontScale: AppFontScale;
  radiusStyle: AppRadiusStyle;
}

export interface ThemePreset {
  id: string;
  name: string;
  subtitle: string;
  mode: 'light' | 'dark';
  primaryColor: string;
  accentColor: string;
  sidebarBg: string;
  canvasBg: string;
  surfaceBg: string;
  textColor: string;
}

export const DEFAULT_APPEARANCE_SETTINGS: AppAppearanceSettings = {
  presetId: 'mainetti-classic',
  mode: 'light',
  primaryColor: '#0b1b3d',
  accentColor: '#b81420',
  sidebarBg: '#08152e',
  canvasBg: '#f1f4f8',
  surfaceBg: '#ffffff',
  textColor: '#0f172a',
  fontFamily: 'Plus Jakarta Sans',
  monoFontFamily: 'IBM Plex Mono',
  fontScale: 'standard',
  radiusStyle: 'sharp',
};

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'mainetti-classic',
    name: 'Mainetti Classic',
    subtitle: 'Deep Navy & Crisp Ice',
    mode: 'light',
    primaryColor: '#0b1b3d',
    accentColor: '#b81420',
    sidebarBg: '#08152e',
    canvasBg: '#f1f4f8',
    surfaceBg: '#ffffff',
    textColor: '#0f172a',
  },
  {
    id: 'midnight-slate',
    name: 'Midnight Slate',
    subtitle: 'Dark Console & Cobalt',
    mode: 'dark',
    primaryColor: '#2563eb',
    accentColor: '#f43f5e',
    sidebarBg: '#060a14',
    canvasBg: '#0b1120',
    surfaceBg: '#131c31',
    textColor: '#f1f5f9',
  },
  {
    id: 'emerald-compliance',
    name: 'Emerald Compliance',
    subtitle: 'Forest Green & Mint Ledger',
    mode: 'light',
    primaryColor: '#065f46',
    accentColor: '#10b981',
    sidebarBg: '#042920',
    canvasBg: '#eff6f3',
    surfaceBg: '#ffffff',
    textColor: '#0f172a',
  },
  {
    id: 'royal-indigo',
    name: 'Royal Indigo',
    subtitle: 'Deep Indigo & Cool Slate',
    mode: 'light',
    primaryColor: '#312e81',
    accentColor: '#4f46e5',
    sidebarBg: '#17153b',
    canvasBg: '#f3f4fb',
    surfaceBg: '#ffffff',
    textColor: '#111827',
  },
  {
    id: 'charcoal-amber',
    name: 'Charcoal Industrial',
    subtitle: 'Dark Graphite & Amber',
    mode: 'dark',
    primaryColor: '#d97706',
    accentColor: '#f59e0b',
    sidebarBg: '#111317',
    canvasBg: '#171a20',
    surfaceBg: '#20242c',
    textColor: '#f3f4f6',
  },
  {
    id: 'burgundy-ivory',
    name: 'Burgundy & Ivory',
    subtitle: 'Warm Ivory & Crimson',
    mode: 'light',
    primaryColor: '#7f1d1d',
    accentColor: '#be123c',
    sidebarBg: '#2b0d14',
    canvasBg: '#faf7f4',
    surfaceBg: '#ffffff',
    textColor: '#1c1917',
  },
];

export const UI_FONT_OPTIONS: Array<{
  id: AppFontFamilyId;
  label: string;
  category: string;
  cssStack: string;
}> = [
  {
    id: 'Plus Jakarta Sans',
    label: 'Plus Jakarta Sans',
    category: 'Default Enterprise Sans',
    cssStack: `'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`,
  },
  {
    id: 'DM Sans',
    label: 'DM Sans',
    category: 'Clean Geometric Sans',
    cssStack: `'DM Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`,
  },
  {
    id: 'Manrope',
    label: 'Manrope',
    category: 'Modern Technical Sans',
    cssStack: `'Manrope', -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`,
  },
  {
    id: 'Outfit',
    label: 'Outfit',
    category: 'Contemporary Display Sans',
    cssStack: `'Outfit', -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`,
  },
  {
    id: 'Public Sans',
    label: 'Public Sans',
    category: 'High-Clarity Ledger Sans',
    cssStack: `'Public Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`,
  },
  {
    id: 'Barlow',
    label: 'Barlow',
    category: 'Industrial Condensed Sans',
    cssStack: `'Barlow', -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`,
  },
  {
    id: 'Lora',
    label: 'Lora',
    category: 'Editorial Serif',
    cssStack: `'Lora', Georgia, serif`,
  },
];

export const MONO_FONT_OPTIONS: Array<{
  id: AppMonoFontId;
  label: string;
  cssStack: string;
}> = [
  {
    id: 'IBM Plex Mono',
    label: 'IBM Plex Mono',
    cssStack: `'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace`,
  },
  {
    id: 'JetBrains Mono',
    label: 'JetBrains Mono',
    cssStack: `'JetBrains Mono', ui-monospace, SFMono-Regular, monospace`,
  },
  {
    id: 'Space Mono',
    label: 'Space Mono',
    cssStack: `'Space Mono', ui-monospace, SFMono-Regular, monospace`,
  },
];

export const FONT_SCALE_OPTIONS: Array<{
  id: AppFontScale;
  label: string;
  percentLabel: string;
  rootPx: string;
}> = [
  { id: 'compact', label: 'Compact', percentLabel: '90%', rootPx: '14.5px' },
  { id: 'standard', label: 'Standard', percentLabel: '100%', rootPx: '16px' },
  { id: 'comfortable', label: 'Comfortable', percentLabel: '108%', rootPx: '17.25px' },
  { id: 'large', label: 'Large', percentLabel: '116%', rootPx: '18.5px' },
];

export const RADIUS_STYLE_OPTIONS: Array<{
  id: AppRadiusStyle;
  label: string;
  sm: string;
  md: string;
}> = [
  { id: 'sharp', label: 'Sharp Industrial', sm: '2px', md: '4px' },
  { id: 'balanced', label: 'Balanced', sm: '6px', md: '10px' },
  { id: 'rounded', label: 'Soft Rounded', sm: '10px', md: '16px' },
];

export function normalizeHex(input: unknown, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  const shortMatch = /^#([0-9a-fA-F]{3})$/.exec(trimmed);
  if (shortMatch) {
    const [r, g, b] = shortMatch[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  const fullMatch = /^#([0-9a-fA-F]{6})$/.exec(trimmed);
  if (fullMatch) {
    return `#${fullMatch[1].toLowerCase()}`;
  }
  return fallback;
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = normalizeHex(hex, '#000000').slice(1);
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((x) => x.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function mixHex(hexA: string, hexB: string, weightB: number): string {
  const w = Math.max(0, Math.min(1, weightB));
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToHex(
    a.r * (1 - w) + b.r * w,
    a.g * (1 - w) + b.g * w,
    a.b * (1 - w) + b.b * w
  );
}

export function getRelativeLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function isDarkHex(hex: string): boolean {
  return getRelativeLuminance(hex) < 0.36;
}

export function getContrastForeground(bgHex: string): string {
  return isDarkHex(bgHex) ? '#ffffff' : '#0f172a';
}

export function normalizeAppearanceSettings(raw: unknown): AppAppearanceSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_APPEARANCE_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;

  const mode: 'light' | 'dark' = obj.mode === 'dark' ? 'dark' : 'light';
  const presetMatch = THEME_PRESETS.find((p) => p.id === obj.presetId);
  const presetId =
    typeof obj.presetId === 'string' && (presetMatch || obj.presetId === 'custom')
      ? obj.presetId
      : DEFAULT_APPEARANCE_SETTINGS.presetId;

  const validUiFonts = new Set<string>(UI_FONT_OPTIONS.map((f) => f.id));
  const fontFamily: AppFontFamilyId =
    typeof obj.fontFamily === 'string' && validUiFonts.has(obj.fontFamily)
      ? (obj.fontFamily as AppFontFamilyId)
      : DEFAULT_APPEARANCE_SETTINGS.fontFamily;

  const validMonoFonts = new Set<string>(MONO_FONT_OPTIONS.map((f) => f.id));
  const monoFontFamily: AppMonoFontId =
    typeof obj.monoFontFamily === 'string' && validMonoFonts.has(obj.monoFontFamily)
      ? (obj.monoFontFamily as AppMonoFontId)
      : DEFAULT_APPEARANCE_SETTINGS.monoFontFamily;

  const validScales = new Set<string>(FONT_SCALE_OPTIONS.map((s) => s.id));
  const fontScale: AppFontScale =
    typeof obj.fontScale === 'string' && validScales.has(obj.fontScale)
      ? (obj.fontScale as AppFontScale)
      : DEFAULT_APPEARANCE_SETTINGS.fontScale;

  const validRadius = new Set<string>(RADIUS_STYLE_OPTIONS.map((r) => r.id));
  const radiusStyle: AppRadiusStyle =
    typeof obj.radiusStyle === 'string' && validRadius.has(obj.radiusStyle)
      ? (obj.radiusStyle as AppRadiusStyle)
      : DEFAULT_APPEARANCE_SETTINGS.radiusStyle;

  const defaults = mode === 'dark' ? THEME_PRESETS[1] : DEFAULT_APPEARANCE_SETTINGS;

  return {
    presetId,
    mode,
    primaryColor: normalizeHex(obj.primaryColor, defaults.primaryColor),
    accentColor: normalizeHex(obj.accentColor, defaults.accentColor),
    sidebarBg: normalizeHex(obj.sidebarBg, defaults.sidebarBg),
    canvasBg: normalizeHex(obj.canvasBg, defaults.canvasBg),
    surfaceBg: normalizeHex(obj.surfaceBg, defaults.surfaceBg),
    textColor: normalizeHex(obj.textColor, defaults.textColor),
    fontFamily,
    monoFontFamily,
    fontScale,
    radiusStyle,
  };
}

export interface ComputedThemeTokens {
  effectiveDark: boolean;
  isCustomizedSurface: boolean;
  rootFontSizePx: string;
  vars: Record<string, string>;
}

export function computeThemeTokens(appearance: AppAppearanceSettings): ComputedThemeTokens {
  const norm = normalizeAppearanceSettings(appearance);
  const surfaceDark = isDarkHex(norm.surfaceBg);
  const canvasDark = isDarkHex(norm.canvasBg);
  const effectiveDark = norm.mode === 'dark' || surfaceDark || canvasDark;

  const uiFont =
    UI_FONT_OPTIONS.find((f) => f.id === norm.fontFamily) || UI_FONT_OPTIONS[0];
  const monoFont =
    MONO_FONT_OPTIONS.find((f) => f.id === norm.monoFontFamily) || MONO_FONT_OPTIONS[0];
  const scale =
    FONT_SCALE_OPTIONS.find((s) => s.id === norm.fontScale) || FONT_SCALE_OPTIONS[1];
  const radius =
    RADIUS_STYLE_OPTIONS.find((r) => r.id === norm.radiusStyle) || RADIUS_STYLE_OPTIONS[0];

  const primaryFg = getContrastForeground(norm.primaryColor);
  const primaryHover = isDarkHex(norm.primaryColor)
    ? mixHex(norm.primaryColor, '#ffffff', 0.14)
    : mixHex(norm.primaryColor, '#000000', 0.12);

  // Readable primary color when used as text on surfaceBg
  const primaryText = effectiveDark
    ? isDarkHex(norm.primaryColor)
      ? mixHex(norm.primaryColor, '#ffffff', 0.72)
      : norm.primaryColor
    : !isDarkHex(norm.primaryColor)
    ? mixHex(norm.primaryColor, '#000000', 0.55)
    : norm.primaryColor;

  const sidebarIsDark = isDarkHex(norm.sidebarBg);
  const sidebarHeaderBg = sidebarIsDark
    ? mixHex(norm.sidebarBg, '#000000', 0.22)
    : mixHex(norm.sidebarBg, '#000000', 0.06);
  const sidebarBorder = sidebarIsDark
    ? mixHex(norm.sidebarBg, '#ffffff', 0.12)
    : mixHex(norm.sidebarBg, '#000000', 0.14);
  const sidebarText = sidebarIsDark ? '#cbd5e1' : '#334155';
  const sidebarMuted = sidebarIsDark ? '#94a3b8' : '#64748b';
  const sidebarActiveBg = sidebarIsDark
    ? mixHex(norm.sidebarBg, norm.primaryColor, 0.45)
    : mixHex(norm.sidebarBg, norm.primaryColor, 0.14);
  const sidebarActiveFg = sidebarIsDark ? '#ffffff' : '#0f172a';
  const sidebarHoverBg = sidebarIsDark
    ? 'rgba(255, 255, 255, 0.08)'
    : 'rgba(15, 23, 42, 0.06)';
  const sidebarBtnBg = sidebarIsDark
    ? mixHex(norm.sidebarBg, norm.primaryColor, 0.35)
    : mixHex(norm.surfaceBg, '#000000', 0.04);
  const sidebarBtnBorder = sidebarIsDark
    ? mixHex(norm.sidebarBg, '#ffffff', 0.2)
    : mixHex(norm.sidebarBg, '#000000', 0.18);

  // Ensure textColor has readable contrast on surfaceBg
  let safeTextPrimary = norm.textColor;
  if (effectiveDark && isDarkHex(safeTextPrimary)) {
    safeTextPrimary = '#f1f5f9';
  } else if (!effectiveDark && !isDarkHex(safeTextPrimary)) {
    safeTextPrimary = '#0f172a';
  }

  const textSecondary = effectiveDark
    ? mixHex(safeTextPrimary, norm.surfaceBg, 0.24)
    : mixHex(safeTextPrimary, norm.surfaceBg, 0.28);
  const textMuted = effectiveDark
    ? mixHex(safeTextPrimary, norm.surfaceBg, 0.45)
    : mixHex(safeTextPrimary, norm.surfaceBg, 0.48);

  const surfaceSubtle = effectiveDark
    ? mixHex(norm.surfaceBg, '#ffffff', 0.05)
    : mixHex(norm.surfaceBg, norm.canvasBg, 0.55);
  const surfaceMuted = effectiveDark
    ? mixHex(norm.surfaceBg, '#ffffff', 0.09)
    : mixHex(norm.surfaceBg, norm.canvasBg, 0.85);
  const borderColor = effectiveDark
    ? mixHex(norm.surfaceBg, '#ffffff', 0.14)
    : mixHex(norm.surfaceBg, '#0f172a', 0.12);
  const borderStrong = effectiveDark
    ? mixHex(norm.surfaceBg, '#ffffff', 0.24)
    : mixHex(norm.surfaceBg, '#0f172a', 0.22);
  const inputBg = effectiveDark
    ? mixHex(norm.surfaceBg, '#000000', 0.22)
    : '#ffffff';

  const isCustomizedSurface =
    effectiveDark ||
    norm.canvasBg !== DEFAULT_APPEARANCE_SETTINGS.canvasBg ||
    norm.surfaceBg !== DEFAULT_APPEARANCE_SETTINGS.surfaceBg ||
    norm.textColor !== DEFAULT_APPEARANCE_SETTINGS.textColor;

  return {
    effectiveDark,
    isCustomizedSurface,
    rootFontSizePx: scale.rootPx,
    vars: {
      '--app-font-sans': uiFont.cssStack,
      '--app-font-mono': monoFont.cssStack,
      '--app-primary': norm.primaryColor,
      '--app-primary-hover': primaryHover,
      '--app-primary-fg': primaryFg,
      '--app-primary-text': primaryText,
      '--app-accent': norm.accentColor,
      '--app-accent-fg': getContrastForeground(norm.accentColor),
      '--app-sidebar-bg': norm.sidebarBg,
      '--app-sidebar-header': sidebarHeaderBg,
      '--app-sidebar-border': sidebarBorder,
      '--app-sidebar-text': sidebarText,
      '--app-sidebar-muted': sidebarMuted,
      '--app-sidebar-active-bg': sidebarActiveBg,
      '--app-sidebar-active-fg': sidebarActiveFg,
      '--app-sidebar-hover-bg': sidebarHoverBg,
      '--app-sidebar-btn-bg': sidebarBtnBg,
      '--app-sidebar-btn-border': sidebarBtnBorder,
      '--app-canvas-bg': norm.canvasBg,
      '--app-surface-bg': norm.surfaceBg,
      '--app-surface-subtle': surfaceSubtle,
      '--app-surface-muted': surfaceMuted,
      '--app-border-color': borderColor,
      '--app-border-strong': borderStrong,
      '--app-input-bg': inputBg,
      '--app-text-primary': safeTextPrimary,
      '--app-text-secondary': textSecondary,
      '--app-text-muted': textMuted,
      '--app-radius-sm': radius.sm,
      '--app-radius-md': radius.md,
    },
  };
}

export function applyAppearanceToDocument(appearance: AppAppearanceSettings): ComputedThemeTokens {
  const computed = computeThemeTokens(appearance);
  if (typeof document === 'undefined') return computed;

  const root = document.documentElement;
  root.style.fontSize = computed.rootFontSizePx;
  root.classList.toggle('dark', computed.effectiveDark);
  root.dataset.themeMode = computed.effectiveDark ? 'dark' : 'light';
  root.dataset.themeSurfaceCustom = computed.isCustomizedSurface ? 'true' : 'false';
  root.dataset.radiusStyle = appearance.radiusStyle;

  for (const [key, value] of Object.entries(computed.vars)) {
    root.style.setProperty(key, value);
  }

  return computed;
}
