import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import {
  AppTheme,
  BUILT_IN_THEMES,
  DEFAULT_DARK_THEME_ID,
  DEFAULT_LIGHT_THEME_ID,
} from '../models/themes.model';

export type ThemeMode = 'system' | 'fixed';

export interface ThemeSelection {
  mode: ThemeMode;
  themeId: string;
  lightId: string;
  darkId: string;
}

const STORAGE_KEY = 'tc-theme-selection';
const LEGACY_STORAGE_KEY = 'color-scheme';

/**
 * Manages Task Commander's full multi-theme system (inspired by files-and-folders-tauri):
 * - Supports "Follow system" (auto-switching between preferred Light & Dark themes) or any fixed theme.
 * - Supports instant live `preview` while browsing the Theme Picker (Esc reverts cleanly).
 * - Syncs CSS custom properties on `:root`, `<meta name="color-scheme">`, and `html[data-theme]`
 *   (including all `@guiexpert/table` variables).
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly mediaQuery =
    typeof window !== 'undefined' ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  readonly themes = signal<readonly AppTheme[]>(BUILT_IN_THEMES).asReadonly();
  readonly systemDark = signal<boolean>(this.mediaQuery?.matches ?? true);
  readonly selection = signal<ThemeSelection>(this.loadSelection());

  /** Transient live preview shown while hovering / arrowing through the Theme Picker. */
  readonly preview = signal<AppTheme | null>(null);

  readonly active = computed<AppTheme>(() => {
    const sel = this.selection();
    if (sel.mode === 'system') {
      const targetId = this.systemDark() ? sel.darkId : sel.lightId;
      return this.find(targetId) ?? this.fallbackTheme(this.systemDark());
    }
    return this.find(sel.themeId) ?? this.fallbackTheme(this.systemDark());
  });

  readonly rendered = computed<AppTheme>(() => this.preview() ?? this.active());
  readonly isDark = computed<boolean>(() => this.rendered().dark);

  constructor() {
    effect(() => {
      this.applyThemeToDocument(this.rendered(), this.selection().mode === 'system' && !this.preview());
    });

    if (this.mediaQuery) {
      const onMediaChange = (evt: MediaQueryListEvent) => {
        this.systemDark.set(evt.matches);
      };
      this.mediaQuery.addEventListener('change', onMediaChange);
      this.destroyRef.onDestroy(() => {
        this.mediaQuery?.removeEventListener('change', onMediaChange);
      });
    }

    if (typeof window !== 'undefined') {
      const onStorage = (evt: StorageEvent) => {
        if (evt.key === STORAGE_KEY || evt.key === null) {
          this.selection.set(this.loadSelection());
        }
      };
      window.addEventListener('storage', onStorage);
      this.destroyRef.onDestroy(() => {
        window.removeEventListener('storage', onStorage);
      });
    }
  }

  find(id: string): AppTheme | undefined {
    return this.themes().find((t) => t.id === id);
  }

  select(id: string): void {
    const found = this.find(id);
    if (!found) return;
    const prev = this.selection();
    const next: ThemeSelection = {
      ...prev,
      mode: 'fixed',
      themeId: found.id,
      lightId: found.dark ? prev.lightId : found.id,
      darkId: found.dark ? found.id : prev.darkId,
    };
    this.selection.set(next);
    this.saveSelection(next);
  }

  followSystem(): void {
    const prev = this.selection();
    const next: ThemeSelection = { ...prev, mode: 'system' };
    this.selection.set(next);
    this.saveSelection(next);
  }

  /** Quick 1-click Light/Dark flip from the header button. */
  toggle(): void {
    const cur = this.rendered();
    const targetDark = !cur.dark;
    const sel = this.selection();
    if (targetDark === this.systemDark()) {
      this.followSystem();
    } else {
      this.select(targetDark ? sel.darkId : sel.lightId);
    }
  }

  private fallbackTheme(dark: boolean): AppTheme {
    return (
      this.find(dark ? DEFAULT_DARK_THEME_ID : DEFAULT_LIGHT_THEME_ID) ?? BUILT_IN_THEMES[0]
    );
  }

  private loadSelection(): ThemeSelection {
    const defaults: ThemeSelection = {
      mode: 'system',
      themeId: DEFAULT_DARK_THEME_ID,
      lightId: DEFAULT_LIGHT_THEME_ID,
      darkId: DEFAULT_DARK_THEME_ID,
    };

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ThemeSelection>;
        return {
          mode: parsed.mode === 'fixed' ? 'fixed' : 'system',
          themeId: typeof parsed.themeId === 'string' && this.find(parsed.themeId)
            ? parsed.themeId
            : defaults.themeId,
          lightId: typeof parsed.lightId === 'string' && this.find(parsed.lightId)
            ? parsed.lightId
            : defaults.lightId,
          darkId: typeof parsed.darkId === 'string' && this.find(parsed.darkId)
            ? parsed.darkId
            : defaults.darkId,
        };
      }

      // Migrate legacy light/dark override if present
      const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (legacy === 'light' || legacy === 'dark') {
        return {
          ...defaults,
          mode: 'fixed',
          themeId: legacy === 'dark' ? DEFAULT_DARK_THEME_ID : DEFAULT_LIGHT_THEME_ID,
        };
      }
    } catch {
      // Ignore storage access errors
    }

    return defaults;
  }

  private saveSelection(sel: ThemeSelection): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sel));
      if (sel.mode === 'system') {
        localStorage.removeItem(LEGACY_STORAGE_KEY);
      } else {
        const theme = this.find(sel.themeId);
        localStorage.setItem(LEGACY_STORAGE_KEY, theme?.dark ? 'dark' : 'light');
      }
    } catch {
      // Ignore storage access errors
    }
  }

  private applyThemeToDocument(theme: AppTheme, isSystemMode: boolean): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const t = theme.tokens;

    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (meta) {
      meta.content = isSystemMode ? 'light dark' : theme.dark ? 'dark' : 'light';
    }
    root.dataset['theme'] = theme.dark ? 'dark' : 'light';
    root.dataset['themeId'] = theme.id;
    root.dataset['themeGroup'] = theme.group;

    const mix = (a: string, pct: number, b: string) => `color-mix(in oklab, ${a} ${pct}%, ${b})`;
    const soft = theme.dark ? 16 : 12;
    const softStrong = theme.dark ? 26 : 20;
    const ring = theme.dark ? 38 : 32;
    const tableHeaderBg = mix(t.bg, 78, t.surface);
    const tableRowBorder = mix(t.border, 52, 'transparent');

    const vars: readonly [string, string][] = [
      ['--surface-canvas', t.bg],
      ['--surface-header', mix(t.bg, 86, 'transparent')],
      ['--surface-card', mix(t.surface, 94, 'transparent')],
      ['--surface-card-solid', t.surface],
      ['--surface-subcard', mix(t.bg, 54, t.surface)],
      ['--surface-elevated', t.surfaceRaised],
      ['--surface-pill', mix(t.bg, 72, t.surface)],
      ['--surface-input', mix(t.bg, 66, t.surface)],
      ['--surface-hover', mix(t.surfaceRaised, 82, 'transparent')],
      ['--border-subtle', mix(t.border, 72, 'transparent')],
      ['--border-strong', t.border],
      ['--grid-line', mix(t.border, 52, 'transparent')],
      ['--text-primary', t.text],
      ['--text-secondary', mix(t.text, 82, t.muted)],
      ['--text-muted', t.muted],
      ['--text-faint', mix(t.muted, 70, t.bg)],
      ['--accent-color', t.accent],
      ['--accent-contrast', t.accentContrast],
      ['--accent-cyan', t.accent],
      ['--accent-violet', t.accentSecondary],
      ['--accent-emerald', t.success],
      ['--accent-amber', t.warning],
      ['--accent-rose', t.danger],
      ['--accent-teal', mix(t.success, 64, t.accent)],
      ['--accent-soft', mix(t.accent, soft, 'transparent')],
      ['--accent-soft-strong', mix(t.accent, softStrong, 'transparent')],
      ['--accent-border', mix(t.accent, ring, 'transparent')],
      ['--secondary-soft', mix(t.accentSecondary, soft, 'transparent')],
      ['--success-soft', mix(t.success, soft, 'transparent')],
      ['--success-border', mix(t.success, ring, 'transparent')],
      ['--warning-soft', mix(t.warning, soft, 'transparent')],
      ['--warning-border', mix(t.warning, ring, 'transparent')],
      ['--danger-soft', mix(t.danger, soft, 'transparent')],
      ['--danger-soft-strong', mix(t.danger, softStrong, 'transparent')],
      ['--danger-border', mix(t.danger, ring, 'transparent')],
      ['--danger-contrast', theme.dark ? '#170609' : '#ffffff'],
      ['--selection-bg', t.selectionBg],
      ['--selection-text', t.selectionText],
      ['--scrollbar-track', t.surface],
      ['--scrollbar-thumb', mix(t.border, 85, t.muted)],
      [
        '--card-shadow',
        theme.dark
          ? `0 10px 26px -14px ${mix('black', 72, t.bg)}, inset 0 1px 0 ${mix(t.text, 6, 'transparent')}`
          : `0 6px 20px -10px ${mix(t.text, 13, 'transparent')}, 0 1px 2px ${mix(t.text, 6, 'transparent')}`,
      ],
      [
        '--card-shadow-hover',
        theme.dark
          ? `0 14px 32px -14px ${mix('black', 78, t.bg)}, 0 0 0 1px ${mix(t.accent, 28, 'transparent')}, inset 0 1px 0 ${mix(t.text, 9, 'transparent')}`
          : `0 12px 26px -10px ${mix(t.text, 16, 'transparent')}, 0 0 0 1px ${mix(t.accent, 28, 'transparent')}`,
      ],
      [
        '--shell-ambient',
        `radial-gradient(64rem 28rem at 12% -6%, ${mix(t.accent, theme.dark ? 8 : 7, 'transparent')}, transparent 62%), radial-gradient(54rem 26rem at 88% -8%, ${mix(t.accentSecondary, theme.dark ? 7 : 6, 'transparent')}, transparent 62%)`,
      ],
      ['--ge-table-bg', t.surface],
      ['--ge-table-border', t.border],
      ['--ge-table-row-odd-bg', t.surface],
      ['--ge-table-row-even-bg', mix(t.surface, 88, t.bg)],
      ['--ge-table-hover-row-bg', t.selectionBg],
      ['--ge-table-focus-border', t.accent],
      ['--ge-table-column-resize-handle-border', t.accent],
      ['--ge-table-color-col-resize-handle-hover-bg', t.accent],
    ];

    for (const [k, v] of vars) {
      root.style.setProperty(k, v);
    }

    for (const side of ['west', 'center', 'east'] as const) {
      root.style.setProperty(`--ge-table-header-${side}-bg`, tableHeaderBg);
      root.style.setProperty(`--ge-table-header-${side}-text`, t.muted);
      root.style.setProperty(`--ge-table-header-${side}-horizontal-border`, t.border);
      root.style.setProperty(`--ge-table-body-${side}-bg`, t.surface);
      root.style.setProperty(`--ge-table-body-${side}-text`, t.text);
      root.style.setProperty(`--ge-table-body-${side}-horizontal-border`, tableRowBorder);
      root.style.setProperty(`--ge-table-body-${side}-selected-range-bg`, t.selectionBg);
      root.style.setProperty(`--ge-table-body-${side}-selected-range-text`, t.selectionText);
    }
  }
}
