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

    // Task Commander semantic tokens
    root.style.setProperty('--surface-canvas', t.bg);
    root.style.setProperty('--surface-header', `color-mix(in srgb, ${t.bg} 88%, transparent)`);
    root.style.setProperty('--surface-card', `color-mix(in srgb, ${t.surface} 92%, transparent)`);
    root.style.setProperty('--surface-card-solid', t.surface);
    root.style.setProperty('--surface-subcard', `color-mix(in srgb, ${t.bg} 62%, ${t.surface})`);
    root.style.setProperty('--surface-elevated', t.surfaceRaised);
    root.style.setProperty('--surface-pill', `color-mix(in srgb, ${t.bg} 78%, ${t.surface})`);
    root.style.setProperty('--surface-input', `color-mix(in srgb, ${t.bg} 70%, ${t.surface})`);
    root.style.setProperty('--surface-hover', `color-mix(in srgb, ${t.surfaceRaised} 78%, transparent)`);

    root.style.setProperty('--border-subtle', `color-mix(in srgb, ${t.border} 78%, transparent)`);
    root.style.setProperty('--border-strong', t.border);

    root.style.setProperty('--text-primary', t.text);
    root.style.setProperty('--text-secondary', `color-mix(in srgb, ${t.text} 82%, ${t.muted})`);
    root.style.setProperty('--text-muted', t.muted);
    root.style.setProperty('--text-faint', `color-mix(in srgb, ${t.muted} 68%, ${t.bg})`);

    root.style.setProperty('--accent-color', t.accent);
    root.style.setProperty('--accent-cyan', t.accent);
    root.style.setProperty('--accent-violet', t.accentSecondary);
    root.style.setProperty('--accent-emerald', t.success);
    root.style.setProperty('--accent-amber', t.warning);
    root.style.setProperty('--accent-rose', t.danger);

    root.style.setProperty('--scrollbar-track', t.surface);
    root.style.setProperty('--scrollbar-thumb', t.border);

    // Sync @guiexpert/table CSS variables dynamically with the active/previewed theme
    root.style.setProperty('--ge-table-bg', t.surface);
    root.style.setProperty('--ge-table-header-west-bg', t.bg);
    root.style.setProperty('--ge-table-header-center-bg', t.bg);
    root.style.setProperty('--ge-table-header-east-bg', t.bg);
    root.style.setProperty('--ge-table-header-west-text', t.muted);
    root.style.setProperty('--ge-table-header-center-text', t.muted);
    root.style.setProperty('--ge-table-header-east-text', t.muted);
    root.style.setProperty('--ge-table-header-west-horizontal-border', t.border);
    root.style.setProperty('--ge-table-header-center-horizontal-border', t.border);
    root.style.setProperty('--ge-table-header-east-horizontal-border', t.border);

    root.style.setProperty('--ge-table-body-west-bg', t.surface);
    root.style.setProperty('--ge-table-body-center-bg', t.surface);
    root.style.setProperty('--ge-table-body-east-bg', t.surface);
    root.style.setProperty('--ge-table-body-west-text', t.text);
    root.style.setProperty('--ge-table-body-center-text', t.text);
    root.style.setProperty('--ge-table-body-east-text', t.text);
    root.style.setProperty(
      '--ge-table-body-west-horizontal-border',
      `color-mix(in srgb, ${t.border} 55%, transparent)`,
    );
    root.style.setProperty(
      '--ge-table-body-center-horizontal-border',
      `color-mix(in srgb, ${t.border} 55%, transparent)`,
    );
    root.style.setProperty(
      '--ge-table-body-east-horizontal-border',
      `color-mix(in srgb, ${t.border} 55%, transparent)`,
    );

    root.style.setProperty('--ge-table-border', t.border);
    root.style.setProperty('--ge-table-row-odd-bg', t.surface);
    root.style.setProperty('--ge-table-row-even-bg', `color-mix(in srgb, ${t.surface} 86%, ${t.bg})`);
    root.style.setProperty('--ge-table-hover-row-bg', t.selectionBg);
    root.style.setProperty('--ge-table-body-west-selected-range-bg', t.selectionBg);
    root.style.setProperty('--ge-table-body-center-selected-range-bg', t.selectionBg);
    root.style.setProperty('--ge-table-body-east-selected-range-bg', t.selectionBg);
    root.style.setProperty('--ge-table-body-west-selected-range-text', t.selectionText);
    root.style.setProperty('--ge-table-body-center-selected-range-text', t.selectionText);
    root.style.setProperty('--ge-table-body-east-selected-range-text', t.selectionText);
    root.style.setProperty('--ge-table-focus-border', t.accent);
    root.style.setProperty('--ge-table-column-resize-handle-border', t.accent);
    root.style.setProperty('--ge-table-color-col-resize-handle-hover-bg', t.accent);
  }
}
