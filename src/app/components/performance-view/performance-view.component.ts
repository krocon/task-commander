import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  signal,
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

export type PerformanceSection = 'cpu' | 'gpu' | 'memory' | 'disks' | 'network';

interface AreaPaths {
  line: string;
  area: string;
}

@Component({
  selector: 'tc-performance-view',
  standalone: true,
  templateUrl: './performance-view.component.html',
  styleUrl: './performance-view.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PerformanceViewComponent {
  readonly monitor = inject(SystemMonitorService);

  readonly selectedSection = model<PerformanceSection>('cpu');
  readonly cpuGraphMode = signal<'cores' | 'combined'>('cores');

  readonly formatBytes = formatBytes;
  readonly formatDiskBytes = formatDiskBytes;
  readonly formatExactBytes = formatExactBytes;
  readonly formatRate = formatRate;
  readonly formatTemp = formatTemp;
  readonly formatUptime = formatUptime;
  readonly tempSeverityClass = tempSeverityClass;

  readonly primaryGpu = computed(() => this.monitor.gpus()[0] ?? null);

  // Mini sidebar sparklines (width 88, height 30)
  readonly miniCpu = computed(() => this.buildAreaPaths(this.monitor.cpuHistory(), 88, 30, 60, 100));
  readonly miniGpu = computed(() =>
    this.buildAreaPaths(
      this.monitor.gpuHistory().map((p) => p.usage),
      88,
      30,
      60,
      100,
    ),
  );
  readonly miniMem = computed(() =>
    this.buildAreaPaths(this.monitor.memoryHistory(), 88, 30, 60, 100),
  );
  readonly miniNet = computed(() => {
    const hist = this.monitor.networkHistory().map((p) => p.rxBytesPerSec + p.txBytesPerSec);
    const maxVal = Math.max(100_000, ...hist);
    return this.buildAreaPaths(hist, 88, 30, 60, maxVal);
  });

  // Main CPU combined (Usage + Temperature dual-axis)
  readonly mainCpuUsage = computed(() =>
    this.buildAreaPaths(
      this.monitor.cpuDetailedHistory().map((p) => p.usage),
      640,
      200,
      60,
      100,
    ),
  );

  readonly mainCpuTempLine = computed(() => {
    const pts = this.monitor.cpuDetailedHistory();
    if (pts.length < 2 || pts.every((p) => p.tempC === null)) return '';
    // Map 20°C..110°C onto 200px height
    const vals = pts.map((p) => (p.tempC !== null ? Math.min(110, Math.max(20, p.tempC)) - 20 : 0));
    return this.buildAreaPaths(vals, 640, 200, 60, 90)?.line ?? '';
  });

  // Per-core live graphs (width 160, height 68)
  readonly perCoreCharts = computed(() => {
    const historyByCore = this.monitor.perCoreHistory();
    const current = this.monitor.cpu()?.perCoreUsage ?? [];
    return current.map((usage, idx) => ({
      index: idx,
      usage,
      paths: this.buildAreaPaths(historyByCore[idx] ?? [usage], 160, 68, 60, 100),
    }));
  });

  // Main GPU chart
  readonly mainGpuUsage = computed(() =>
    this.buildAreaPaths(
      this.monitor.gpuHistory().map((p) => p.usage),
      640,
      200,
      60,
      100,
    ),
  );

  readonly mainGpuVram = computed(() =>
    this.buildAreaPaths(
      this.monitor.gpuHistory().map((p) => p.vram),
      640,
      200,
      60,
      100,
    ),
  );

  // Main Memory chart
  readonly mainMemUsage = computed(() =>
    this.buildAreaPaths(this.monitor.memoryHistory(), 640, 200, 60, 100),
  );

  // Main Network chart (Rx + Tx)
  readonly networkPeakRate = computed(() => {
    const hist = this.monitor.networkHistory();
    let peak = 256 * 1024; // 256 KB/s floor
    for (const p of hist) {
      if (p.rxBytesPerSec > peak) peak = p.rxBytesPerSec;
      if (p.txBytesPerSec > peak) peak = p.txBytesPerSec;
    }
    return peak;
  });

  readonly mainNetRx = computed(() =>
    this.buildAreaPaths(
      this.monitor.networkHistory().map((p) => p.rxBytesPerSec),
      640,
      200,
      60,
      this.networkPeakRate(),
    ),
  );

  readonly mainNetTx = computed(() =>
    this.buildAreaPaths(
      this.monitor.networkHistory().map((p) => p.txBytesPerSec),
      640,
      200,
      60,
      this.networkPeakRate(),
    ),
  );

  // Mean download rate over the visible history, positioned on the main network chart
  readonly networkRxAverage = computed<{ rate: number; topPercent: number; labelBelow: boolean } | null>(() => {
    const hist = this.monitor.networkHistory();
    if (hist.length < 2) return null;
    const height = 200;
    const rate = hist.reduce((sum, p) => sum + p.rxBytesPerSec, 0) / hist.length;
    const ratio = Math.min(1, Math.max(0, rate / Math.max(1, this.networkPeakRate())));
    // Same Y mapping as buildAreaPaths
    const topPercent = ((height - ratio * (height - 6) - 2) / height) * 100;
    return { rate, topPercent: Number(topPercent.toFixed(2)), labelBelow: topPercent < 12 };
  });

  selectSection(section: PerformanceSection): void {
    this.selectedSection.set(section);
  }

  private buildAreaPaths(
    values: number[],
    width: number,
    height: number,
    maxSlots: number,
    maxValue: number,
  ): AreaPaths | null {
    if (values.length < 2) return null;
    const stepX = width / (maxSlots - 1);
    const len = values.length;
    const denom = Math.max(1, maxValue);

    const coords = values.map((val, idx) => {
      const x = width - (len - 1 - idx) * stepX;
      const ratio = Math.min(1, Math.max(0, val / denom));
      const y = height - ratio * (height - 6) - 2;
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
    });

    const line = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
    const firstX = coords[0].x;
    const lastX = coords[coords.length - 1].x;
    const area = `${line} L ${lastX} ${height} L ${firstX} ${height} Z`;
    return { line, area };
  }
}
