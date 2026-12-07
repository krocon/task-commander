import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { Channel, invoke, isTauri } from '@tauri-apps/api/core';
import {
  CpuInfo,
  DiskInfo,
  GpuInfo,
  LoadAvgInfo,
  MemoryInfo,
  NetworkInfo,
  ProcessInfo,
  StreamStatus,
  SystemStats,
} from '../models/system-stats.model';

export interface CpuHistoryPoint {
  usage: number;
  tempC: number | null;
}

export interface GpuHistoryPoint {
  usage: number;
  vram: number;
}

export interface NetworkHistoryPoint {
  rxBytesPerSec: number;
  txBytesPerSec: number;
}

/**
 * Single Source of Truth for live system telemetry.
 *
 * Uses Tauri v2 `Channel<SystemStats>` so the Rust backend pushes snapshots on its own
 * background ticker without frontend polling. Updating Angular Signals inside `channel.onmessage`
 * directly schedules Zoneless change detection — zero `zone.js` or `NgZone.run()` required.
 */
@Injectable({ providedIn: 'root' })
export class SystemMonitorService {
  private readonly destroyRef = inject(DestroyRef);

  private readonly _stats = signal<SystemStats | null>(null);
  private readonly _status = signal<StreamStatus>('connecting');
  private readonly _error = signal<string | null>(null);
  private readonly _intervalMs = signal<number>(1000);
  private readonly _isPaused = signal<boolean>(false);

  private readonly _cpuHistory = signal<number[]>([]);
  private readonly _cpuDetailedHistory = signal<CpuHistoryPoint[]>([]);
  private readonly _perCoreHistory = signal<number[][]>([]);
  private readonly _gpuHistory = signal<GpuHistoryPoint[]>([]);
  private readonly _memoryHistory = signal<number[]>([]);
  private readonly _networkHistory = signal<NetworkHistoryPoint[]>([]);

  private mockTimerId: ReturnType<typeof setInterval> | null = null;
  private readonly maxHistoryPoints = 60;

  // Public readonly signals consumed by components
  readonly stats = this._stats.asReadonly();
  readonly status = this._status.asReadonly();
  readonly error = this._error.asReadonly();
  readonly intervalMs = this._intervalMs.asReadonly();
  readonly isPaused = this._isPaused.asReadonly();

  readonly cpuHistory = this._cpuHistory.asReadonly();
  readonly cpuDetailedHistory = this._cpuDetailedHistory.asReadonly();
  readonly perCoreHistory = this._perCoreHistory.asReadonly();
  readonly gpuHistory = this._gpuHistory.asReadonly();
  readonly memoryHistory = this._memoryHistory.asReadonly();
  readonly networkHistory = this._networkHistory.asReadonly();

  // Derived fine-grained signals
  readonly cpu = computed<CpuInfo | null>(() => this._stats()?.cpu ?? null);
  readonly gpus = computed<GpuInfo[]>(() => this._stats()?.gpus ?? []);
  readonly memory = computed<MemoryInfo | null>(() => this._stats()?.memory ?? null);
  readonly disks = computed<DiskInfo[]>(() => this._stats()?.disks ?? []);
  readonly networks = computed<NetworkInfo[]>(() => this._stats()?.networks ?? []);
  readonly loadAvg = computed<LoadAvgInfo | null>(() => this._stats()?.loadAvg ?? null);
  readonly processes = computed<ProcessInfo[]>(() => this._stats()?.processes ?? []);
  readonly processCount = computed<number>(() => this.processes().length);

  readonly totalNetworkRate = computed<{ rx: number; tx: number }>(() => {
    let rx = 0;
    let tx = 0;
    for (const net of this.networks()) {
      rx += net.rxBytesPerSec;
      tx += net.txBytesPerSec;
    }
    return { rx, tx };
  });

  readonly topCpuProcesses = computed<ProcessInfo[]>(() =>
    [...this.processes()]
      .sort((a, b) => b.cpuPercent - a.cpuPercent || b.memoryBytes - a.memoryBytes)
      .slice(0, 6),
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      void this.stopStream();
    });
  }

  async startStream(intervalMs = this._intervalMs()): Promise<void> {
    this._intervalMs.set(intervalMs);
    this._isPaused.set(false);
    this._error.set(null);

    if (!isTauri()) {
      this.startBrowserPreviewMock(intervalMs);
      return;
    }

    this._status.set('connecting');

    try {
      const channel = new Channel<SystemStats>();
      channel.onmessage = (snapshot: SystemStats) => {
        if (this._isPaused()) {
          return;
        }
        this.applySnapshot(snapshot, 'live');
      };

      await invoke<void>('start_monitoring', {
        intervalMs,
        onStats: channel,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this._error.set(`Telemetry stream failed: ${message}`);
      this._status.set('error');
    }
  }

  async stopStream(): Promise<void> {
    if (this.mockTimerId !== null) {
      clearInterval(this.mockTimerId);
      this.mockTimerId = null;
    }

    if (isTauri()) {
      try {
        await invoke<void>('stop_monitoring');
      } catch {
        // Ignore teardown errors when window is closing.
      }
    }
  }

  async togglePause(): Promise<void> {
    const nextPaused = !this._isPaused();
    this._isPaused.set(nextPaused);

    if (nextPaused) {
      await this.stopStream();
      this._status.set('paused');
    } else {
      await this.startStream(this._intervalMs());
    }
  }

  async setSampleInterval(intervalMs: number): Promise<void> {
    this._intervalMs.set(intervalMs);
    if (!this._isPaused()) {
      await this.startStream(intervalMs);
    }
  }

  async killProcess(pid: number, force = false): Promise<{ ok: boolean; error?: string }> {
    if (!isTauri()) {
      this._stats.update((current) =>
        current
          ? { ...current, processes: current.processes.filter((p) => p.pid !== pid) }
          : null,
      );
      return { ok: true };
    }

    try {
      await invoke<void>('kill_process', { pid, force });
      return { ok: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return { ok: false, error: message };
    }
  }

  private applySnapshot(snapshot: SystemStats, status: StreamStatus): void {
    this._stats.set(snapshot);
    this._status.set(status);

    this._cpuHistory.update((prev) => this.pushPoint(prev, Math.round(snapshot.cpu.usagePercent)));
    this._cpuDetailedHistory.update((prev) =>
      this.pushPoint(prev, {
        usage: Math.min(100, Math.max(0, snapshot.cpu.usagePercent)),
        tempC: snapshot.cpu.temperatureC,
      }),
    );

    this._perCoreHistory.update((prev) => {
      const cores = snapshot.cpu.perCoreUsage;
      return cores.map((val, idx) => {
        const series = prev[idx] ?? [];
        return this.pushPoint(series, Math.min(100, Math.max(0, val)));
      });
    });

    const gpu = snapshot.gpus[0];
    const gpuUsage = gpu?.usagePercent ?? 0;
    const gpuVram =
      gpu && gpu.vramUsedBytes !== null && gpu.vramTotalBytes
        ? (gpu.vramUsedBytes / gpu.vramTotalBytes) * 100
        : Math.min(100, gpuUsage * 0.42);
    this._gpuHistory.update((prev) =>
      this.pushPoint(prev, {
        usage: Math.min(100, Math.max(0, gpuUsage)),
        vram: Math.min(100, Math.max(0, gpuVram)),
      }),
    );

    this._memoryHistory.update((prev) =>
      this.pushPoint(prev, Math.min(100, Math.max(0, snapshot.memory.usagePercent))),
    );

    let rx = 0;
    let tx = 0;
    for (const net of snapshot.networks ?? []) {
      rx += net.rxBytesPerSec;
      tx += net.txBytesPerSec;
    }
    this._networkHistory.update((prev) =>
      this.pushPoint(prev, { rxBytesPerSec: rx, txBytesPerSec: tx }),
    );
  }

  private pushPoint<T>(prev: T[], nextVal: T): T[] {
    const next = [...prev, nextVal];
    return next.length > this.maxHistoryPoints
      ? next.slice(next.length - this.maxHistoryPoints)
      : next;
  }

  /**
   * Browser-only preview telemetry (used only when running `ng serve` outside Tauri).
   */
  private startBrowserPreviewMock(intervalMs: number): void {
    if (this.mockTimerId !== null) {
      clearInterval(this.mockTimerId);
    }

    const emitMock = () => {
      if (this._isPaused()) return;
      const baseCpu = 18 + Math.random() * 24;
      const cores = Array.from({ length: 10 }, (_, i) =>
        Math.min(100, Math.max(2, baseCpu + (i % 3) * 9 - 8 + Math.random() * 16)),
      );
      const rxRate = Math.round(180_000 + Math.random() * 1_400_000);
      const txRate = Math.round(45_000 + Math.random() * 380_000);

      const snapshot: SystemStats = {
        timestampMs: Date.now(),
        osName: 'Browser Preview (non-Tauri)',
        hostName: 'dev-preview',
        uptimeSeconds: 690_660,
        loadAvg: {
          one: Number((1.4 + Math.random() * 0.9).toFixed(2)),
          five: 1.72,
          fifteen: 1.54,
        },
        cpu: {
          brand: 'Apple M1 Max (Preview)',
          physicalCores: 10,
          logicalCores: 10,
          usagePercent: baseCpu,
          perCoreUsage: cores,
          frequencyMhz: 3228,
          temperatureC: 48.5 + Math.random() * 7,
        },
        gpus: [
          {
            name: 'Apple M1 Max GPU',
            vendor: 'Apple',
            usagePercent: 20 + Math.random() * 22,
            vramUsedBytes: 2.6 * 1024 ** 3,
            vramTotalBytes: 12 * 1024 ** 3,
            temperatureC: null,
            source: 'Browser Mock',
          },
        ],
        memory: {
          usedBytes: 38.4 * 1024 ** 3,
          availableBytes: 25.6 * 1024 ** 3,
          freeBytes: 11.2 * 1024 ** 3,
          totalBytes: 64 * 1024 ** 3,
          usagePercent: 60.0 + Math.random() * 3,
          swapUsedBytes: 1.2 * 1024 ** 3,
          swapFreeBytes: 6.8 * 1024 ** 3,
          swapTotalBytes: 8 * 1024 ** 3,
          swapUsagePercent: 15.0,
        },
        disks: [
          {
            name: '/dev/disk3s1',
            mountPoint: '/',
            fileSystem: 'apfs',
            kind: 'SSD',
            usedBytes: 1.42 * 1024 ** 4,
            availableBytes: 0.38 * 1024 ** 4,
            totalBytes: 1.8 * 1024 ** 4,
            usagePercent: 78.9,
            readBytesPerSec: Math.round(4.5 * 1024 ** 2 * Math.random()),
            writeBytesPerSec: Math.round(2.1 * 1024 ** 2 * Math.random()),
            temperatureC: 34.5,
          },
          {
            name: '/dev/disk3s5',
            mountPoint: '/System/Volumes/Data',
            fileSystem: 'apfs',
            kind: 'SSD',
            usedBytes: 1.42 * 1024 ** 4,
            availableBytes: 0.38 * 1024 ** 4,
            totalBytes: 1.8 * 1024 ** 4,
            usagePercent: 78.9,
            readBytesPerSec: Math.round(1.2 * 1024 ** 2 * Math.random()),
            writeBytesPerSec: Math.round(0.6 * 1024 ** 2 * Math.random()),
            temperatureC: 34.5,
          },
        ],
        networks: [
          {
            interfaceName: 'en0',
            rxBytesPerSec: rxRate,
            txBytesPerSec: txRate,
            totalRxBytes: 18.4 * 1024 ** 3,
            totalTxBytes: 4.2 * 1024 ** 3,
          },
          {
            interfaceName: 'utun3',
            rxBytesPerSec: Math.round(rxRate * 0.15),
            txBytesPerSec: Math.round(txRate * 0.12),
            totalRxBytes: 1.9 * 1024 ** 3,
            totalTxBytes: 0.6 * 1024 ** 3,
          },
        ],
        processes: [
          {
            pid: 1,
            parentPid: null,
            name: 'launchd',
            user: 'root',
            command: '/sbin/launchd',
            exePath: '/sbin/launchd',
            cpuPercent: 0.4,
            memoryBytes: 42 * 1024 ** 2,
            diskReadBytesPerSec: 0,
            diskWriteBytesPerSec: 12_000,
            runTimeSeconds: 690_660,
            status: 'Run',
          },
          {
            pid: 812,
            parentPid: 1,
            name: 'WindowServer',
            user: '_windowserver',
            command: '/System/Library/PrivateFrameworks/SkyLight.framework/Resources/WindowServer',
            exePath: '/System/Library/PrivateFrameworks/SkyLight.framework/Resources/WindowServer',
            cpuPercent: 6.7 + Math.random() * 2,
            memoryBytes: 695 * 1024 ** 2,
            diskReadBytesPerSec: 0,
            diskWriteBytesPerSec: 0,
            runTimeSeconds: 690_500,
            status: 'Run',
          },
          {
            pid: 2100,
            parentPid: 1,
            name: 'Code',
            user: 'marc',
            command: '/Applications/Visual Studio Code.app/Contents/MacOS/Electron',
            exePath: '/Applications/Visual Studio Code.app/Contents/MacOS/Electron',
            cpuPercent: 4.1 + Math.random() * 2,
            memoryBytes: 512 * 1024 ** 2,
            diskReadBytesPerSec: 84_000,
            diskWriteBytesPerSec: 21_000,
            runTimeSeconds: 18_400,
            status: 'Run',
          },
          {
            pid: 2210,
            parentPid: 2100,
            name: 'rust-analyzer',
            user: 'marc',
            command: 'rust-analyzer --stdio',
            exePath: '/Users/marc/.cargo/bin/rust-analyzer',
            cpuPercent: 14.8 + Math.random() * 6,
            memoryBytes: 1420 * 1024 ** 2,
            diskReadBytesPerSec: 240_000,
            diskWriteBytesPerSec: 65_000,
            runTimeSeconds: 9_120,
            status: 'Run',
          },
          {
            pid: 2244,
            parentPid: 2100,
            name: 'Code Helper',
            user: 'marc',
            command: '/Applications/Visual Studio Code.app/Contents/Frameworks/Code Helper.app --type=renderer',
            exePath: '/Applications/Visual Studio Code.app/Contents/Frameworks/Code Helper.app',
            cpuPercent: 3.6,
            memoryBytes: 840 * 1024 ** 2,
            diskReadBytesPerSec: 12_000,
            diskWriteBytesPerSec: 4_000,
            runTimeSeconds: 18_390,
            status: 'Run',
          },
          {
            pid: 2258,
            parentPid: 2100,
            name: 'Code Helper',
            user: 'marc',
            command: '/Applications/Visual Studio Code.app/Contents/Frameworks/Code Helper.app --type=gpu-process',
            exePath: '/Applications/Visual Studio Code.app/Contents/Frameworks/Code Helper.app',
            cpuPercent: 2.2,
            memoryBytes: 410 * 1024 ** 2,
            diskReadBytesPerSec: 0,
            diskWriteBytesPerSec: 0,
            runTimeSeconds: 18_385,
            status: 'Sleep',
          },
          {
            pid: 3100,
            parentPid: 1,
            name: 'Google Chrome',
            user: 'marc',
            command: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            exePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            cpuPercent: 5.5,
            memoryBytes: 980 * 1024 ** 2,
            diskReadBytesPerSec: 110_000,
            diskWriteBytesPerSec: 42_000,
            runTimeSeconds: 42_100,
            status: 'Run',
          },
          {
            pid: 3118,
            parentPid: 3100,
            name: 'Google Chrome Helper',
            user: 'marc',
            command: '/Applications/Google Chrome.app/Contents/Frameworks/Google Chrome Helper --type=renderer',
            exePath: '/Applications/Google Chrome.app/Contents/Frameworks/Google Chrome Helper',
            cpuPercent: 8.4 + Math.random() * 3,
            memoryBytes: 1120 * 1024 ** 2,
            diskReadBytesPerSec: 32_000,
            diskWriteBytesPerSec: 18_000,
            runTimeSeconds: 31_020,
            status: 'Run',
          },
          {
            pid: 4189,
            parentPid: 2100,
            name: 'node',
            user: 'marc',
            command: 'node ./node_modules/.bin/ng serve --port 1420',
            exePath: '/opt/homebrew/bin/node',
            cpuPercent: 5.2,
            memoryBytes: 612 * 1024 ** 2,
            diskReadBytesPerSec: 16_000,
            diskWriteBytesPerSec: 8_000,
            runTimeSeconds: 4_810,
            status: 'Sleep',
          },
          {
            pid: 1042,
            parentPid: 4189,
            name: 'task-commander',
            user: 'marc',
            command: './target/debug/task-commander',
            exePath: '/Users/marc/dev.nosync/task-commander/src-tauri/target/debug/task-commander',
            cpuPercent: 1.4,
            memoryBytes: 118 * 1024 ** 2,
            diskReadBytesPerSec: 0,
            diskWriteBytesPerSec: 0,
            runTimeSeconds: 1_240,
            status: 'Run',
          },
        ],
      };
      this.applySnapshot(snapshot, 'preview-mock');
    };

    emitMock();
    this.mockTimerId = setInterval(emitMock, intervalMs);
  }
}
