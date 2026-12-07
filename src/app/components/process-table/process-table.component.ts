import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TableSignalComponent } from '@guiexpert/angular-table';
import {
  AreaIdent,
  AreaModelIf,
  CellRendererIf,
  ColumnDef,
  DomServiceIf,
  FalseFn,
  GeMouseEvent,
  px100,
  px110,
  px120,
  px140,
  px160,
  px200,
  px240,
  px90,
  RendererCleanupFnType,
  Size,
  TableApi,
  TableFactory,
  TableModelIf,
  TableOptions,
  TableOptionsIf,
  TrueFn,
} from '@guiexpert/table';
import {
  formatBytes,
  formatDuration,
  formatRate,
  ProcessInfo,
} from '../../models/system-stats.model';
import { closeAnimatedDialog } from '../../utils/top-layer-dialog';

export interface KillProcessRequest {
  pid: number;
  name: string;
  force: boolean;
}

export type ProcessViewMode = 'flat' | 'tree' | 'grouped';

interface DisplayProcessRow extends ProcessInfo {
  /** Tree indentation depth (0 for flat/root) */
  _depth: number;
  /** Group header metadata when in grouped mode */
  _isGroup?: boolean;
  _groupKey?: string;
  _groupCount?: number;
  _groupExpanded?: boolean;
  _hasChildren?: boolean;
  /** Combined disk I/O rate for sorting */
  diskIoTotal: number;
}

const textCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

class PidCellRenderer implements CellRendererIf {
  render(
    cellDiv: HTMLDivElement,
    rowIndex: number,
    _columnIndex: number,
    _areaIdent: AreaIdent,
    areaModel: AreaModelIf,
    cellValue: unknown,
    domService: DomServiceIf,
  ): RendererCleanupFnType | undefined {
    const row = areaModel.getRowByIndex(rowIndex) as DisplayProcessRow | undefined;
    const span = domService.createElement<HTMLSpanElement>('span');
    domService.addClass(span, 'tc-cell-pid');
    const text = row?._isGroup ? `(${row._groupCount ?? 0})` : String(cellValue ?? '');
    domService.appendChild(span, domService.createText(text));
    domService.appendChild(cellDiv, span);
    return undefined;
  }
}

class NameCellRenderer implements CellRendererIf {
  constructor(private readonly onToggleGroup: (groupKey: string) => void) {}

  render(
    cellDiv: HTMLDivElement,
    rowIndex: number,
    _columnIndex: number,
    _areaIdent: AreaIdent,
    areaModel: AreaModelIf,
    cellValue: unknown,
    domService: DomServiceIf,
  ): RendererCleanupFnType | undefined {
    const row = areaModel.getRowByIndex(rowIndex) as DisplayProcessRow | undefined;
    const text = String(cellValue ?? '');
    const wrap = domService.createElement<HTMLDivElement>('div');
    domService.addClass(wrap, 'tc-cell-name');
    if (row?._isGroup) {
      domService.addClass(wrap, 'tc-cell-name--group');
    }

    const depth = row?._depth ?? 0;
    if (depth > 0) {
      domService.setStyle(wrap, 'paddingLeft', `${12 + Math.min(depth, 6) * 16}px`);
      const branch = domService.createElement<HTMLSpanElement>('span');
      domService.addClass(branch, 'tc-tree-branch');
      domService.appendChild(branch, domService.createText('└ '));
      domService.appendChild(wrap, branch);
    }

    let cleanup: RendererCleanupFnType | undefined;
    if (row?._isGroup && row._groupKey) {
      const btn = domService.createElement<HTMLButtonElement>('button');
      domService.setAttribute(btn, 'type', 'button');
      domService.setAttribute(btn, 'tabindex', '-1');
      domService.addClass(btn, 'tc-group-toggle');
      domService.appendChild(btn, domService.createText(row._groupExpanded ? '▾' : '▸'));
      const key = row._groupKey;
      const onClick = (evt: MouseEvent) => {
        evt.stopPropagation();
        this.onToggleGroup(key);
      };
      btn.addEventListener('click', onClick);
      cleanup = () => btn.removeEventListener('click', onClick);
      domService.appendChild(wrap, btn);
    }

    const label = domService.createElement<HTMLSpanElement>('span');
    domService.addClass(label, 'tc-cell-name-text');
    domService.setAttribute(label, 'title', row?.command ? `${text} — ${row.command}` : text);
    domService.appendChild(label, domService.createText(text));
    domService.appendChild(wrap, label);

    if (row?._isGroup && row._groupCount) {
      const badge = domService.createElement<HTMLSpanElement>('span');
      domService.addClass(badge, 'tc-group-count');
      domService.appendChild(badge, domService.createText(`${row._groupCount}`));
      domService.appendChild(wrap, badge);
    }

    domService.appendChild(cellDiv, wrap);
    return cleanup;
  }
}

class CpuBarCellRenderer implements CellRendererIf {
  constructor(private readonly getMaxCpu: () => number) {}

  render(
    cellDiv: HTMLDivElement,
    _rowIndex: number,
    _columnIndex: number,
    _areaIdent: AreaIdent,
    _areaModel: AreaModelIf,
    cellValue: unknown,
    domService: DomServiceIf,
  ): RendererCleanupFnType | undefined {
    const value = typeof cellValue === 'number' && Number.isFinite(cellValue) ? cellValue : 0;
    const maxCpu = Math.max(25, this.getMaxCpu());
    const pct = value > 0 ? Math.min(94, Math.max(2, (value / maxCpu) * 94)) : 0;

    const wrap = domService.createElement<HTMLDivElement>('div');
    domService.addClass(wrap, 'tc-bar-cell');

    if (pct > 0) {
      const bar = domService.createElement<HTMLDivElement>('div');
      domService.addClass(bar, 'tc-bar-fill');
      if (value >= 50) {
        domService.addClass(bar, 'tc-bar-fill--cpu-high');
      } else if (value >= 15) {
        domService.addClass(bar, 'tc-bar-fill--cpu-mid');
      } else {
        domService.addClass(bar, 'tc-bar-fill--cpu-low');
      }
      domService.setStyle(bar, 'width', `${pct.toFixed(1)}%`);
      domService.appendChild(wrap, bar);
    }

    const label = domService.createElement<HTMLSpanElement>('span');
    domService.addClass(label, 'tc-bar-label');
    if (value >= 50) {
      domService.addClass(label, 'tc-bar-label--high');
    } else if (value >= 15) {
      domService.addClass(label, 'tc-bar-label--mid');
    }
    domService.appendChild(label, domService.createText(`${value.toFixed(1)}%`));
    domService.appendChild(wrap, label);
    domService.appendChild(cellDiv, wrap);
    return undefined;
  }
}

class RamBarCellRenderer implements CellRendererIf {
  constructor(private readonly getMaxBytes: () => number) {}

  render(
    cellDiv: HTMLDivElement,
    _rowIndex: number,
    _columnIndex: number,
    _areaIdent: AreaIdent,
    _areaModel: AreaModelIf,
    cellValue: unknown,
    domService: DomServiceIf,
  ): RendererCleanupFnType | undefined {
    const bytes = typeof cellValue === 'number' && Number.isFinite(cellValue) ? cellValue : 0;
    const maxBytes = Math.max(1, this.getMaxBytes());
    const pct = bytes > 0 ? Math.min(94, Math.max(2, (bytes / maxBytes) * 94)) : 0;

    const wrap = domService.createElement<HTMLDivElement>('div');
    domService.addClass(wrap, 'tc-bar-cell');

    if (pct > 0) {
      const bar = domService.createElement<HTMLDivElement>('div');
      domService.addClass(bar, 'tc-bar-fill');
      domService.addClass(bar, 'tc-bar-fill--ram');
      domService.setStyle(bar, 'width', `${pct.toFixed(1)}%`);
      domService.appendChild(wrap, bar);
    }

    const label = domService.createElement<HTMLSpanElement>('span');
    domService.addClass(label, 'tc-bar-label');
    domService.appendChild(label, domService.createText(formatBytes(bytes)));
    domService.appendChild(wrap, label);
    domService.appendChild(cellDiv, wrap);
    return undefined;
  }
}

class MutedMonoCellRenderer implements CellRendererIf {
  constructor(private readonly formatter?: (v: unknown) => string) {}

  render(
    cellDiv: HTMLDivElement,
    _rowIndex: number,
    _columnIndex: number,
    _areaIdent: AreaIdent,
    _areaModel: AreaModelIf,
    cellValue: unknown,
    domService: DomServiceIf,
  ): RendererCleanupFnType | undefined {
    const text = this.formatter ? this.formatter(cellValue) : String(cellValue ?? '');
    const span = domService.createElement<HTMLSpanElement>('span');
    domService.addClass(span, 'tc-cell-pid');
    domService.setAttribute(span, 'title', text);
    domService.appendChild(span, domService.createText(text));
    domService.appendChild(cellDiv, span);
    return undefined;
  }
}

class StatusCellRenderer implements CellRendererIf {
  render(
    cellDiv: HTMLDivElement,
    rowIndex: number,
    _columnIndex: number,
    _areaIdent: AreaIdent,
    areaModel: AreaModelIf,
    cellValue: unknown,
    domService: DomServiceIf,
  ): RendererCleanupFnType | undefined {
    const row = areaModel.getRowByIndex(rowIndex) as DisplayProcessRow | undefined;
    const wrap = domService.createElement<HTMLDivElement>('div');
    domService.addClass(wrap, 'tc-cell-status');

    const badge = domService.createElement<HTMLSpanElement>('span');
    domService.addClass(badge, 'tc-status-badge');
    domService.appendChild(badge, domService.createText(row?._isGroup ? 'Gruppe' : String(cellValue ?? '')));
    domService.appendChild(wrap, badge);
    domService.appendChild(cellDiv, wrap);
    return undefined;
  }
}

class ActionCellRenderer implements CellRendererIf {
  constructor(private readonly onKill: (proc: ProcessInfo) => void) {}

  render(
    cellDiv: HTMLDivElement,
    rowIndex: number,
    _columnIndex: number,
    _areaIdent: AreaIdent,
    areaModel: AreaModelIf,
    _cellValue: unknown,
    domService: DomServiceIf,
  ): RendererCleanupFnType | undefined {
    const row = areaModel.getRowByIndex(rowIndex) as DisplayProcessRow | undefined;
    const wrap = domService.createElement<HTMLDivElement>('div');
    domService.addClass(wrap, 'tc-cell-action');

    if (!row || row._isGroup) {
      domService.appendChild(cellDiv, wrap);
      return undefined;
    }

    const btn = domService.createElement<HTMLButtonElement>('button');
    domService.setAttribute(btn, 'type', 'button');
    domService.setAttribute(btn, 'tabindex', '-1');
    domService.addClass(btn, 'tc-kill-btn');
    domService.appendChild(btn, domService.createText('Beenden'));

    const onClick = (evt: MouseEvent) => {
      evt.stopPropagation();
      this.onKill(row);
    };
    btn.addEventListener('click', onClick);

    domService.appendChild(wrap, btn);
    domService.appendChild(cellDiv, wrap);
    return () => btn.removeEventListener('click', onClick);
  }
}

@Component({
  selector: 'tc-process-table',
  standalone: true,
  imports: [TableSignalComponent],
  templateUrl: './process-table.component.html',
  styleUrl: './process-table.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProcessTableComponent {
  readonly processes = input.required<ProcessInfo[]>();
  readonly initialSearch = input<string>('');
  readonly killRequested = output<KillProcessRequest>();

  readonly searchQuery = signal<string>('');
  readonly maxRows = signal<number>(1000);
  readonly viewMode = signal<ProcessViewMode>('flat');
  readonly expandedGroups = signal<Set<string>>(new Set());
  readonly selectedProcess = signal<ProcessInfo | null>(null);
  readonly copiedNotice = signal<string | null>(null);
  readonly tableApi = signal<TableApi | undefined>(undefined);

  readonly pendingKill = signal<ProcessInfo | null>(null);
  private readonly confirmDialog = viewChild<ElementRef<HTMLDialogElement>>('confirmDialog');
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');
  private readonly tableHost = viewChild<ElementRef<HTMLDivElement>>('tableHost');

  private readonly densityTier = signal<'comfortable' | 'compact' | 'ultra'>('comfortable');
  private userCustomizedColumns = false;
  private statusAutoHidden = false;

  readonly formatBytes = formatBytes;
  readonly formatRate = formatRate;
  readonly formatDuration = formatDuration;

  private peakCpu = 100;
  private peakMemoryBytes = 1;
  private initialSortApplied = false;

  readonly filteredBase = computed<ProcessInfo[]>(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const list = query
      ? this.processes().filter(
          (p) =>
            p.name.toLowerCase().includes(query) ||
            String(p.pid).includes(query) ||
            p.user.toLowerCase().includes(query) ||
            p.command.toLowerCase().includes(query),
        )
      : this.processes();

    const limit = this.maxRows();
    return limit > 0 && list.length > limit ? list.slice(0, limit) : list;
  });

  readonly displayRows = computed<DisplayProcessRow[]>(() => {
    const base = this.filteredBase();
    const mode = this.viewMode();

    if (mode === 'tree') {
      return this.buildTreeRows(base);
    }
    if (mode === 'grouped') {
      return this.buildGroupedRows(base, this.expandedGroups());
    }
    return base.map((p) => ({
      ...p,
      _depth: 0,
      diskIoTotal: p.diskReadBytesPerSec + p.diskWriteBytesPerSec,
    }));
  });

  readonly tableModel: TableModelIf;
  readonly tableOptions: TableOptionsIf;

  constructor() {
    const columnDefs = [
      ColumnDef.create({
        property: 'pid',
        headerLabel: 'PID',
        width: px90,
        sortable: TrueFn,
        sortComparator: (a: number, b: number) => a - b,
        headerClasses: ['ge-table-text-align-left'],
        bodyRenderer: new PidCellRenderer(),
      }),
      ColumnDef.create({
        property: 'name',
        headerLabel: 'Prozessname',
        width: new Size(1, 'weight'),
        minWidth: px200,
        sortable: TrueFn,
        sortComparator: (a: string, b: string) => textCollator.compare(a, b),
        headerClasses: ['ge-table-text-align-left'],
        bodyRenderer: new NameCellRenderer((groupKey) => this.toggleGroup(groupKey)),
      }),
      ColumnDef.create({
        property: 'user',
        headerLabel: 'Benutzer',
        width: px110,
        sortable: TrueFn,
        isVisible: FalseFn,
        headerClasses: ['ge-table-text-align-left'],
        bodyRenderer: new MutedMonoCellRenderer(),
      }),
      ColumnDef.create({
        property: 'cpuPercent',
        headerLabel: 'CPU %',
        width: px140,
        sortable: TrueFn,
        sortComparator: (a: number, b: number) => a - b,
        headerClasses: ['ge-table-text-align-right'],
        bodyRenderer: new CpuBarCellRenderer(() => this.peakCpu),
      }),
      ColumnDef.create({
        property: 'memoryBytes',
        headerLabel: 'RAM',
        width: px160,
        sortable: TrueFn,
        sortComparator: (a: number, b: number) => a - b,
        headerClasses: ['ge-table-text-align-right'],
        bodyRenderer: new RamBarCellRenderer(() => this.peakMemoryBytes),
      }),
      ColumnDef.create({
        property: 'diskIoTotal',
        headerLabel: 'Disk I/O',
        width: px120,
        sortable: TrueFn,
        isVisible: FalseFn,
        sortComparator: (a: number, b: number) => a - b,
        headerClasses: ['ge-table-text-align-right'],
        bodyRenderer: new MutedMonoCellRenderer((v) => formatRate(Number(v ?? 0))),
      }),
      ColumnDef.create({
        property: 'runTimeSeconds',
        headerLabel: 'Laufzeit',
        width: px100,
        sortable: TrueFn,
        isVisible: FalseFn,
        sortComparator: (a: number, b: number) => a - b,
        headerClasses: ['ge-table-text-align-right'],
        bodyRenderer: new MutedMonoCellRenderer((v) => formatDuration(Number(v ?? 0))),
      }),
      ColumnDef.create({
        property: 'command',
        headerLabel: 'Befehl',
        width: px240,
        sortable: TrueFn,
        isVisible: FalseFn,
        headerClasses: ['ge-table-text-align-left'],
        bodyRenderer: new MutedMonoCellRenderer(),
      }),
      ColumnDef.create({
        property: 'status',
        headerLabel: 'Status',
        width: px110,
        sortable: TrueFn,
        sortComparator: (a: string, b: string) => textCollator.compare(a, b),
        headerClasses: ['ge-table-text-align-left'],
        bodyRenderer: new StatusCellRenderer(),
      }),
      ColumnDef.create({
        property: 'pid',
        headerLabel: 'Aktion',
        width: px110,
        resizable: false,
        movable: false,
        hideable: false,
        headerClasses: ['ge-table-text-align-right'],
        bodyRenderer: new ActionCellRenderer((proc) => this.openKillConfirm(proc)),
      }),
    ];

    this.tableModel = TableFactory.createTableModel({
      rows: [],
      columnDefs,
      defaultRowHeights: {
        header: 36,
        body: 34,
        footer: 0,
      },
    });

    this.tableOptions = {
      ...new TableOptions(),
      hoverRowVisible: true,
      hoverColumnVisible: false,
      verticalBorderVisible: false,
      focusFrame: 'keyboard',
      defaultRowHeights: {
        header: 36,
        body: 34,
        footer: 0,
      },
    };

    // Observe table host size to compact row heights and column widths on smaller windows
    effect((onCleanup) => {
      const hostEl = this.tableHost()?.nativeElement;
      if (!hostEl || typeof ResizeObserver === 'undefined') return;

      const updateTier = (width: number) => {
        const vh = typeof window !== 'undefined' ? window.innerHeight : 900;
        if (width > 0 && width < 660) {
          this.densityTier.set('ultra');
        } else if ((width > 0 && width < 900) || vh < 740) {
          this.densityTier.set('compact');
        } else {
          this.densityTier.set('comfortable');
        }
      };

      updateTier(hostEl.clientWidth);
      const ro = new ResizeObserver((entries) => {
        const w = entries[0]?.contentRect.width ?? hostEl.clientWidth;
        updateTier(w);
      });
      ro.observe(hostEl);

      const onWindowResize = () => updateTier(hostEl.clientWidth);
      window.addEventListener('resize', onWindowResize);

      onCleanup(() => {
        ro.disconnect();
        window.removeEventListener('resize', onWindowResize);
      });
    });

    // Apply density tier changes dynamically to the GuiExpert table model
    effect(() => {
      const api = this.tableApi();
      const tier = this.densityTier();
      if (!api) return;
      this.applyTableDensity(api, tier);
    });

    // Sync initial search filter passed from parent (e.g. clicking a Top Process)
    effect(() => {
      const init = this.initialSearch();
      if (init) {
        this.searchQuery.set(init);
      }
    });

    // Keep selected process live-updated
    effect(() => {
      const sel = this.selectedProcess();
      if (!sel) return;
      const fresh = this.processes().find((p) => p.pid === sel.pid);
      if (fresh) {
        this.selectedProcess.set(fresh);
      }
    });

    // Sync guiexpert-table rows
    effect(() => {
      const api = this.tableApi();
      const rows = this.displayRows();
      const mode = this.viewMode();
      if (!api) return;

      let maxCpu = 25;
      let maxMem = 1;
      for (const proc of rows) {
        if (proc.cpuPercent > maxCpu) maxCpu = proc.cpuPercent;
        if (proc.memoryBytes > maxMem) maxMem = proc.memoryBytes;
      }
      this.peakCpu = maxCpu;
      this.peakMemoryBytes = maxMem;

      if (api.isMouseDown()) {
        return;
      }

      api.setRows(rows);
      if (mode === 'flat') {
        if (!this.initialSortApplied) {
          this.initialSortApplied = true;
          api.sortByColumn('cpuPercent', 'desc');
        } else {
          api.reSort();
        }
      }
      api.repaintHard();
    });
  }

  focusSearch(): void {
    const el = this.searchInput()?.nativeElement;
    if (el) {
      el.focus();
      el.select();
    }
  }

  toggleTreeMode(): void {
    this.viewMode.update((m) => (m === 'tree' ? 'flat' : 'tree'));
  }

  setViewMode(mode: ProcessViewMode): void {
    this.viewMode.set(mode);
  }

  toggleGroup(groupKey: string): void {
    this.expandedGroups.update((prev) => {
      const next = new Set(prev);
      if (next.has(groupKey)) {
        next.delete(groupKey);
      } else {
        next.add(groupKey);
      }
      return next;
    });
  }

  openColumnChooser(event: Event): void {
    const api = this.tableApi();
    const anchor = event.currentTarget as HTMLElement | null;
    if (api && anchor) {
      this.userCustomizedColumns = true;
      api.showColumnChooser(anchor);
    }
  }

  onTableClick(evt: GeMouseEvent): void {
    if (evt.areaIdent !== 'body') return;
    const api = this.tableApi();
    if (!api) return;
    const row = api.getBodyModel().getRowByIndex(evt.rowIndex) as DisplayProcessRow | undefined;
    if (!row) return;
    if (row._isGroup && row._groupKey) {
      this.toggleGroup(row._groupKey);
      return;
    }
    this.selectedProcess.set(row);
  }

  closeDetail(): void {
    this.selectedProcess.set(null);
  }

  async copyText(label: string, value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      this.copiedNotice.set(`${label} kopiert`);
      setTimeout(() => this.copiedNotice.set(null), 1800);
    } catch {
      // Ignore clipboard errors in restricted contexts
    }
  }

  exportSnapshot(format: 'csv' | 'json'): void {
    const rows = this.filteredBase();
    let content: string;
    let mime: string;
    let ext: string;

    if (format === 'json') {
      content = JSON.stringify(rows, null, 2);
      mime = 'application/json;charset=utf-8';
      ext = 'json';
    } else {
      const header = ['PID', 'ParentPID', 'Name', 'User', 'CPU%', 'RAM_Bytes', 'Status', 'Command'];
      const escapeCsv = (val: string | number | null) =>
        `"${String(val ?? '').replaceAll('"', '""')}"`;
      const lines = rows.map((p) =>
        [
          p.pid,
          p.parentPid ?? '',
          p.name,
          p.user,
          p.cpuPercent.toFixed(1),
          p.memoryBytes,
          p.status,
          p.command,
        ]
          .map(escapeCsv)
          .join(','),
      );
      content = [header.join(','), ...lines].join('\n');
      mime = 'text/csv;charset=utf-8';
      ext = 'csv';
    }

    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    a.href = url;
    a.download = `task-commander-processes-${stamp}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.searchQuery.set(target.value);
  }

  onMaxRowsChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    this.maxRows.set(Number(target.value));
  }

  openKillConfirm(proc: ProcessInfo): void {
    this.pendingKill.set(proc);
    const dialog = this.confirmDialog()?.nativeElement;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }

  onDialogCancel(event: Event): void {
    event.preventDefault();
    void this.closeKillDialog('cancel');
  }

  closeKillDialog(action: 'cancel' | 'terminate' | 'force-kill'): void {
    void closeAnimatedDialog(this.confirmDialog()?.nativeElement, action);
  }

  private applyTableDensity(api: TableApi, tier: 'comfortable' | 'compact' | 'ultra'): void {
    const presets = {
      comfortable: { header: 36, body: 34, pid: 82, nameMin: 180, cpu: 128, ram: 144, status: 104, action: 102 },
      compact: { header: 31, body: 28, pid: 68, nameMin: 132, cpu: 96, ram: 104, status: 84, action: 84 },
      ultra: { header: 29, body: 26, pid: 58, nameMin: 112, cpu: 82, ram: 88, status: 78, action: 76 },
    } as const;

    const p = presets[tier];
    const model = api.getTableModel();
    const headerModel = model.getAreaModel('header') as { defaultRowHeight?: number };
    const bodyModel = model.getAreaModel('body') as { defaultRowHeight?: number };

    if (typeof headerModel.defaultRowHeight === 'number') {
      headerModel.defaultRowHeight = p.header;
    }
    if (typeof bodyModel.defaultRowHeight === 'number') {
      bodyModel.defaultRowHeight = p.body;
    }
    const modelWithHeights = model as { defaultRowHeights?: { header: number; body: number } };
    if (modelWithHeights.defaultRowHeights) {
      modelWithHeights.defaultRowHeights.header = p.header;
      modelWithHeights.defaultRowHeights.body = p.body;
    }

    const colDefs = model.getColumnDefs();
    if (colDefs && colDefs.length >= 10) {
      // Indices match columnDefs order: 0=pid, 1=name, 3=cpuPercent, 4=memoryBytes, 8=status, 9=action
      api.setColumnWidth(0, p.pid);
      colDefs[1].minWidth = new Size(p.nameMin, 'px');
      api.setColumnWidth(3, p.cpu);
      api.setColumnWidth(4, p.ram);
      api.setColumnWidth(8, p.status);
      api.setColumnWidth(9, p.action);

      if (!this.userCustomizedColumns) {
        if (tier === 'ultra' && api.isColumnVisible('status')) {
          api.setColumnVisible('status', false);
          this.statusAutoHidden = true;
        } else if (tier !== 'ultra' && this.statusAutoHidden && !api.isColumnVisible('status')) {
          api.setColumnVisible('status', true);
          this.statusAutoHidden = false;
        }
      }
    }

    const clientWidth = this.tableHost()?.nativeElement.clientWidth;
    api.recalcColumnWidths(clientWidth || undefined);
    api.repaintHard();
  }

  onDialogClose(): void {
    const dialog = this.confirmDialog()?.nativeElement;
    const proc = this.pendingKill();
    if (!dialog) return;

    const action = dialog.returnValue;
    dialog.returnValue = '';
    this.pendingKill.set(null);

    if (!proc) return;
    if (action === 'terminate') {
      this.killRequested.emit({ pid: proc.pid, name: proc.name, force: false });
    } else if (action === 'force-kill') {
      this.killRequested.emit({ pid: proc.pid, name: proc.name, force: true });
    }
  }

  private buildTreeRows(list: ProcessInfo[]): DisplayProcessRow[] {
    const byPid = new Map<number, ProcessInfo>();
    const childrenMap = new Map<number, ProcessInfo[]>();

    for (const proc of list) {
      byPid.set(proc.pid, proc);
    }

    const roots: ProcessInfo[] = [];
    for (const proc of list) {
      const ppid = proc.parentPid;
      if (ppid !== null && ppid !== proc.pid && byPid.has(ppid)) {
        const arr = childrenMap.get(ppid) ?? [];
        arr.push(proc);
        childrenMap.set(ppid, arr);
      } else {
        roots.push(proc);
      }
    }

    const sortByLoad = (a: ProcessInfo, b: ProcessInfo) =>
      b.cpuPercent - a.cpuPercent || b.memoryBytes - a.memoryBytes;

    roots.sort(sortByLoad);
    const result: DisplayProcessRow[] = [];
    const visited = new Set<number>();

    const visit = (proc: ProcessInfo, depth: number) => {
      if (visited.has(proc.pid)) return;
      visited.add(proc.pid);
      const kids = childrenMap.get(proc.pid) ?? [];
      result.push({
        ...proc,
        _depth: depth,
        _hasChildren: kids.length > 0,
        diskIoTotal: proc.diskReadBytesPerSec + proc.diskWriteBytesPerSec,
      });
      kids.sort(sortByLoad);
      for (const child of kids) {
        visit(child, depth + 1);
      }
    };

    for (const root of roots) {
      visit(root, 0);
    }
    return result;
  }

  private buildGroupedRows(list: ProcessInfo[], expanded: Set<string>): DisplayProcessRow[] {
    const groups = new Map<string, ProcessInfo[]>();
    for (const proc of list) {
      const key = proc.name || 'Unbekannt';
      const arr = groups.get(key) ?? [];
      arr.push(proc);
      groups.set(key, arr);
    }

    const entries = [...groups.entries()].map(([key, items]) => {
      let cpuSum = 0;
      let memSum = 0;
      let readSum = 0;
      let writeSum = 0;
      for (const p of items) {
        cpuSum += p.cpuPercent;
        memSum += p.memoryBytes;
        readSum += p.diskReadBytesPerSec;
        writeSum += p.diskWriteBytesPerSec;
      }
      return { key, items, cpuSum, memSum, readSum, writeSum };
    });

    entries.sort((a, b) => b.cpuSum - a.cpuSum || b.memSum - a.memSum);

    const rows: DisplayProcessRow[] = [];
    for (const g of entries) {
      if (g.items.length === 1) {
        const single = g.items[0];
        rows.push({
          ...single,
          _depth: 0,
          diskIoTotal: single.diskReadBytesPerSec + single.diskWriteBytesPerSec,
        });
        continue;
      }

      const isExpanded = expanded.has(g.key);
      rows.push({
        pid: g.items[0].pid,
        parentPid: null,
        name: g.key,
        user: g.items[0].user,
        command: `${g.items.length} Prozesse`,
        exePath: g.items[0].exePath,
        cpuPercent: g.cpuSum,
        memoryBytes: g.memSum,
        diskReadBytesPerSec: g.readSum,
        diskWriteBytesPerSec: g.writeSum,
        runTimeSeconds: Math.max(...g.items.map((i) => i.runTimeSeconds)),
        status: 'Gruppe',
        _depth: 0,
        _isGroup: true,
        _groupKey: g.key,
        _groupCount: g.items.length,
        _groupExpanded: isExpanded,
        diskIoTotal: g.readSum + g.writeSum,
      });

      if (isExpanded) {
        const sortedKids = [...g.items].sort(
          (a, b) => b.cpuPercent - a.cpuPercent || b.memoryBytes - a.memoryBytes,
        );
        for (const child of sortedKids) {
          rows.push({
            ...child,
            _depth: 1,
            diskIoTotal: child.diskReadBytesPerSec + child.diskWriteBytesPerSec,
          });
        }
      }
    }

    return rows;
  }
}
