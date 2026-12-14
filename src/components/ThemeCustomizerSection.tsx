import React from 'react';
import {
  Palette,
  Sun,
  Moon,
  Type,
  RotateCcw,
  Save,
  Check,
  Sparkles,
} from 'lucide-react';
import {
  AppAppearanceSettings,
  DEFAULT_APPEARANCE_SETTINGS,
  THEME_PRESETS,
  UI_FONT_OPTIONS,
  MONO_FONT_OPTIONS,
  FONT_SCALE_OPTIONS,
  RADIUS_STYLE_OPTIONS,
  ThemePreset,
  normalizeHex,
  getContrastForeground,
  isDarkHex,
} from '../utils/themeEngine';

interface ThemeCustomizerSectionProps {
  appearance: AppAppearanceSettings;
  hasUnsavedChanges: boolean;
  onChangeAppearance: (next: AppAppearanceSettings) => void;
  onSaveTheme: () => void;
  onResetTheme: () => void;
}

const COLOR_FIELDS: Array<{
  key: keyof Pick<
    AppAppearanceSettings,
    'primaryColor' | 'accentColor' | 'sidebarBg' | 'canvasBg' | 'surfaceBg' | 'textColor'
  >;
  label: string;
  hint: string;
}> = [
  {
    key: 'primaryColor',
    label: 'Primary Brand Color',
    hint: 'Buttons, table headers & active tabs',
  },
  {
    key: 'accentColor',
    label: 'Accent Highlight',
    hint: 'Sidebar active indicator & focus ring',
  },
  {
    key: 'sidebarBg',
    label: 'Sidebar Background',
    hint: 'Left navigation rail background',
  },
  {
    key: 'canvasBg',
    label: 'Page Background',
    hint: 'Main workspace canvas backdrop',
  },
  {
    key: 'surfaceBg',
    label: 'Card & Header Surface',
    hint: 'Cards, top header, tables & modals',
  },
  {
    key: 'textColor',
    label: 'Primary Text Color',
    hint: 'Headings and main body copy',
  },
];

export const ThemeCustomizerSection: React.FC<ThemeCustomizerSectionProps> = ({
  appearance,
  hasUnsavedChanges,
  onChangeAppearance,
  onSaveTheme,
  onResetTheme,
}) => {
  const handleSelectPreset = (preset: ThemePreset) => {
    onChangeAppearance({
      ...appearance,
      presetId: preset.id,
      mode: preset.mode,
      primaryColor: preset.primaryColor,
      accentColor: preset.accentColor,
      sidebarBg: preset.sidebarBg,
      canvasBg: preset.canvasBg,
      surfaceBg: preset.surfaceBg,
      textColor: preset.textColor,
    });
  };

  const handleToggleMode = (nextMode: 'light' | 'dark') => {
    if (nextMode === appearance.mode) return;
    if (nextMode === 'dark') {
      const darkBase = THEME_PRESETS[1]; // Midnight Slate
      onChangeAppearance({
        ...appearance,
        presetId: 'custom',
        mode: 'dark',
        sidebarBg: isDarkHex(appearance.sidebarBg) ? appearance.sidebarBg : darkBase.sidebarBg,
        canvasBg: darkBase.canvasBg,
        surfaceBg: darkBase.surfaceBg,
        textColor: darkBase.textColor,
      });
    } else {
      const lightBase = THEME_PRESETS[0]; // Mainetti Classic
      onChangeAppearance({
        ...appearance,
        presetId: 'custom',
        mode: 'light',
        canvasBg: lightBase.canvasBg,
        surfaceBg: lightBase.surfaceBg,
        textColor: lightBase.textColor,
      });
    }
  };

  const handleColorUpdate = (
    key: keyof Pick<
      AppAppearanceSettings,
      'primaryColor' | 'accentColor' | 'sidebarBg' | 'canvasBg' | 'surfaceBg' | 'textColor'
    >,
    value: string
  ) => {
    const cleaned = normalizeHex(value, appearance[key]);
    const next: AppAppearanceSettings = {
      ...appearance,
      presetId: 'custom',
      [key]: cleaned,
    };
    if (key === 'surfaceBg' || key === 'canvasBg') {
      next.mode = isDarkHex(next.surfaceBg) || isDarkHex(next.canvasBg) ? 'dark' : 'light';
    }
    onChangeAppearance(next);
  };

  const activeUiFont =
    UI_FONT_OPTIONS.find((f) => f.id === appearance.fontFamily) || UI_FONT_OPTIONS[0];
  const activeMonoFont =
    MONO_FONT_OPTIONS.find((f) => f.id === appearance.monoFontFamily) || MONO_FONT_OPTIONS[0];

  const previewRadius =
    appearance.radiusStyle === 'rounded'
      ? '12px'
      : appearance.radiusStyle === 'balanced'
      ? '8px'
      : '2px';

  return (
    <div className="space-y-3">
      {/* Section Toolbar */}
      <div className="bg-white border border-slate-200 rounded-sm p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-sm bg-[#0b1b3d] text-white flex items-center justify-center shrink-0">
            <Palette className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Full-App Color Theme &amp; Typography Studio
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Customize colors, Light/Dark mode, UI &amp; table fonts, text size, and corner style across the entire console.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {hasUnsavedChanges && (
            <span className="text-[11px] font-semibold text-amber-700 mr-1">
              Unsaved preview active
            </span>
          )}
          <button
            type="button"
            onClick={onResetTheme}
            className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-sm transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Theme &amp; Font</span>
          </button>
          <button
            type="button"
            onClick={onSaveTheme}
            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0b1b3d] hover:bg-[#162d59] rounded-sm transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Theme &amp; Font</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
        {/* Left: Color Presets & Custom Palette */}
        <div className="lg:col-span-6 space-y-3">
          {/* Display Mode + Presets */}
          <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Color Theme Presets</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Apply a curated theme instantly or switch between Light and Dark mode.
                </p>
              </div>

              {/* Light / Dark Mode Switch */}
              <div
                role="group"
                aria-label="Theme Mode"
                className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-sm shrink-0"
              >
                <button
                  type="button"
                  onClick={() => handleToggleMode('light')}
                  aria-pressed={appearance.mode === 'light'}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-xs transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    appearance.mode === 'light'
                      ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5 text-amber-500" />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleMode('dark')}
                  aria-pressed={appearance.mode === 'dark'}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-xs transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    appearance.mode === 'dark'
                      ? 'bg-[#0b1b3d] text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>Dark</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {THEME_PRESETS.map((preset) => {
                const isSelected = appearance.presetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    aria-pressed={isSelected}
                    className={`p-2.5 rounded-sm border text-left transition-all cursor-pointer flex items-center gap-3 ${
                      isSelected
                        ? 'border-[#0b1b3d] ring-1 ring-[#0b1b3d] bg-slate-50'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    {/* Mini UI Swatch Preview */}
                    <div
                      className="w-14 h-10 rounded-xs border border-slate-300 overflow-hidden flex shrink-0 shadow-2xs"
                      style={{ backgroundColor: preset.canvasBg }}
                      aria-hidden="true"
                    >
                      <div
                        className="w-4 h-full flex flex-col justify-between p-1"
                        style={{ backgroundColor: preset.sidebarBg }}
                      >
                        <span
                          className="w-full h-1 rounded-xs"
                          style={{ backgroundColor: preset.accentColor }}
                        />
                        <span className="w-full h-1 rounded-xs bg-white/30" />
                      </div>
                      <div className="flex-1 p-1 flex flex-col justify-between">
                        <div
                          className="h-2.5 rounded-xs border border-black/10"
                          style={{ backgroundColor: preset.surfaceBg }}
                        />
                        <div className="flex items-center gap-1">
                          <span
                            className="h-2 flex-1 rounded-xs"
                            style={{ backgroundColor: preset.primaryColor }}
                          />
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: preset.accentColor }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          {preset.name}
                        </span>
                        {isSelected && (
                          <Check className="w-3.5 h-3.5 text-[#0b1b3d] shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {preset.subtitle} · {preset.mode === 'dark' ? 'Dark' : 'Light'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Color Pickers */}
          <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-3">
            <div className="border-b border-slate-100 pb-2.5 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Custom Color Palette</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Fine-tune individual color tokens with automatic contrast protection.
                </p>
              </div>
              {appearance.presetId === 'custom' && (
                <span className="text-[11px] font-semibold text-[#0b1b3d]">Custom Active</span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {COLOR_FIELDS.map((field) => {
                const currentHex = appearance[field.key];
                const inputId = `theme-color-${field.key}`;
                return (
                  <div
                    key={field.key}
                    className="p-2.5 border border-slate-200 rounded-sm bg-slate-50/70 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor={inputId}
                        className="text-xs font-bold text-slate-800"
                      >
                        {field.label}
                      </label>
                      <span className="text-[10px] font-mono text-slate-500 uppercase">
                        {currentHex}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        id={inputId}
                        type="color"
                        value={currentHex}
                        onChange={(e) => handleColorUpdate(field.key, e.target.value)}
                        aria-label={`${field.label} picker`}
                        className="w-9 h-7 p-0.5 bg-white border border-slate-300 rounded-xs cursor-pointer shrink-0"
                      />
                      <input
                        type="text"
                        value={currentHex}
                        onChange={(e) => {
                          const v = e.target.value;
                          if (/^#[0-9a-fA-F]{6}$/.test(v.trim())) {
                            handleColorUpdate(field.key, v);
                          }
                        }}
                        onBlur={(e) => handleColorUpdate(field.key, e.target.value)}
                        aria-label={`${field.label} hex code`}
                        placeholder={DEFAULT_APPEARANCE_SETTINGS[field.key]}
                        className="flex-1 min-w-0 text-xs px-2 py-1 bg-white border border-slate-300 rounded-xs font-mono uppercase focus:outline-none focus:ring-1 focus:ring-[#0b1b3d]"
                      />
                    </div>
                    <div className="text-[11px] text-slate-500 leading-tight">
                      {field.hint}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Typography, Font Scale, Corner Radius & Live Preview */}
        <div className="lg:col-span-6 space-y-3">
          {/* Font Family & Typography Controls */}
          <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-4">
            <div className="border-b border-slate-100 pb-2.5 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Type className="w-4 h-4 text-[#0b1b3d]" />
                  <span>Font Family &amp; Text Size</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select interface typography, numeric table font, and global text scale.
                </p>
              </div>
            </div>

            {/* UI Font Family Grid */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-800">
                Interface Font Family
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {UI_FONT_OPTIONS.map((font) => {
                  const isSelected = appearance.fontFamily === font.id;
                  return (
                    <button
                      key={font.id}
                      type="button"
                      onClick={() =>
                        onChangeAppearance({ ...appearance, fontFamily: font.id })
                      }
                      aria-pressed={isSelected}
                      style={{ fontFamily: font.cssStack }}
                      className={`p-2.5 rounded-sm border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'border-[#0b1b3d] ring-1 ring-[#0b1b3d] bg-slate-50'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {font.label}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {font.category}
                        </div>
                      </div>
                      <span className="text-sm font-bold text-[#0b1b3d] shrink-0">
                        Aa 123
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mono / Table Numeric Font */}
            <div className="space-y-1.5 pt-2 border-t border-slate-100">
              <div className="text-xs font-bold text-slate-800">
                Numbers, Codes &amp; Table Font
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {MONO_FONT_OPTIONS.map((mono) => {
                  const isSelected = appearance.monoFontFamily === mono.id;
                  return (
                    <button
                      key={mono.id}
                      type="button"
                      onClick={() =>
                        onChangeAppearance({ ...appearance, monoFontFamily: mono.id })
                      }
                      aria-pressed={isSelected}
                      style={{ fontFamily: mono.cssStack }}
                      className={`p-2 rounded-sm border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-[#0b1b3d] ring-1 ring-[#0b1b3d] bg-slate-50'
                          : 'border-slate-200 hover:border-slate-300 bg-white'
                      }`}
                    >
                      <div className="text-xs font-bold text-slate-900 truncate">
                        {mono.label}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                        TC-0482 · $2,955
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Text Scale + Corner Radius */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-800">Global Text Size</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {FONT_SCALE_OPTIONS.map((scale) => {
                    const isSelected = appearance.fontScale === scale.id;
                    return (
                      <button
                        key={scale.id}
                        type="button"
                        onClick={() =>
                          onChangeAppearance({ ...appearance, fontScale: scale.id })
                        }
                        aria-pressed={isSelected}
                        className={`px-2.5 py-1.5 text-xs font-semibold rounded-xs border transition-colors cursor-pointer flex items-center justify-between ${
                          isSelected
                            ? 'bg-[#0b1b3d] text-white border-[#0b1b3d]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span>{scale.label}</span>
                        <span className="text-[10px] font-mono opacity-80">
                          {scale.percentLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-bold text-slate-800">Corner Style</div>
                <div className="flex flex-col gap-1.5">
                  {RADIUS_STYLE_OPTIONS.map((radius) => {
                    const isSelected = appearance.radiusStyle === radius.id;
                    return (
                      <button
                        key={radius.id}
                        type="button"
                        onClick={() =>
                          onChangeAppearance({ ...appearance, radiusStyle: radius.id })
                        }
                        aria-pressed={isSelected}
                        className={`px-2.5 py-1.5 text-xs font-semibold rounded-xs border transition-colors cursor-pointer flex items-center justify-between ${
                          isSelected
                            ? 'bg-[#0b1b3d] text-white border-[#0b1b3d]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        <span>{radius.label}</span>
                        <span
                          className="w-4 h-3 border border-current opacity-80"
                          style={{ borderRadius: radius.sm }}
                          aria-hidden="true"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Live Theme Preview Widget */}
          <div className="bg-white border border-slate-200 rounded-sm p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <Sparkles className="w-3.5 h-3.5 text-[#0b1b3d]" />
                <span>Live Workspace Preview</span>
              </div>
              <span className="text-[11px] text-slate-500 font-mono">
                {activeUiFont.label} · {activeMonoFont.label}
              </span>
            </div>

            <div
              className="border border-slate-200 overflow-hidden flex h-44"
              style={{
                backgroundColor: appearance.canvasBg,
                borderRadius: previewRadius,
                fontFamily: activeUiFont.cssStack,
              }}
            >
              {/* Mini Sidebar */}
              <div
                className="w-32 p-2.5 flex flex-col justify-between shrink-0"
                style={{
                  backgroundColor: appearance.sidebarBg,
                  color: getContrastForeground(appearance.sidebarBg),
                }}
              >
                <div className="space-y-2">
                  <div className="text-[11px] font-bold tracking-wider uppercase flex items-center gap-1">
                    <span>MAINETTI</span>
                    <span style={{ color: appearance.accentColor }}>●</span>
                  </div>
                  <div className="space-y-1 text-[10px]">
                    <div
                      className="px-2 py-1 font-semibold border-l-2"
                      style={{
                        backgroundColor: 'rgba(255,255,255,0.12)',
                        borderLeftColor: appearance.accentColor,
                        borderRadius: previewRadius,
                      }}
                    >
                      Dashboard
                    </div>
                    <div className="px-2 py-1 opacity-75">TC Master</div>
                    <div className="px-2 py-1 opacity-75">Mass Balance</div>
                  </div>
                </div>
                <div
                  className="px-2 py-1 text-[10px] font-semibold text-center"
                  style={{
                    backgroundColor: appearance.primaryColor,
                    color: getContrastForeground(appearance.primaryColor),
                    borderRadius: previewRadius,
                  }}
                >
                  Sync Data
                </div>
              </div>

              {/* Mini Main Area */}
              <div className="flex-1 p-3 flex flex-col justify-between min-w-0">
                <div
                  className="px-2.5 py-1.5 border border-black/10 flex items-center justify-between"
                  style={{
                    backgroundColor: appearance.surfaceBg,
                    color: appearance.textColor,
                    borderRadius: previewRadius,
                  }}
                >
                  <span className="text-xs font-bold truncate">Executive Overview</span>
                  <span
                    className="px-2 py-0.5 text-[10px] font-semibold"
                    style={{
                      backgroundColor: appearance.primaryColor,
                      color: getContrastForeground(appearance.primaryColor),
                      borderRadius: previewRadius,
                    }}
                  >
                    Primary Action
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div
                    className="p-2 border border-black/10"
                    style={{
                      backgroundColor: appearance.surfaceBg,
                      color: appearance.textColor,
                      borderRadius: previewRadius,
                    }}
                  >
                    <div className="text-[10px] opacity-70">Certified PIs</div>
                    <div
                      className="text-sm font-bold tabular-nums mt-0.5"
                      style={{ fontFamily: activeMonoFont.cssStack }}
                    >
                      141 / 141
                    </div>
                  </div>
                  <div
                    className="p-2 border border-black/10"
                    style={{
                      backgroundColor: appearance.surfaceBg,
                      color: appearance.textColor,
                      borderRadius: previewRadius,
                    }}
                  >
                    <div className="text-[10px] opacity-70">Stock Balance</div>
                    <div
                      className="text-sm font-bold tabular-nums mt-0.5"
                      style={{
                        fontFamily: activeMonoFont.cssStack,
                        color: appearance.accentColor,
                      }}
                    >
                      116,693 kg
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
