import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { AppTheme, ThemeGroup } from '../../models/themes.model';
import { ThemeService } from '../../services/theme.service';
import { closeAnimatedDialog } from '../../utils/top-layer-dialog';
import { ThemeThumbComponent } from './theme-thumb.component';

interface PickerCard {
  readonly id: string;
  readonly name: string;
  readonly dark: boolean;
  readonly group: ThemeGroup | 'system';
}

interface PickerSection {
  readonly group: ThemeGroup | 'system';
  readonly label: string;
  readonly cards: readonly PickerCard[];
}

const FALLBACK_COLUMNS = 4;

/**
 * Colour scheme picker modeled after files-and-folders-tauri (Design 070):
 * - Filter input with live match count (matches name, "hell"/"dunkel", or group).
 * - Grid of live thumbnails, "Dem System folgen" first with a split Light/Dark preview.
 * - Hover / Arrow keys / Click immediately preview the theme on the live app.
 * - Enter / OK persists the selection; Esc / Abbrechen restores the previous theme.
 */
@Component({
  selector: 'tc-theme-picker',
  standalone: true,
  imports: [ThemeThumbComponent],
  templateUrl: './theme-picker.component.html',
  styleUrl: './theme-picker.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ThemePickerComponent {
  private readonly theme = inject(ThemeService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly closed = output<void>();

  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('pickerDialog');
  private readonly filterRef = viewChild<ElementRef<HTMLInputElement>>('filterInput');

  protected readonly filter = signal('');
  protected readonly current = signal<string | null>(null);
  private committed = false;

  protected readonly sections = computed<PickerSection[]>(() => {
    const q = this.filter().trim().toLowerCase();
    const systemCard: PickerCard = {
      id: 'system',
      name: 'Dem System folgen',
      dark: false,
      group: 'system',
    };

    const all: PickerSection[] = [
      { group: 'system', label: 'System', cards: [systemCard] },
      { group: 'modern', label: 'Modern & Editor-Themes', cards: [] },
      { group: 'retro', label: 'Klassiker & Retro', cards: [] },
    ];

    for (const th of this.theme.themes()) {
      const target = all.find((s) => s.group === th.group);
      if (target) {
        (target.cards as PickerCard[]).push({
          id: th.id,
          name: th.name,
          dark: th.dark,
          group: th.group,
        });
      }
    }

    if (!q) return all;

    const terms = q.split(/\s+/).filter(Boolean);
    return all
      .map((section) => ({
        ...section,
        cards: section.cards.filter((card) => {
          const kindWord = card.id === 'system' ? 'system auto hell dunkel' : card.dark ? 'dunkel dark' : 'hell light';
          const haystack = `${card.name} ${kindWord} ${section.label}`.toLowerCase();
          return terms.every((term) => haystack.includes(term));
        }),
      }))
      .filter((section) => section.cards.length > 0);
  });

  protected readonly visible = computed(() => this.sections().flatMap((s) => s.cards));
  protected readonly shown = computed(() => this.visible().filter((c) => c.id !== 'system').length);
  protected readonly total = computed(() => this.theme.themes().length);

  protected readonly systemPair = computed(() => {
    const sel = this.theme.selection();
    const light = this.theme.find(sel.lightId);
    const dark = this.theme.find(sel.darkId);
    return light && dark ? { light, dark } : null;
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.theme.preview.set(null));
  }

  open(): void {
    this.committed = false;
    this.filter.set('');
    const sel = this.theme.selection();
    const initialId = sel.mode === 'system' ? 'system' : this.theme.active().id;
    this.current.set(initialId);

    const dialog = this.dialogRef()?.nativeElement;
    if (dialog && !dialog.open) {
      dialog.showModal();
      setTimeout(() => this.focusCurrent(), 0);
    }
  }

  protected themeOf(id: string): AppTheme | undefined {
    return this.theme.find(id);
  }

  protected optionId(id: string): string {
    return `tc-theme-option-${id}`;
  }

  protected onFilter(value: string): void {
    this.filter.set(value);
    const cards = this.visible();
    if (cards.length > 0 && !cards.some((c) => c.id === this.current())) {
      this.tryTheme(cards[0].id);
    }
  }

  protected clearFilter(): void {
    this.onFilter('');
    this.focusFilter();
  }

  protected onFilterKey(evt: KeyboardEvent): void {
    if (evt.key === 'ArrowDown' && this.visible().length > 0) {
      evt.preventDefault();
      this.focusCurrent();
    } else if (evt.key === 'Enter') {
      evt.preventDefault();
      this.ok();
    }
  }

  protected onGridKey(evt: KeyboardEvent): void {
    const cards = this.visible();
    if (cards.length === 0) return;

    const i = cards.findIndex((c) => c.id === this.current());
    const cols = this.columns();
    const move: Record<string, number> = {
      ArrowRight: 1,
      ArrowLeft: -1,
      ArrowDown: cols,
      ArrowUp: -cols,
    };

    if (evt.key in move) {
      evt.preventDefault();
      if (evt.key === 'ArrowUp' && i >= 0 && i < cols) {
        this.focusFilter();
        return;
      }
      const next = Math.min(cards.length - 1, Math.max(0, (i < 0 ? 0 : i) + move[evt.key]));
      this.tryTheme(cards[next]?.id ?? null);
      this.focusCurrent();
    } else if (evt.key === 'Home' || evt.key === 'End') {
      evt.preventDefault();
      this.tryTheme(cards[evt.key === 'Home' ? 0 : cards.length - 1]?.id ?? null);
      this.focusCurrent();
    } else if (evt.key === 'Enter' && !evt.repeat) {
      evt.preventDefault();
      this.ok();
    } else if (
      evt.key.length === 1 &&
      evt.key !== ' ' &&
      !evt.ctrlKey &&
      !evt.metaKey &&
      !evt.altKey
    ) {
      evt.preventDefault();
      this.onFilter(this.filter() + evt.key);
      this.focusFilter();
    }
  }

  protected onHover(id: string): void {
    this.theme.preview.set(this.draftOf(id));
  }

  protected onHoverLeave(): void {
    const cur = this.current();
    this.theme.preview.set(cur ? this.draftOf(cur) : null);
  }

  protected choose(id: string): void {
    this.tryTheme(id);
    this.focusCurrent();
  }

  protected ok(): void {
    const id = this.current();
    if (!id) return;
    this.committed = true;
    this.theme.preview.set(null);
    if (id === 'system') {
      this.theme.followSystem();
    } else {
      this.theme.select(id);
    }
    void closeAnimatedDialog(this.dialogRef()?.nativeElement, 'ok');
  }

  protected cancel(): void {
    this.committed = false;
    this.theme.preview.set(null);
    void closeAnimatedDialog(this.dialogRef()?.nativeElement, 'cancel');
  }

  protected onDialogCancel(event: Event): void {
    event.preventDefault();
    this.cancel();
  }

  protected onDialogClose(): void {
    if (!this.committed) {
      this.theme.preview.set(null);
    }
    this.closed.emit();
  }

  private tryTheme(id: string | null): void {
    this.current.set(id);
    this.theme.preview.set(id ? this.draftOf(id) : null);
  }

  private draftOf(id: string): AppTheme | null {
    if (id !== 'system') {
      return this.theme.find(id) ?? null;
    }
    const pair = this.systemPair();
    return pair ? (this.theme.systemDark() ? pair.dark : pair.light) : null;
  }

  private columns(): number {
    const cards = [...this.host.nativeElement.querySelectorAll<HTMLElement>('.tp-cards .tp-card')];
    const first = cards.find((c) => c.dataset['id'] !== 'system');
    if (!first) return FALLBACK_COLUMNS;
    const top = first.offsetTop;
    const row = cards.filter((c) => c.dataset['id'] !== 'system' && c.offsetTop === top);
    return row.length > 0 ? row.length : FALLBACK_COLUMNS;
  }

  private focusCurrent(): void {
    const id = this.current();
    const el = id
      ? this.host.nativeElement.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`)
      : null;
    el?.focus();
    el?.scrollIntoView?.({ block: 'nearest' });
  }

  private focusFilter(): void {
    this.filterRef()?.nativeElement.focus();
  }
}
