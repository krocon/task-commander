



# Rolle & Ziel
Du bist ein Senior Fullstack- und System-Entwickler mit tiefgreifender Expertise in Rust, Tauri v2 und modernem Angular (v22, Zoneless, Signals).
Deine Aufgabe ist es, die Architektur und das initiale Code-Gerüst für einen plattformübergreifenden Task-Manager (Windows, macOS, Linux) zu entwerfen und zu implementieren.

# Tech-Stack & Anforderungen
- **Backend:** Rust + Tauri v2
- **Frontend:** Angular 22 (strictly Zoneless via `provideExperimentalZonelessChangeDetection()` / `provideZonelessChangeDetection()`, Standalone Components, Angular Signals für State Management, TailwindCSS für das Styling)
- **Zielplattformen:** Windows, macOS (Intel & Apple Silicon), Linux
- **Kernfunktionen (Metriken):**
    1. CPU: Gesamtauslastung (%), Auslastung pro Kern, Taktfrequenz und **Temperatur (°C)**.
    2. GPU: Auslastung (%), VRAM-Nutzung und **Temperatur (°C)**.
    3. Memory (RAM & Swap): Belegt, Frei, Gesamt (in GB/MB) und Auslastung (%).
    4. Storage (HDD/SSD/NVMe): Speicherplatzbelegung, Lese-/Schreibrate und **Temperatur (°C)** (S.M.A.R.T. / Sensoren).
    5. Prozessliste: Laufende Prozesse mit PID, Name, CPU-%, RAM-Nutzung und der Möglichkeit, einen Prozess zu beenden (`kill`).

# Architektonische Vorgaben

## github:

https://github.com/krocon/task-commander.git

## Lokal:

/Users/marckronberg/dev.nosync/task-commander

## 1. Rust Backend (Tauri v2)
- Nutze für Standard-Metriken die Crate `sysinfo`.
- Baue eine saubere **Plattform-Abstraktionsschicht** (z. B. ein `HardwareMonitor` Trait mit OS-spezifischen Modulen via `#[cfg(target_os = "...")]`), da Temperaturen nicht einheitlich auslesbar sind:
    - **Linux:** Nutze `sysinfo` Components (`/sys/class/hwmon`) und optional `nvml-wrapper` für NVIDIA-GPUs.
    - **macOS:** Nutze `sysinfo` und erkläre/integriere den Ansatz über `IOKit` / SMC (für Intel & Apple Silicon Sensoren).
    - **Windows:** Nutze `sysinfo`, `nvml-wrapper` (NVIDIA) und zeige, wie WMI oder ein Sidecar/Treiber-Ansatz (wie LibreHardwareMonitor) für Mainboard-/HDD-Temperaturen angebunden wird.
- Alle Sensor-Werte müssen als `Option<f32>` modelliert werden, damit das Frontend sauber `N/A` anzeigen kann, falls Admin-Rechte fehlen oder ein Sensor nicht existiert.
- **IPC-Kommunikation:** Nutze Tauri v2 `Channels` (`tauri::ipc::Channel`) oder ein effizientes Event-Streaming in einem Background-Thread (z. B. 1000ms Intervall), statt das Frontend ständig pollen zu lassen.

## 2. Angular 22 Frontend (Zoneless)
- Verzichte komplett auf `zone.js`.
- Nutze **Angular Signals** (`signal`, `computed`, `effect`) als Single Source of Truth für die eingehenden Tauri-Datenströme.
- Erstelle ein sauberes, dunkles Dashboard-Layout (Dark Mode) mit übersichtlichen Kacheln (Cards) für CPU, GPU, RAM und Disks sowie einer filterbaren, sortierbaren Prozesstabelle.
- Achte darauf, dass Updates aus dem Tauri-IPC-Listener sauber die Signals aktualisieren, sodass Angulars Zoneless Change Detection effizient triggert.

# Gewünschter Output (Schritt-für-Schritt)
Bitte liefere mir:
1. **Projektstruktur:** Den kompletten Verzeichnisbaum für das Tauri- + Angular-Projekt.
2. **Cargo.toml & package.json:** Alle benötigten Dependencies und Tauri v2 Capabilities/Permissions.
3. **Rust-Implementierung:**
    - Die Datenstrukturen (`SystemStats`, `CpuInfo`, `GpuInfo`, `DiskInfo`, `ProcessInfo`) mit `serde::Serialize`.
    - Das OS-Abstraktions-Modul für die Temperatur- und Sensorabfrage (inklusive Fallback-Logik).
    - Den Tauri-Command / Background-Loop, der die Daten via Tauri v2 Channel an das Frontend streamt.
4. **Angular 22 Implementierung:**
    - Die `app.config.ts` (Zoneless-Setup).
    - Einen `SystemMonitorService`, der den Tauri-Stream empfängt und als `ReadonlySignal` bereitstellt.
    - Die Haupt-Dashboard-Komponente (HTML + TypeScript) inklusive sauberer Behandlung von `null`-Werten bei fehlenden Temperatursensoren.
5. **Plattform-Hinweise:** Kurze Checkliste, welche Berechtigungen (z. B. `sudo`, Admin-Manifest unter Windows, Entitlements unter macOS) für das Auslesen der HDD- und CPU-Temperaturen nötig sind.
