use std::fs;
use std::path::Path;

use sysinfo::Components;

use crate::hardware::{
    extract_cpu_temp_from_components, extract_disk_temps_from_components,
    unavailable_gpu_placeholder, HardwareMonitor,
};
use crate::models::{GpuInfo, HardwareSensors};

/// Linux hardware telemetry backend:
/// - CPU & Storage temperatures via `/sys/class/hwmon` (exposed through `sysinfo::Components`:
///   `coretemp`, `k10temp`, `zenpower`, `nvme`, `drivetemp`).
/// - NVIDIA GPUs via `nvml-wrapper` (dynamically loads `libnvidia-ml.so.1`).
/// - AMD GPUs via `/sys/class/drm/card*/device/` (`gpu_busy_percent`, `mem_info_vram_*`, `hwmon`).
pub struct LinuxHardwareMonitor {
    #[cfg(feature = "nvidia")]
    nvml: Option<nvml_wrapper::Nvml>,
}

impl LinuxHardwareMonitor {
    pub fn new() -> Self {
        #[cfg(feature = "nvidia")]
        let nvml = match nvml_wrapper::Nvml::init() {
            Ok(instance) => Some(instance),
            Err(err) => {
                log::debug!("NVML initialization skipped/unavailable on Linux: {err}");
                None
            }
        };

        Self {
            #[cfg(feature = "nvidia")]
            nvml,
        }
    }

    #[cfg(feature = "nvidia")]
    fn sample_nvidia_gpus(&self) -> Vec<GpuInfo> {
        use nvml_wrapper::enum_wrappers::device::TemperatureSensor;

        let Some(nvml) = &self.nvml else {
            return Vec::new();
        };

        let count = nvml.device_count().unwrap_or(0);
        let mut gpus = Vec::with_capacity(count as usize);

        for idx in 0..count {
            if let Ok(device) = nvml.device_by_index(idx) {
                let name = device.name().unwrap_or_else(|_| format!("NVIDIA GPU #{idx}"));
                let usage_percent = device
                    .utilization_rates()
                    .ok()
                    .map(|u| u.gpu as f32);
                let mem = device.memory_info().ok();
                let temperature_c = device
                    .temperature(TemperatureSensor::Gpu)
                    .ok()
                    .map(|t| t as f32);

                gpus.push(GpuInfo {
                    name,
                    vendor: "NVIDIA".to_string(),
                    usage_percent,
                    vram_used_bytes: mem.as_ref().map(|m| m.used),
                    vram_total_bytes: mem.as_ref().map(|m| m.total),
                    temperature_c,
                    source: "NVML".to_string(),
                });
            }
        }

        gpus
    }

    /// Reads AMD / Intel DRM sysfs metrics when present (`/sys/class/drm/card*/device`).
    fn sample_drm_sysfs_gpus(&self, components: &Components) -> Vec<GpuInfo> {
        let mut gpus = Vec::new();
        let Ok(entries) = fs::read_dir("/sys/class/drm") else {
            return gpus;
        };

        for entry in entries.flatten() {
            let file_name = entry.file_name().to_string_lossy().to_string();
            if !file_name.starts_with("card") || file_name.contains('-') {
                continue;
            }

            let device_dir = entry.path().join("device");
            let vendor_hex = read_trimmed(&device_dir.join("vendor")).unwrap_or_default();
            let (vendor, is_amd) = match vendor_hex.as_str() {
                "0x1002" => ("AMD", true),
                "0x8086" => ("Intel", false),
                _ => continue,
            };

            let usage_percent = read_trimmed(&device_dir.join("gpu_busy_percent"))
                .and_then(|s| s.parse::<f32>().ok());
            let vram_used_bytes = read_trimmed(&device_dir.join("mem_info_vram_used"))
                .and_then(|s| s.parse::<u64>().ok());
            let vram_total_bytes = read_trimmed(&device_dir.join("mem_info_vram_total"))
                .and_then(|s| s.parse::<u64>().ok());

            let temperature_c = read_drm_hwmon_temp(&device_dir).or_else(|| {
                if is_amd {
                    components
                        .iter()
                        .find(|c| {
                            let l = c.label().to_ascii_lowercase();
                            l.contains("amdgpu") || l.contains("edge") || l.contains("junction")
                        })
                        .and_then(|c| c.temperature())
                } else {
                    None
                }
            });

            if usage_percent.is_some() || vram_total_bytes.is_some() || temperature_c.is_some() {
                gpus.push(GpuInfo {
                    name: format!("{vendor} GPU ({file_name})"),
                    vendor: vendor.to_string(),
                    usage_percent,
                    vram_used_bytes,
                    vram_total_bytes,
                    temperature_c,
                    source: "sysfs-drm".to_string(),
                });
            }
        }

        gpus
    }
}

impl HardwareMonitor for LinuxHardwareMonitor {
    fn sample(&mut self, components: &Components) -> HardwareSensors {
        let cpu_temperature_c = extract_cpu_temp_from_components(
            components,
            &["tctl", "tdie", "package id 0", "k10temp", "coretemp", "cpu"],
        );

        let mut gpus = Vec::new();
        #[cfg(feature = "nvidia")]
        gpus.extend(self.sample_nvidia_gpus());
        gpus.extend(self.sample_drm_sysfs_gpus(components));

        if gpus.is_empty() {
            gpus.push(unavailable_gpu_placeholder("hwmon/NVML unavailable"));
        }

        let disk_temperatures_c = extract_disk_temps_from_components(components);

        HardwareSensors {
            cpu_temperature_c,
            gpus,
            disk_temperatures_c,
        }
    }
}

fn read_trimmed(path: &Path) -> Option<String> {
    fs::read_to_string(path).ok().map(|s| s.trim().to_string())
}

fn read_drm_hwmon_temp(device_dir: &Path) -> Option<f32> {
    let hwmon_dir = device_dir.join("hwmon");
    let entries = fs::read_dir(hwmon_dir).ok()?;
    for entry in entries.flatten() {
        if let Some(millideg) = read_trimmed(&entry.path().join("temp1_input"))
            .and_then(|v| v.parse::<f32>().ok())
        {
            return Some(millideg / 1000.0);
        }
    }
    None
}
