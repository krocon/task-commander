import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import {
  formatBytes,
  formatDiskBytes,
  formatExactBytes,
  formatRate,
  formatTemp,
  formatUptime,
  tempSeverityClass,
} from '../../models/system-stats.model';
import { SystemMonitorService } from '../../services/system-monitor.service';
import { ThemeService } from '../../services/theme.service';
import {
  PerformanceSection,
  PerformanceViewComponent,
} from '../performance-view/performance-view.component';
import {
  ProcessTableComponent,
  type KillProcessRequest,
} from '../process-table/process-table.component';
import { ThemePickerComponent } from '../theme-picker/theme-picker.component';

export type DashboardTab = 'system' | 'performance' | 'processes';

interface AreaSeriesPaths {
  line: string;
  area: string;
}

interface ProcessTableHandle {
  focusSearch(): void;
  toggleTreeMode(): void;
}

@Component({
  selector: 'tc-dashboard',
  standalone: true,
  imports: [ProcessTableComponent, PerformanceViewComponent, ThemePickerComponent],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown)': 'onGlobalKeydown($event)',
  },
})
export class DashboardComponent implements OnInit {
  readonly monitor = inject(SystemMonitorService);
  readonly theme = inject(ThemeService);

  readonly activeTab = signal<DashboardTab>('system');
  readonly performanceSection = signal<PerformanceSection>('cpu');
  readonly processFilterPreset = signal<string>('');
  readonly feedbackBanner = signal<{ type: 'success' | 'error'; text: string } | null>(null);
  private readonly pendingTableAction = signal<'focus' | 'tree' | null>(null);

  private readonly processTable = viewChild<ProcessTableHandle>('processTable');
  private readonly themePicker = viewChild(ThemePickerComponent);

  // Formatters bound cleanly for template usage
  readonly formatBytes = formatBytes;
  readonly formatDiskBytes = formatDiskBytes;
  readonly formatExactBytes = formatExactBytes;
  readonly formatRate = formatRate;
  readonly formatTemp = formatTemp;
  readonly formatUptime = formatUptime;
  readonly tempSeverityClass = tempSeverityClass;

  // Threshold alerts
  readonly isCpuAlert = computed(() => {
    const cpu = this.monitor.cpu();
    if (!cpu) return false;
    return cpu.usagePercent >= 90 || (cpu.temperatureC !== null && cpu.temperatureC >= 85);
  });

  readonly isMemoryAlert = computed(() => (this.monitor.memory()?.usagePercent ?? 0) >= 85);

  readonly hasSystemAlert = computed(() => this.isCpuAlert() || this.isMemoryAlert());

  // Derived SVG polyline points for the live CPU sparkline
  readonly cpuSparklinePoints = computed<string>(() => {
    const history = this.monitor.cpuHistory();
    if (history.length < 2) return '';
    const width = 240;
    const height = 44;
    const stepX = width / (history.length - 1);
    return history
      .map((val, idx) => {
        const x = (idx * stepX).toFixed(1);
        const y = (height - (Math.min(100, Math.max(0, val)) / 100) * (height - 4) - 2).toFixed(1);
        return `${x},${y}`;
      })
      .join(' ');
  });

  // Derived Activity-Monitor-style area chart paths (scrolling right-to-left) for GPU card background
  readonly gpuChartPaths = computed<{ primary: AreaSeriesPaths; secondary: AreaSeriesPaths } | null>(() => {
    const history = this.monitor.gpuHistory();
    if (history.length < 2) return null;

    const width = 360;
    const height = 100;
    const maxSlots = 60;
    const stepX = width / (maxSlots - 1);
    const len = history.length;

    const buildSeries = (getter: (pt: { usage: number; vram: number }) => number): AreaSeriesPaths => {
      const coords = history.map((pt, idx) => {
        const x = width - (len - 1 - idx) * stepX;
        const pct = Math.min(100, Math.max(3, getter(pt)));
        const y = height - (pct / 100) * (height - 10) - 2;
        return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
      });

      const line = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
      const firstX = coords[0].x;
      const lastX = coords[coords.length - 1].x;
      const area = `${line} L ${lastX} ${height} L ${firstX} ${height} Z`;
      return { line, area };
    };

    return {
      primary: buildSeries((p) => p.usage),
      secondary: buildSeries((p) => Math.min(p.usage, p.vram * 0.55)),
    };
  });

  // Network card background area chart paths (Rx + Tx) plus the Rx average marker
  readonly networkChartPaths = computed<{
    rx: AreaSeriesPaths;
    tx: AreaSeriesPaths;
    avg: { rate: number; topPercent: number; labelBelow: boolean };
  } | null>(() => {
    const history = this.monitor.networkHistory();
    if (history.length < 2) return null;

    const width = 360;
    const height = 96;
    const maxSlots = 60;
    const stepX = width / (maxSlots - 1);
    const len = history.length;

    let peak = 256 * 1024;
    for (const pt of history) {
      if (pt.rxBytesPerSec > peak) peak = pt.rxBytesPerSec;
      if (pt.txBytesPerSec > peak) peak = pt.txBytesPerSec;
    }

    const toY = (value: number): number => {
      const ratio = Math.min(1, Math.max(0.02, value / peak));
      return height - ratio * (height - 10) - 2;
    };

    const buildSeries = (getter: (pt: { rxBytesPerSec: number; txBytesPerSec: number }) => number): AreaSeriesPaths => {
      const coords = history.map((pt, idx) => {
        const x = width - (len - 1 - idx) * stepX;
        return { x: Number(x.toFixed(1)), y: Number(toY(getter(pt)).toFixed(1)) };
      });
      const line = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
      const firstX = coords[0].x;
      const lastX = coords[coords.length - 1].x;
      const area = `${line} L ${lastX} ${height} L ${firstX} ${height} Z`;
      return { line, area };
    };

    // Mean download rate over the visible history window
    const avgRate = history.reduce((sum, pt) => sum + pt.rxBytesPerSec, 0) / len;
    const avgTopPercent = (toY(avgRate) / height) * 100;

    return {
      rx: buildSeries((p) => p.rxBytesPerSec),
      tx: buildSeries((p) => p.txBytesPerSec),
      avg: {
        rate: avgRate,
        topPercent: Number(avgTopPercent.toFixed(2)),
        // Not enough room above the line near the top edge → flip the label below it
        labelBelow: avgTopPercent < 22,
      },
    };
  });

  readonly primaryGpu = computed(() => this.monitor.gpus()[0] ?? null);

  readonly gpuVramPercent = computed<number | null>(() => {
    const gpu = this.primaryGpu();
    if (!gpu || gpu.vramUsedBytes === null || !gpu.vramTotalBytes) {
      return null;
    }
    return (gpu.vramUsedBytes / gpu.vramTotalBytes) * 100;
  });

  constructor() {
    // Auto-clear transient action feedback after 4 seconds
    effect((onCleanup) => {
      const banner = this.feedbackBanner();
      if (!banner) return;
      const timer = setTimeout(() => this.feedbackBanner.set(null), 4000);
      onCleanup(() => clearTimeout(timer));
    });

    // Execute deferred process-table keyboard actions as soon as the table mounts
    effect(() => {
      const table = this.processTable();
      const action = this.pendingTableAction();
      if (!table || !action) return;
      this.pendingTableAction.set(null);
      if (action === 'focus') {
        table.focusSearch();
      } else if (action === 'tree') {
        table.toggleTreeMode();
      }
    });
  }

  ngOnInit(): void {
    void this.monitor.startStream(1000);
  }

  openThemePicker(): void {
    this.themePicker()?.open();
  }

  selectTab(tab: DashboardTab): void {
    this.activeTab.set(tab);
  }

  openPerformanceSection(section: PerformanceSection): void {
    this.performanceSection.set(section);
    this.activeTab.set('performance');
  }

  inspectProcessInTable(name: string): void {
    this.processFilterPreset.set(name);
    this.activeTab.set('processes');
  }

  onTabKeydown(event: KeyboardEvent): void {
    const tabs: DashboardTab[] = ['system', 'performance', 'processes'];
    const currentIndex = tabs.indexOf(this.activeTab());
    let nextIndex = currentIndex;

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % tabs.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    const nextTab = tabs[nextIndex];
    this.activeTab.set(nextTab);
    document.getElementById(`tab-${nextTab}`)?.focus();
  }

  onGlobalKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    const isTyping =
      target?.tagName === 'INPUT' ||
      target?.tagName === 'TEXTAREA' ||
      target?.tagName === 'SELECT' ||
      target?.isContentEditable;

    // Cmd/Ctrl+F or '/' focuses the process filter
    if ((event.key === 'f' && (event.metaKey || event.ctrlKey)) || (event.key === '/' && !isTyping)) {
      event.preventDefault();
      this.activeTab.set('processes');
      this.pendingTableAction.set('focus');
      return;
    }

    if (isTyping || event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }

    if (event.key === '1') {
      this.activeTab.set('system');
    } else if (event.key === '2') {
      this.activeTab.set('performance');
    } else if (event.key === '3') {
      this.activeTab.set('processes');
    } else if (event.key === ' ') {
      event.preventDefault();
      void this.monitor.togglePause();
    } else if (event.key === 'F5') {
      event.preventDefault();
      this.activeTab.set('processes');
      this.pendingTableAction.set('tree');
    } else if (event.key === 't' || event.key === 'T') {
      event.preventDefault();
      this.openThemePicker();
    }
  }

  onIntervalChange(event: Event): void {
    const target = event.target as HTMLSelectElement;
    void this.monitor.setSampleInterval(Number(target.value));
  }

  async onKillProcess(request: KillProcessRequest): Promise<void> {
    const result = await this.monitor.killProcess(request.pid, request.force);
    if (result.ok) {
      this.feedbackBanner.set({
        type: 'success',
        text: `Prozess „${request.name}“ (PID ${request.pid}) wurde beendet.`,
      });
    } else {
      this.feedbackBanner.set({
        type: 'error',
        text: result.error ?? `Prozess PID ${request.pid} konnte nicht beendet werden.`,
      });
    }
  }
}
