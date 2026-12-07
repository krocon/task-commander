use crate::models::{GpuInfo, HardwareSensors};
use sysinfo::Components;

#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "macos")]
pub mod macos;
#[cfg(target_os = "windows")]
mod windows;

/// Platform-agnostic trait for reading hardware sensors (temperatures, GPU telemetry, S.M.A.R.T.).
///
/// Every sensor value is modeled as `Option<f32>` / `Option<u64>` so the frontend can safely
/// render `N/A` when permissions are missing or a sensor does not exist on the host hardware.
pub trait HardwareMonitor: Send + Sync {
    /// Refreshes internal OS handles / sensor caches and returns the latest hardware readings.
    fn sample(&mut self, components: &Components) -> HardwareSensors;

    /// Matches a disk name or mount point against the collected drive temperature sensors.
    fn match_disk_temperature(
        &self,
        disk_name: &str,
        mount_point: &str,
        sensors: &HardwareSensors,
    ) -> Option<f32> {
        let name_lower = disk_name.to_ascii_lowercase();
        let mount_lower = mount_point.to_ascii_lowercase();

        for (label, temp) in &sensors.disk_temperatures_c {
            let label_lower = label.to_ascii_lowercase();
            if !name_lower.is_empty()
                && (label_lower.contains(&name_lower) || name_lower.contains(&label_lower))
            {
                return Some(*temp);
            }
            if mount_lower != "/"
                && !mount_lower.is_empty()
                && label_lower.contains(&mount_lower)
            {
                return Some(*temp);
            }
        }

        // Fallback: if there is a single generic NVMe/drive composite temperature sensor.
        if sensors.disk_temperatures_c.len() == 1 {
            return Some(sensors.disk_temperatures_c[0].1);
        }

        None
    }
}

/// Instantiates the appropriate `HardwareMonitor` backend for the active operating system.
pub fn create_hardware_monitor() -> Box<dyn HardwareMonitor> {
    #[cfg(target_os = "linux")]
    {
        Box::new(linux::LinuxHardwareMonitor::new())
    }
    #[cfg(target_os = "macos")]
    {
        Box::new(macos::MacOsHardwareMonitor::new())
    }
    #[cfg(target_os = "windows")]
    {
        Box::new(windows::WindowsHardwareMonitor::new())
    }
    #[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
    {
        Box::new(FallbackHardwareMonitor)
    }
}

/// Shared helper: extracts a reasonable CPU package/die temperature from `sysinfo::Components`.
pub(crate) fn extract_cpu_temp_from_components(
    components: &Components,
    preferred_keywords: &[&str],
) -> Option<f32> {
    // 1. Prefer known package / die / SoC sensor labels.
    for keyword in preferred_keywords {
        if let Some(temp) = components
            .iter()
            .filter(|c| c.label().to_ascii_lowercase().contains(keyword))
            .filter_map(|c| c.temperature())
            .find(|t| t.is_finite() && *t > 0.0 && *t < 150.0)
        {
            return Some(temp);
        }
    }

    // 2. Fallback: average any sensor containing "cpu" or "core".
    let core_temps: Vec<f32> = components
        .iter()
        .filter(|c| {
            let l = c.label().to_ascii_lowercase();
            l.contains("cpu") || l.contains("core") || l.contains("tdie") || l.contains("tctl")
        })
        .filter_map(|c| c.temperature())
        .filter(|t| t.is_finite() && *t > 0.0 && *t < 150.0)
        .collect();

    if !core_temps.is_empty() {
        let sum: f32 = core_temps.iter().sum();
        return Some(sum / core_temps.len() as f32);
    }

    None
}

/// Shared helper: collects drive / NVMe temperatures exposed via `sysinfo::Components`.
pub(crate) fn extract_disk_temps_from_components(components: &Components) -> Vec<(String, f32)> {
    components
        .iter()
        .filter_map(|c| {
            let label = c.label();
            let lower = label.to_ascii_lowercase();
            let is_storage = lower.contains("nvme")
                || lower.contains("ssd")
                || lower.contains("hdd")
                || lower.contains("drivetemp")
                || lower.contains("nand")
                || lower.contains("disk")
                || lower.contains("composite");
            if !is_storage {
                return None;
            }
            let temp = c.temperature()?;
            if temp.is_finite() && temp > 0.0 && temp < 130.0 {
                Some((label.to_string(), temp))
            } else {
                None
            }
        })
        .collect()
}

/// Shared helper: builds a placeholder GPU entry when no vendor telemetry backend is available.
pub(crate) fn unavailable_gpu_placeholder(reason: &str) -> GpuInfo {
    GpuInfo {
        name: "No supported GPU telemetry detected".to_string(),
        vendor: "Unknown".to_string(),
        usage_percent: None,
        vram_used_bytes: None,
        vram_total_bytes: None,
        temperature_c: None,
        source: reason.to_string(),
    }
}

#[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
struct FallbackHardwareMonitor;

#[cfg(not(any(target_os = "linux", target_os = "macos", target_os = "windows")))]
impl HardwareMonitor for FallbackHardwareMonitor {
    fn sample(&mut self, components: &Components) -> HardwareSensors {
        HardwareSensors {
            cpu_temperature_c: extract_cpu_temp_from_components(components, &["cpu", "package"]),
            gpus: vec![unavailable_gpu_placeholder("Fallback")],
            disk_temperatures_c: extract_disk_temps_from_components(components),
        }
    }
}
