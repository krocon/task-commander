import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { AppTheme } from '../../models/themes.model';

/**
 * Miniature preview of a Task Commander colour scheme drawn purely from its tokens
 * (no image assets needed): header + active tab, 2 metric tiles with bars, and a mini process table.
 */
@Component({
  selector: 'tc-theme-thumb',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', '[style]': 'hostVars()' },
  template: `
    <div class="t-shell">
      <div class="t-header">
        <span class="t-logo"></span>
        <span class="t-tab t-tab--active"></span>
        <span class="t-tab"></span>
      </div>
      <div class="t-cards">
        <div class="t-card">
          <span class="t-dot t-dot--accent"></span>
          <span class="t-line w60"></span>
          <span class="t-bar"><span class="t-bar-fill t-fill--accent w70"></span></span>
        </div>
        <div class="t-card">
          <span class="t-dot t-dot--secondary"></span>
          <span class="t-line w45"></span>
          <span class="t-bar"><span class="t-bar-fill t-fill--success w55"></span></span>
        </div>
      </div>
      <div class="t-rows">
        <div class="t-row t-row--sel">
          <span class="t-line w50"></span>
          <span class="t-chip t-fill--warning"></span>
        </div>
        <div class="t-row">
          <span class="t-line w40"></span>
          <span class="t-chip t-fill--accent"></span>
        </div>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      height: 100%;
      overflow: hidden;
      border-radius: 0.45rem;
      border: 1px solid var(--th-border);
      background: var(--th-bg);
    }
    .t-shell {
      display: grid;
      grid-template-rows: 14px 1fr 22px;
      gap: 4px;
      height: 100%;
      padding: 4px;
      box-sizing: border-box;
    }
    .t-header {
      display: flex;
      align-items: center;
      gap: 5px;
      padding: 0 4px;
      border-radius: 3px;
      background: var(--th-surface);
      border: 1px solid var(--th-border);
    }
    .t-logo {
      width: 7px;
      height: 7px;
      border-radius: 2px;
      background: var(--th-accent);
    }
    .t-tab {
      width: 18px;
      height: 3px;
      border-radius: 2px;
      background: var(--th-muted);
      opacity: 0.5;
    }
    .t-tab--active {
      background: var(--th-accent);
      opacity: 1;
    }
    .t-cards {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px;
    }
    .t-card {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 4px;
      border-radius: 3px;
      background: var(--th-surface);
      border: 1px solid var(--th-border);
    }
    .t-dot {
      width: 12px;
      height: 3px;
      border-radius: 2px;
    }
    .t-dot--accent { background: var(--th-accent); }
    .t-dot--secondary { background: var(--th-secondary); }
    .t-line {
      height: 3px;
      border-radius: 2px;
      background: var(--th-text);
      opacity: 0.8;
    }
    .t-bar {
      height: 4px;
      width: 100%;
      border-radius: 99px;
      background: var(--th-raised);
      overflow: hidden;
    }
    .t-bar-fill {
      display: block;
      height: 100%;
      border-radius: 99px;
    }
    .t-fill--accent { background: var(--th-accent); }
    .t-fill--success { background: var(--th-success); }
    .t-fill--warning { background: var(--th-warning); }
    .t-rows {
      display: flex;
      flex-direction: column;
      gap: 2px;
      padding: 2px 3px;
      border-radius: 3px;
      background: var(--th-surface);
      border: 1px solid var(--th-border);
    }
    .t-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: 7px;
      padding: 0 3px;
      border-radius: 2px;
    }
    .t-row--sel {
      background: var(--th-sel);
    }
    .t-chip {
      width: 14px;
      height: 3px;
      border-radius: 2px;
      opacity: 0.85;
    }
    .w40 { width: 40%; }
    .w45 { width: 45%; }
    .w50 { width: 50%; }
    .w55 { width: 55%; }
    .w60 { width: 60%; }
    .w70 { width: 70%; }
  `,
})
export class ThemeThumbComponent {
  readonly theme = input.required<AppTheme>();

  protected readonly hostVars = computed(() => {
    const t = this.theme().tokens;
    return {
      '--th-bg': t.bg,
      '--th-surface': t.surface,
      '--th-raised': t.surfaceRaised,
      '--th-text': t.text,
      '--th-muted': t.muted,
      '--th-border': t.border,
      '--th-accent': t.accent,
      '--th-secondary': t.accentSecondary,
      '--th-success': t.success,
      '--th-warning': t.warning,
      '--th-sel': t.selectionBg,
    };
  });
}
