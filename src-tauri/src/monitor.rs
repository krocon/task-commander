use std::time::{Instant, SystemTime, UNIX_EPOCH};

use sysinfo::{
    Components, CpuRefreshKind, DiskKind, Disks, MemoryRefreshKind, Networks, Pid,
    ProcessRefreshKind, ProcessesToUpdate, RefreshKind, Signal, System, UpdateKind, Users,
};

use crate::hardware::{create_hardware_monitor, HardwareMonitor};
use crate::models::{
    CpuInfo, DiskInfo, LoadAvgInfo, MemoryInfo, NetworkInfo, ProcessInfo, SystemStats,
};

/// Stateful system telemetry collector.
/// Keeps `sysinfo` handles alive across ticks so delta metrics (CPU %, Disk I/O, Network B/s) are accurate.
pub struct SystemMonitor {
    system: System,
    disks: Disks,
    networks: Networks,
    users: Users,
    components: Components,
    hardware: Box<dyn HardwareMonitor>,
    last_sample_at: Instant,
}

impl SystemMonitor {
    pub fn new() -> Self {
        let proc_refresh = ProcessRefreshKind::nothing()
            .with_cpu()
            .with_memory()
            .with_disk_usage()
            .with_user(UpdateKind::OnlyIfNotSet)
            .with_cmd(UpdateKind::OnlyIfNotSet)
            .with_exe(UpdateKind::OnlyIfNotSet);

        let refresh = RefreshKind::nothing()
            .with_cpu(CpuRefreshKind::everything())
            .with_memory(MemoryRefreshKind::everything())
            .with_processes(proc_refresh);

        let mut system = System::new_with_specifics(refresh)
            .expect("failed to initialize sysinfo::System");
        system.refresh_cpu_usage();

        let disks = Disks::new_with_refreshed_list()
            .unwrap_or_else(|_| Disks::new().expect("failed to initialize sysinfo::Disks"));
        let networks = Networks::new_with_refreshed_list()
            .unwrap_or_else(|_| Networks::new().expect("failed to initialize sysinfo::Networks"));
        let users = Users::new_with_refreshed_list()
            .unwrap_or_else(|_| Users::new().expect("failed to initialize sysinfo::Users"));
        let components = Components::new_with_refreshed_list()
            .unwrap_or_else(|_| Components::new().expect("failed to initialize sysinfo::Components"));
        let hardware = create_hardware_monitor();

        Self {
            system,
            disks,
            networks,
            users,
            components,
            hardware,
            last_sample_at: Instant::now(),
        }
    }

    /// Collects a full `SystemStats` snapshot for the current tick.
    pub fn collect(&mut self) -> SystemStats {
        let elapsed_secs = self.last_sample_at.elapsed().as_secs_f64().max(0.1);
        self.last_sample_at = Instant::now();

        self.system.refresh_cpu_usage();
        self.system.refresh_cpu_frequency();
        self.system.refresh_memory();
        self.system.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::nothing()
                .with_cpu()
                .with_memory()
                .with_disk_usage()
                .with_user(UpdateKind::OnlyIfNotSet)
                .with_cmd(UpdateKind::OnlyIfNotSet)
                .with_exe(UpdateKind::OnlyIfNotSet),
        );
        self.disks.refresh(true);
        self.networks.refresh(true);
        self.components.refresh(true);

        let sensors = self.hardware.sample(&self.components);

        // --- Load Average ---
        let load_avg = match System::load_average() {
            Ok(la) => LoadAvgInfo {
                one: la.one,
                five: la.five,
                fifteen: la.fifteen,
            },
            Err(_) => LoadAvgInfo {
                one: 0.0,
                five: 0.0,
                fifteen: 0.0,
            },
        };

        // --- CPU ---
        let cpus = self.system.cpus();
        let logical_cores = cpus.len().max(1);
        let brand = cpus
            .first()
            .map(|c| c.brand().trim().to_string())
            .filter(|b| !b.is_empty())
            .unwrap_or_else(|| "Unknown CPU".to_string());
        let per_core_usage: Vec<f32> = cpus.iter().map(|c| c.usage()).collect();
        let frequency_mhz = if cpus.is_empty() {
            0
        } else {
            let total_freq: u64 = cpus.iter().map(|c| c.frequency()).sum();
            total_freq / cpus.len() as u64
        };

        let cpu = CpuInfo {
            brand,
            physical_cores: System::physical_core_count().ok(),
            logical_cores,
            usage_percent: self.system.global_cpu_usage(),
            per_core_usage,
            frequency_mhz,
            temperature_c: sensors.cpu_temperature_c,
        };

        // --- Memory & Swap ---
        let total_bytes = self.system.total_memory();
        let used_bytes = self.system.used_memory();
        let available_bytes = self.system.available_memory();
        let free_bytes = self.system.free_memory();
        let usage_percent = ratio_percent(used_bytes, total_bytes);

        let swap_total_bytes = self.system.total_swap();
        let swap_used_bytes = self.system.used_swap();
        let swap_free_bytes = self.system.free_swap();
        let swap_usage_percent = ratio_percent(swap_used_bytes, swap_total_bytes);

        let memory = MemoryInfo {
            used_bytes,
            available_bytes,
            free_bytes,
            total_bytes,
            usage_percent,
            swap_used_bytes,
            swap_free_bytes,
            swap_total_bytes,
            swap_usage_percent,
        };

        // --- Storage (Disks) ---
        // Deduplicate shared physical containers (e.g. macOS APFS `/` and `/System/Volumes/Data`
        // live in the exact same APFS container on one physical SSD) and enrich with Finder-accurate
        // available + purgeable capacity on macOS.
        let mut disks: Vec<DiskInfo> = Vec::new();
        let mut root_container_idx: Option<usize> = None;

        for disk in self.disks.iter() {
            #[allow(unused_mut)]
            let mut name = disk.name().to_string_lossy().to_string();
            let mount_point = disk.mount_point().to_string_lossy().to_string();
            let file_system = disk.file_system().to_string_lossy().to_string();
            #[allow(unused_mut)]
            let mut total = disk.total_space();
            #[allow(unused_mut)]
            let mut available = disk.available_space();
            #[allow(unused_mut)]
            let mut purgeable_bytes: Option<u64> = None;
            #[allow(unused_mut)]
            let mut is_root_container = mount_point == "/";

            #[cfg(target_os = "macos")]
            {
                // Skip non-user internal APFS helper mounts (VM, Preboot, Update, Hardware, etc.)
                if mount_point.starts_with("/System/Volumes/")
                    && mount_point != "/System/Volumes/Data"
                {
                    continue;
                }
                if mount_point == "/System/Volumes/Data" {
                    is_root_container = true;
                }
                if let Some(mac) = crate::hardware::macos::query_volume_stats(&mount_point) {
                    if !mac.is_browsable && !mac.is_root_fs && mount_point != "/" {
                        continue;
                    }
                    if let Some(vn) = mac.volume_name {
                        name = vn;
                    }
                    if let Some(t) = mac.total_bytes {
                        total = t;
                    }
                    if let Some(a) = mac.available_bytes {
                        available = a;
                    }
                    purgeable_bytes = mac.purgeable_bytes;
                    if mac.is_root_fs {
                        is_root_container = true;
                    }
                }
            }

            if total == 0 {
                continue;
            }

            let used = total.saturating_sub(available);
            let usage = disk.usage();
            let read_bytes_per_sec = (usage.read_bytes as f64 / elapsed_secs) as u64;
            let write_bytes_per_sec = (usage.written_bytes as f64 / elapsed_secs) as u64;

            let kind = match disk.kind() {
                DiskKind::SSD => "SSD",
                DiskKind::HDD => "HDD",
                DiskKind::Unknown(_) => "Unknown",
            }
            .to_string();

            let temperature_c =
                self.hardware
                    .match_disk_temperature(&name, &mount_point, &sensors);

            let entry = DiskInfo {
                name,
                mount_point: mount_point.clone(),
                file_system,
                kind,
                used_bytes: used,
                available_bytes: available,
                purgeable_bytes,
                total_bytes: total,
                usage_percent: ratio_percent(used, total),
                read_bytes_per_sec,
                write_bytes_per_sec,
                temperature_c,
            };

            if is_root_container {
                if let Some(existing_idx) = root_container_idx {
                    let existing = &mut disks[existing_idx];
                    // Prefer "/" as canonical mount point, keep max I/O (not summed, since
                    // APFS sibling volumes report the same physical SSD I/O counters).
                    existing.read_bytes_per_sec =
                        existing.read_bytes_per_sec.max(entry.read_bytes_per_sec);
                    existing.write_bytes_per_sec =
                        existing.write_bytes_per_sec.max(entry.write_bytes_per_sec);
                    if existing.temperature_c.is_none() {
                        existing.temperature_c = entry.temperature_c;
                    }
                    if existing.purgeable_bytes.is_none() {
                        existing.purgeable_bytes = entry.purgeable_bytes;
                    }
                    if existing.mount_point != "/" && entry.mount_point == "/" {
                        existing.mount_point = entry.mount_point;
                        existing.name = entry.name;
                    }
                    continue;
                }
                root_container_idx = Some(disks.len());
            } else if disks.iter().any(|d| d.mount_point == mount_point) {
                continue;
            }

            disks.push(entry);
        }

        // --- Networks ---
        let mut networks: Vec<NetworkInfo> = self
            .networks
            .iter()
            .filter(|(name, data)| {
                let lower = name.to_string_lossy().to_lowercase();
                !lower.starts_with("lo")
                    && (data.total_received() > 0 || data.total_transmitted() > 0)
            })
            .map(|(name, data)| NetworkInfo {
                interface_name: name.to_string_lossy().to_string(),
                rx_bytes_per_sec: (data.received() as f64 / elapsed_secs) as u64,
                tx_bytes_per_sec: (data.transmitted() as f64 / elapsed_secs) as u64,
                total_rx_bytes: data.total_received(),
                total_tx_bytes: data.total_transmitted(),
            })
            .collect();

        networks.sort_by(|a, b| {
            (b.rx_bytes_per_sec + b.tx_bytes_per_sec)
                .cmp(&(a.rx_bytes_per_sec + a.tx_bytes_per_sec))
                .then_with(|| {
                    (b.total_rx_bytes + b.total_tx_bytes)
                        .cmp(&(a.total_rx_bytes + a.total_tx_bytes))
                })
        });

        // --- Processes ---
        let mut processes: Vec<ProcessInfo> = self
            .system
            .processes()
            .iter()
            .map(|(pid, proc_)| {
                let user = proc_
                    .user_id()
                    .and_then(|uid| self.users.get_user_by_id(uid))
                    .map(|u| u.name().to_string())
                    .unwrap_or_else(|| "system".to_string());

                let command = proc_
                    .cmd()
                    .iter()
                    .map(|s| s.to_string_lossy())
                    .collect::<Vec<_>>()
                    .join(" ");

                let exe_path = proc_
                    .exe()
                    .map(|p| p.to_string_lossy().to_string())
                    .unwrap_or_default();

                let disk_io = proc_.disk_usage();

                ProcessInfo {
                    pid: pid.as_u32(),
                    parent_pid: proc_.parent().map(|p| p.as_u32()),
                    name: proc_.name().to_string_lossy().to_string(),
                    user,
                    command,
                    exe_path,
                    // Normalize multi-core CPU usage against total logical cores (0..100% scale)
                    cpu_percent: (proc_.cpu_usage() / logical_cores as f32).clamp(0.0, 100.0),
                    memory_bytes: proc_.memory(),
                    disk_read_bytes_per_sec: (disk_io.read_bytes as f64 / elapsed_secs) as u64,
                    disk_write_bytes_per_sec: (disk_io.written_bytes as f64 / elapsed_secs) as u64,
                    run_time_seconds: proc_.run_time(),
                    status: format!("{:?}", proc_.status()),
                }
            })
            .collect();

        // Pre-sort descending by CPU then RAM so top consumers appear first immediately.
        processes.sort_by(|a, b| {
            b.cpu_percent
                .total_cmp(&a.cpu_percent)
                .then_with(|| b.memory_bytes.cmp(&a.memory_bytes))
        });

        let timestamp_ms = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0);

        SystemStats {
            timestamp_ms,
            os_name: System::long_os_version()
                .unwrap_or_else(|_| std::env::consts::OS.to_string()),
            host_name: System::host_name().unwrap_or_else(|_| "localhost".to_string()),
            uptime_seconds: System::uptime().unwrap_or(0),
            load_avg,
            cpu,
            gpus: sensors.gpus,
            memory,
            disks,
            networks,
            processes,
        }
    }

    /// Terminates a process by PID. Attempts graceful SIGTERM first, falling back to SIGKILL.
    pub fn kill_process(&mut self, pid: u32, force: bool) -> Result<(), String> {
        let target_pid = Pid::from_u32(pid);
        self.system
            .refresh_processes(ProcessesToUpdate::Some(&[target_pid]), true);

        let process = self
            .system
            .process(target_pid)
            .ok_or_else(|| format!("Process with PID {pid} not found."))?;

        let terminated = if force {
            process.kill()
        } else {
            process
                .kill_with(Signal::Term)
                .unwrap_or_else(|| process.kill())
        };

        if terminated {
            Ok(())
        } else {
            Err(format!(
                "Failed to terminate PID {pid} (insufficient permissions or protected process)."
            ))
        }
    }
}

impl Default for SystemMonitor {
    fn default() -> Self {
        Self::new()
    }
}

fn ratio_percent(part: u64, total: u64) -> f32 {
    if total == 0 {
        0.0
    } else {
        ((part as f64 / total as f64) * 100.0) as f32
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn collects_valid_system_snapshot() {
        let mut monitor = SystemMonitor::new();
        let stats = monitor.collect();
        assert!(stats.cpu.logical_cores >= 1);
        assert!(stats.memory.total_bytes > 0);
        assert!(!stats.processes.is_empty());
        assert!(!stats.disks.is_empty());
        assert!(
            !stats.disks.iter().any(|d| d.mount_point == "/System/Volumes/Data"),
            "APFS Data sibling volume should be merged with root"
        );
        eprintln!("disks = {:#?}", stats.disks);
    }
}
