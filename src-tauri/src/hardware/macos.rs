use std::process::Command;

use sysinfo::Components;

use crate::hardware::{
    extract_cpu_temp_from_components, extract_disk_temps_from_components,
    unavailable_gpu_placeholder, HardwareMonitor,
};
use crate::models::{GpuInfo, HardwareSensors};

/// macOS hardware telemetry backend (Intel & Apple Silicon):
///
/// Architecture notes:
/// - **Temperatures (CPU / GPU / NAND):**
///   `sysinfo::Components` on macOS queries the native Apple **SMC (`AppleSMC` via IOKit)** on
///   Intel Macs and the **IOHIDEventSystem thermal sensors** (plus SMC keys like `Tp01`, `Tg05`,
///   `TH0a`) on Apple Silicon (M1–M4). No `sudo` is needed for standard read-only thermal keys
///   outside the App Sandbox.
/// - **GPU Utilization & VRAM:**
///   macOS exposes GPU performance statistics in the IOKit registry under `IOAccelerator`
///   (`PerformanceStatistics` dictionary: `Device Utilization %`, `In use system memory`,
///   `Alloc system memory`). Here we query `IOAccelerator` cleanly without unsafe FFI, and fall
///   back to `None` (`N/A` in the UI) whenever a field is unavailable on a specific macOS release.
///   For ultra-low-overhead production builds, this same IOKit registry path can be read via
///   `IOServiceMatching("IOAccelerator")` + `IORegistryEntryCreateCFProperties` in `core-foundation`.
pub struct MacOsHardwareMonitor {
    cached_gpu_name: Option<String>,
    cached_total_vram: Option<u64>,
}

impl MacOsHardwareMonitor {
    pub fn new() -> Self {
        Self {
            cached_gpu_name: None,
            cached_total_vram: None,
        }
    }

    fn extract_gpu_temp(components: &Components) -> Option<f32> {
        components
            .iter()
            .filter(|c| {
                let l = c.label().to_ascii_lowercase();
                l.contains("gpu") || l.contains("tg0")
            })
            .filter_map(|c| c.temperature())
            .find(|t| t.is_finite() && *t > 0.0 && *t < 140.0)
    }

    /// Reads `IOAccelerator` PerformanceStatistics from IOKit via `ioreg`.
    /// Runs fast (<15ms) and requires no root privileges on non-sandboxed macOS apps.
    fn sample_iokit_gpu(&mut self, components: &Components) -> GpuInfo {
        let temperature_c = Self::extract_gpu_temp(components);
        let output = Command::new("/usr/sbin/ioreg")
            .args(["-r", "-d", "1", "-w", "0", "-c", "IOAccelerator"])
            .output();

        let Ok(out) = output else {
            return GpuInfo {
                name: self
                    .cached_gpu_name
                    .clone()
                    .unwrap_or_else(|| "Apple GPU".to_string()),
                vendor: "Apple".to_string(),
                usage_percent: None,
                vram_used_bytes: None,
                vram_total_bytes: self.cached_total_vram,
                temperature_c,
                source: "IOKit/SMC".to_string(),
            };
        };

        let text = String::from_utf8_lossy(&out.stdout);

        if self.cached_gpu_name.is_none() {
            self.cached_gpu_name = extract_ioreg_string(&text, "\"model\" = \"")
                .or_else(|| extract_ioreg_string(&text, "\"IOClass\" = \""));
        }

        let usage_percent = extract_ioreg_u64(&text, "\"Device Utilization %\"=")
            .or_else(|| extract_ioreg_u64(&text, "\"GPU Activity(%)\"="))
            .map(|v| (v as f32).clamp(0.0, 100.0));

        let vram_used_bytes = extract_ioreg_u64(&text, "\"In use system memory\"=")
            .or_else(|| extract_ioreg_u64(&text, "\"vramUsedBytes\"="))
            .or_else(|| extract_ioreg_u64(&text, "\"Alloc system memory\"="));

        if self.cached_total_vram.is_none() {
            self.cached_total_vram = extract_ioreg_u64(&text, "\"VRAM,totalMB\"=")
                .map(|mb| mb.saturating_mul(1024 * 1024))
                .or_else(|| extract_ioreg_u64(&text, "\"RecommendedMaxWorkingSetSize\"="));
        }

        let name = self
            .cached_gpu_name
            .clone()
            .unwrap_or_else(|| "Apple Silicon / Integrated GPU".to_string());

        let vendor = if name.to_ascii_lowercase().contains("amd") {
            "AMD"
        } else if name.to_ascii_lowercase().contains("intel") {
            "Intel"
        } else {
            "Apple"
        };

        if usage_percent.is_none() && vram_used_bytes.is_none() && temperature_c.is_none() {
            let mut placeholder = unavailable_gpu_placeholder("IOKit/SMC (limited)");
            placeholder.name = name;
            placeholder.vendor = vendor.to_string();
            return placeholder;
        }

        GpuInfo {
            name,
            vendor: vendor.to_string(),
            usage_percent,
            vram_used_bytes,
            vram_total_bytes: self.cached_total_vram,
            temperature_c,
            source: "IOKit/SMC".to_string(),
        }
    }
}

impl HardwareMonitor for MacOsHardwareMonitor {
    fn sample(&mut self, components: &Components) -> HardwareSensors {
        // Apple Silicon labels typically include "PMU tdie" / "SOC MTR Temp" / "CPU";
        // Intel Mac SMC labels include "CPU Proximity", "CPU Die", "PECI CPU".
        let cpu_temperature_c = extract_cpu_temp_from_components(
            components,
            &[
                "cpu die",
                "cpu proximity",
                "peci cpu",
                "pmu tdie",
                "soc mtr",
                "eacc",
                "pacc",
                "cpu",
            ],
        );

        let gpu = self.sample_iokit_gpu(components);
        let disk_temperatures_c = extract_disk_temps_from_components(components);

        HardwareSensors {
            cpu_temperature_c,
            gpus: vec![gpu],
            disk_temperatures_c,
        }
    }
}

fn extract_ioreg_string(haystack: &str, needle: &str) -> Option<String> {
    let start = haystack.find(needle)? + needle.len();
    let rest = &haystack[start..];
    let end = rest.find('"')?;
    Some(rest[..end].to_string())
}

fn extract_ioreg_u64(haystack: &str, needle: &str) -> Option<u64> {
    let start = haystack.find(needle)? + needle.len();
    let digits: String = haystack[start..]
        .chars()
        .take_while(|c| c.is_ascii_digit())
        .collect();
    digits.parse::<u64>().ok()
}

/// Finder-accurate APFS/HFS+ volume capacity metadata queried directly via CoreFoundation
/// (`kCFURLVolumeAvailableCapacityForImportantUsageKey`, available since macOS 10.13).
#[derive(Debug, Clone)]
pub struct MacOsVolumeStats {
    pub volume_name: Option<String>,
    pub total_bytes: Option<u64>,
    pub available_bytes: Option<u64>,
    pub purgeable_bytes: Option<u64>,
    pub is_root_fs: bool,
    pub is_browsable: bool,
}

#[allow(non_camel_case_types)]
mod cf_ffi {
    use std::ffi::{c_char, c_void};

    pub type CFAllocatorRef = *const c_void;
    pub type CFURLRef = *const c_void;
    pub type CFStringRef = *const c_void;
    pub type CFTypeRef = *const c_void;
    pub type CFNumberRef = *const c_void;
    pub type CFBooleanRef = *const c_void;
    pub type CFErrorRef = *const c_void;
    pub type CFIndex = isize;
    pub type CFStringEncoding = u32;
    pub type CFNumberType = isize;

    pub const K_CF_NUMBER_SINT64_TYPE: CFNumberType = 4;
    pub const K_CF_STRING_ENCODING_UTF8: CFStringEncoding = 0x0800_0100;

    #[link(name = "CoreFoundation", kind = "framework")]
    unsafe extern "C" {
        pub static kCFAllocatorDefault: CFAllocatorRef;
        pub static kCFURLVolumeTotalCapacityKey: CFStringRef;
        pub static kCFURLVolumeAvailableCapacityKey: CFStringRef;
        pub static kCFURLVolumeAvailableCapacityForImportantUsageKey: CFStringRef;
        pub static kCFURLVolumeIsRootFileSystemKey: CFStringRef;
        pub static kCFURLVolumeIsBrowsableKey: CFStringRef;
        pub static kCFURLVolumeNameKey: CFStringRef;

        pub fn CFURLCreateFromFileSystemRepresentation(
            allocator: CFAllocatorRef,
            buffer: *const u8,
            buf_len: CFIndex,
            is_directory: u8,
        ) -> CFURLRef;

        pub fn CFURLCopyResourcePropertyForKey(
            url: CFURLRef,
            key: CFStringRef,
            property_value_type_ref_ptr: *mut CFTypeRef,
            error: *mut CFErrorRef,
        ) -> u8;

        pub fn CFNumberGetValue(
            number: CFNumberRef,
            the_type: CFNumberType,
            value_ptr: *mut c_void,
        ) -> u8;

        pub fn CFBooleanGetValue(boolean: CFBooleanRef) -> u8;

        pub fn CFStringGetCString(
            the_string: CFStringRef,
            buffer: *mut c_char,
            buffer_size: CFIndex,
            encoding: CFStringEncoding,
        ) -> u8;

        pub fn CFRelease(cf: CFTypeRef);
    }
}

pub fn query_volume_stats(mount_point: &str) -> Option<MacOsVolumeStats> {
    use cf_ffi::*;
    use std::ffi::{c_char, c_void, CStr};
    use std::ptr;

    let bytes = mount_point.as_bytes();
    if bytes.is_empty() {
        return None;
    }

    unsafe {
        let url = CFURLCreateFromFileSystemRepresentation(
            kCFAllocatorDefault,
            bytes.as_ptr(),
            bytes.len() as CFIndex,
            1,
        );
        if url.is_null() {
            return None;
        }

        let read_u64 = |key: CFStringRef| -> Option<u64> {
            let mut val: CFTypeRef = ptr::null();
            let mut err: CFErrorRef = ptr::null();
            let ok = CFURLCopyResourcePropertyForKey(url, key, &mut val, &mut err);
            if !err.is_null() {
                CFRelease(err);
            }
            if ok == 0 || val.is_null() {
                return None;
            }
            let mut num: i64 = 0;
            let got = CFNumberGetValue(
                val as CFNumberRef,
                K_CF_NUMBER_SINT64_TYPE,
                (&mut num as *mut i64).cast::<c_void>(),
            );
            CFRelease(val);
            if got != 0 && num >= 0 {
                Some(num as u64)
            } else {
                None
            }
        };

        let read_bool = |key: CFStringRef| -> Option<bool> {
            let mut val: CFTypeRef = ptr::null();
            let mut err: CFErrorRef = ptr::null();
            let ok = CFURLCopyResourcePropertyForKey(url, key, &mut val, &mut err);
            if !err.is_null() {
                CFRelease(err);
            }
            if ok == 0 || val.is_null() {
                return None;
            }
            let b = CFBooleanGetValue(val as CFBooleanRef) != 0;
            CFRelease(val);
            Some(b)
        };

        let read_string = |key: CFStringRef| -> Option<String> {
            let mut val: CFTypeRef = ptr::null();
            let mut err: CFErrorRef = ptr::null();
            let ok = CFURLCopyResourcePropertyForKey(url, key, &mut val, &mut err);
            if !err.is_null() {
                CFRelease(err);
            }
            if ok == 0 || val.is_null() {
                return None;
            }
            let mut buf = [0 as c_char; 512];
            let got = CFStringGetCString(
                val as CFStringRef,
                buf.as_mut_ptr(),
                buf.len() as CFIndex,
                K_CF_STRING_ENCODING_UTF8,
            );
            CFRelease(val);
            if got != 0 {
                CStr::from_ptr(buf.as_ptr())
                    .to_str()
                    .ok()
                    .map(|s| s.to_string())
                    .filter(|s| !s.is_empty())
            } else {
                None
            }
        };

        let total_bytes = read_u64(kCFURLVolumeTotalCapacityKey);
        let free_bytes = read_u64(kCFURLVolumeAvailableCapacityKey);
        let important_bytes = read_u64(kCFURLVolumeAvailableCapacityForImportantUsageKey);
        let is_root_fs = read_bool(kCFURLVolumeIsRootFileSystemKey).unwrap_or(false);
        let is_browsable = read_bool(kCFURLVolumeIsBrowsableKey).unwrap_or(true);
        let volume_name = read_string(kCFURLVolumeNameKey);

        CFRelease(url);

        let available_bytes = important_bytes.or(free_bytes);
        let purgeable_bytes = match (important_bytes, free_bytes) {
            (Some(imp), Some(free)) if imp > free => Some(imp - free),
            _ => None,
        };

        Some(MacOsVolumeStats {
            volume_name,
            total_bytes,
            available_bytes,
            purgeable_bytes,
            is_root_fs,
            is_browsable,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_ioreg_performance_statistics() {
        let sample = r#"
          "model" = "Apple M3 Max"
          "PerformanceStatistics" = {"Device Utilization %"=42,"In use system memory"=1073741824}
        "#;
        assert_eq!(
            extract_ioreg_string(sample, "\"model\" = \""),
            Some("Apple M3 Max".to_string())
        );
        assert_eq!(
            extract_ioreg_u64(sample, "\"Device Utilization %\"="),
            Some(42)
        );
        assert_eq!(
            extract_ioreg_u64(sample, "\"In use system memory\"="),
            Some(1_073_741_824)
        );
    }
}
