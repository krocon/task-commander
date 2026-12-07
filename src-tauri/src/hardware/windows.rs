use sysinfo::Components;

use crate::hardware::{
    extract_cpu_temp_from_components, extract_disk_temps_from_components,
    unavailable_gpu_placeholder, HardwareMonitor,
};
use crate::models::{GpuInfo, HardwareSensors};

/// Windows hardware telemetry backend:
/// - **NVIDIA GPUs:** `nvml-wrapper` dynamically loads `nvml.dll` from the NVIDIA driver.
/// - **CPU / Mainboard / S.M.A.R.T. Storage Temperatures:**
///   Windows does not expose accurate CPU die or NVMe/SATA temperatures to unprivileged user-mode
///   apps via standard Win32 APIs (only basic ACPI `MSAcpi_ThermalZoneTemperature` via WMI, which
///   requires Administrator rights and is often static or missing).
///   For full sensor coverage on Windows, Task Commander supports two clean integration paths:
///   1. **WMI (`root\LibreHardwareMonitor`)**: If LibreHardwareMonitor runs as a background
///      service / Tauri Sidecar (`externalBin`), enable the `windows-wmi` Cargo feature to query
///      `SELECT Name, SensorType, Value, Parent FROM Sensor WHERE SensorType = 'Temperature'`.
///   2. **Graceful fallback (`Option<f32> = None`)**: When neither elevated WMI nor the sidecar
///      is active, `sysinfo::Components` is queried first and missing sensors cleanly report `None`
///      so the Angular UI displays `N/A`.
pub struct WindowsHardwareMonitor {
    #[cfg(feature = "nvidia")]
    nvml: Option<nvml_wrapper::Nvml>,
}

impl WindowsHardwareMonitor {
    pub fn new() -> Self {
        #[cfg(feature = "nvidia")]
        let nvml = match nvml_wrapper::Nvml::init() {
            Ok(instance) => Some(instance),
            Err(err) => {
                log::debug!("NVML initialization skipped/unavailable on Windows: {err}");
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

    /// Optional LibreHardwareMonitor WMI bridge (compiled when `--features windows-wmi` is active).
    /// Queries `root\LibreHardwareMonitor` published by an elevated LibreHardwareMonitor instance
    /// or a bundled Tauri sidecar helper.
    #[cfg(feature = "windows-wmi")]
    fn sample_lhm_wmi_temperatures() -> (Option<f32>, Vec<(String, f32)>) {
        use serde::Deserialize;
        use wmi::{COMLibrary, WMIConnection};

        #[derive(Deserialize)]
        #[serde(rename_all = "PascalCase")]
        struct LhmSensor {
            name: String,
            parent: String,
            value: f32,
        }

        let Ok(com_lib) = COMLibrary::new() else {
            return (None, Vec::new());
        };
        let Ok(wmi_con) = WMIConnection::with_namespace_path("ROOT\\LibreHardwareMonitor", com_lib)
        else {
            return (None, Vec::new());
        };

        let query = "SELECT Name, Parent, Value FROM Sensor WHERE SensorType = 'Temperature'";
        let Ok(results): Result<Vec<LhmSensor>, _> = wmi_con.raw_query(query) else {
            return (None, Vec::new());
        };

        let mut cpu_temp = None;
        let mut disk_temps = Vec::new();

        for sensor in results {
            let name_lower = sensor.name.to_ascii_lowercase();
            let parent_lower = sensor.parent.to_ascii_lowercase();

            if cpu_temp.is_none()
                && (name_lower.contains("cpu package") || name_lower.contains("tctl/tdie"))
            {
                cpu_temp = Some(sensor.value);
            } else if parent_lower.contains("nvme") || parent_lower.contains("hdd") {
                disk_temps.push((format!("{} ({})", sensor.name, sensor.parent), sensor.value));
            }
        }

        (cpu_temp, disk_temps)
    }
}

impl HardwareMonitor for WindowsHardwareMonitor {
    fn sample(&mut self, components: &Components) -> HardwareSensors {
        let mut cpu_temperature_c =
            extract_cpu_temp_from_components(components, &["cpu package", "cpu", "thermal"]);
        let mut disk_temperatures_c = extract_disk_temps_from_components(components);

        #[cfg(feature = "windows-wmi")]
        {
            let (lhm_cpu, lhm_disks) = Self::sample_lhm_wmi_temperatures();
            if cpu_temperature_c.is_none() {
                cpu_temperature_c = lhm_cpu;
            }
            if disk_temperatures_c.is_empty() {
                disk_temperatures_c = lhm_disks;
            }
        }

        let mut gpus = Vec::new();
        #[cfg(feature = "nvidia")]
        gpus.extend(self.sample_nvidia_gpus());

        if gpus.is_empty() {
            gpus.push(unavailable_gpu_placeholder(
                "NVML/WMI (requires NVIDIA or LHM sidecar)",
            ));
        }

        HardwareSensors {
            cpu_temperature_c,
            gpus,
            disk_temperatures_c,
        }
    }
}
