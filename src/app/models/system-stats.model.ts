export interface SystemStats {
  timestampMs: number;
  osName: string;
  hostName: string;
  uptimeSeconds: number;
  loadAvg: LoadAvgInfo;
  cpu: CpuInfo;
  gpus: GpuInfo[];
  memory: MemoryInfo;
  disks: DiskInfo[];
  networks: NetworkInfo[];
  processes: ProcessInfo[];
}

export interface LoadAvgInfo {
  one: number;
  five: number;
  fifteen: number;
}

export interface NetworkInfo {
  interfaceName: string;
  rxBytesPerSec: number;
  txBytesPerSec: number;
  totalRxBytes: number;
  totalTxBytes: number;
}

export interface CpuInfo {
  brand: string;
  physicalCores: number | null;
  logicalCores: number;
  usagePercent: number;
  perCoreUsage: number[];
  frequencyMhz: number;
  temperatureC: number | null;
}

export interface GpuInfo {
  name: string;
  vendor: string;
  usagePercent: number | null;
  vramUsedBytes: number | null;
  vramTotalBytes: number | null;
  temperatureC: number | null;
  source: string;
}

export interface MemoryInfo {
  usedBytes: number;
  availableBytes: number;
  freeBytes: number;
  totalBytes: number;
  usagePercent: number;
  swapUsedBytes: number;
  swapFreeBytes: number;
  swapTotalBytes: number;
  swapUsagePercent: number;
}

export interface DiskInfo {
  name: string;
  mountPoint: string;
  fileSystem: string;
  kind: 'SSD' | 'HDD' | 'Unknown' | string;
  usedBytes: number;
  availableBytes: number;
  purgeableBytes?: number | null;
  totalBytes: number;
  usagePercent: number;
  readBytesPerSec: number;
  writeBytesPerSec: number;
  temperatureC: number | null;
}

export interface ProcessInfo {
  pid: number;
  parentPid: number | null;
  name: string;
  user: string;
  command: string;
  exePath: string;
  cpuPercent: number;
  memoryBytes: number;
  diskReadBytesPerSec: number;
  diskWriteBytesPerSec: number;
  runTimeSeconds: number;
  status: string;
}

export type StreamStatus = 'connecting' | 'live' | 'paused' | 'preview-mock' | 'error';

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) {
    return 'N/A';
  }
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exponent);
  return `${value.toFixed(exponent >= 2 ? 1 : 0)} ${units[exponent]}`;
}

/**
 * Decimal SI (base-1000) formatter matching macOS Finder / Disk Utility & drive specs
 * (e.g. 1,995,218,165,760 -> "2 TB", 149,230,000,000 -> "149.23 GB", 9,103,253,448 -> "9.1 GB").
 */
export function formatDiskBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) {
    return 'N/A';
  }
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(Math.floor(Math.log10(bytes) / 3), units.length - 1);
  const value = bytes / Math.pow(1000, exponent);
  const decimals = exponent >= 3 ? 2 : exponent === 2 ? 1 : 0;
  const formatted = Number(value.toFixed(decimals)).toString();
  return `${formatted} ${units[exponent]}`;
}

const exactIntFormatter = new Intl.NumberFormat('de-DE');

export function formatExactBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes)) {
    return 'N/A';
  }
  return `${exactIntFormatter.format(Math.round(bytes))} Bytes`;
}

export function formatRate(bytesPerSec: number): string {
  return `${formatBytes(bytesPerSec)}/s`;
}

export function formatTemp(tempC: number | null | undefined): string {
  if (tempC === null || tempC === undefined || !Number.isFinite(tempC)) {
    return 'N/A';
  }
  return `${tempC.toFixed(1)} °C`;
}

export function tempSeverityClass(tempC: number | null | undefined): string {
  if (tempC === null || tempC === undefined || !Number.isFinite(tempC)) {
    return 'tc-temp-na';
  }
  if (tempC >= 85) return 'tc-temp-hot';
  if (tempC >= 70) return 'tc-temp-warm';
  return 'tc-temp-ok';
}

export function formatUptime(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return '0:00';
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}
