use serde::Serialize;

/// Aggregated snapshot streamed periodically from the Rust backend to Angular via Tauri v2 Channel.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemStats {
    pub timestamp_ms: u64,
    pub os_name: String,
    pub host_name: String,
    pub uptime_seconds: u64,
    pub load_avg: LoadAvgInfo,
    pub cpu: CpuInfo,
    pub gpus: Vec<GpuInfo>,
    pub memory: MemoryInfo,
    pub disks: Vec<DiskInfo>,
    pub networks: Vec<NetworkInfo>,
    pub processes: Vec<ProcessInfo>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadAvgInfo {
    pub one: f64,
    pub five: f64,
    pub fifteen: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkInfo {
    pub interface_name: String,
    pub rx_bytes_per_sec: u64,
    pub tx_bytes_per_sec: u64,
    pub total_rx_bytes: u64,
    pub total_tx_bytes: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CpuInfo {
    pub brand: String,
    pub physical_cores: Option<usize>,
    pub logical_cores: usize,
    /// Overall CPU utilization in percent (0.0 ..= 100.0).
    pub usage_percent: f32,
    /// Per-core utilization in percent.
    pub per_core_usage: Vec<f32>,
    /// Average clock frequency across cores in MHz.
    pub frequency_mhz: u64,
    /// Package / SoC temperature in °C, or `None` if unavailable / lacking permissions.
    pub temperature_c: Option<f32>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GpuInfo {
    pub name: String,
    pub vendor: String,
    /// GPU compute/core utilization in percent (0.0 ..= 100.0).
    pub usage_percent: Option<f32>,
    /// Used VRAM in bytes.
    pub vram_used_bytes: Option<u64>,
    /// Total VRAM in bytes.
    pub vram_total_bytes: Option<u64>,
    /// GPU die temperature in °C.
    pub temperature_c: Option<f32>,
    /// Telemetry provider name (e.g. "NVML", "sysfs-amdgpu", "IOKit/SMC", "WMI/LHM").
    pub source: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryInfo {
    pub used_bytes: u64,
    pub available_bytes: u64,
    pub free_bytes: u64,
    pub total_bytes: u64,
    pub usage_percent: f32,
    pub swap_used_bytes: u64,
    pub swap_free_bytes: u64,
    pub swap_total_bytes: u64,
    pub swap_usage_percent: f32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskInfo {
    pub name: String,
    pub mount_point: String,
    pub file_system: String,
    /// "SSD", "HDD", or "Unknown".
    pub kind: String,
    pub used_bytes: u64,
    pub available_bytes: u64,
    /// macOS APFS purgeable space included inside `available_bytes`, if reported by the OS.
    pub purgeable_bytes: Option<u64>,
    pub total_bytes: u64,
    pub usage_percent: f32,
    /// Delta read throughput in bytes/sec since the last sampling interval.
    pub read_bytes_per_sec: u64,
    /// Delta write throughput in bytes/sec since the last sampling interval.
    pub write_bytes_per_sec: u64,
    /// S.M.A.R.T. / hwmon / IOKit drive temperature in °C.
    pub temperature_c: Option<f32>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessInfo {
    pub pid: u32,
    pub parent_pid: Option<u32>,
    pub name: String,
    pub user: String,
    pub command: String,
    pub exe_path: String,
    pub cpu_percent: f32,
    pub memory_bytes: u64,
    pub disk_read_bytes_per_sec: u64,
    pub disk_write_bytes_per_sec: u64,
    pub run_time_seconds: u64,
    pub status: String,
}

/// Optional sensor snapshot returned by the OS-specific `HardwareMonitor` implementation.
#[derive(Debug, Default, Clone)]
pub struct HardwareSensors {
    pub cpu_temperature_c: Option<f32>,
    pub gpus: Vec<GpuInfo>,
    /// Map of normalized disk identifier / device name -> temperature in °C.
    pub disk_temperatures_c: Vec<(String, f32)>,
}
