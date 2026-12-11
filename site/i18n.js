(() => {
  'use strict';
  const STORAGE_KEY = 'task-commander-site-lang';
  const SUPPORTED = ['en', 'de', 'fr', 'es', 'pl', 'ru'];

  const T = {
    en: {
      pageTitle: 'Task Commander — Real-Time Cross-Platform System & Process Monitor',
      metaDescription: 'Real-time system & process monitor for macOS, Windows & Linux built with Tauri 2, Rust, and Angular 22 Zoneless. Per-core CPU, GPU/VRAM, RAM/Swap, NVMe temperatures, process tree, and 17 themes.',
      skipLink: 'Skip to main content', navAria: 'Primary', navTelemetry: 'Live Views', navThemes: '17 Themes', navSensors: 'Sensors', navFaq: 'FAQ', navDownload: 'Download', themeToggleAria: 'Toggle color theme', langLabel: 'Language',
      heroEyebrow: 'Tauri 2 Channels · Rust sysinfo · Angular 22 Zoneless',
      heroTitle: 'Every core, sensor, and process — streamed live in native Rust.',
      heroLead: 'Real-time system & process monitor for macOS, Windows, and Linux: per-core CPU sparklines, GPU & VRAM, RAM/Swap, NVMe temperatures, GuiExpert process tree, and 17 modern & retro CRT themes.',
      heroDownload: 'Download Task Commander', heroViaTc: 'Install via Tool Commander', heroGithub: 'Source on GitHub',
      pulsePauseAria: 'Pause live motion', pulsePlayAria: 'Play live motion',
      viewTabsAria: 'Task Commander views', vSystem: 'System Overview', vPerf: 'Per-Core 60s Graphs', vProc: 'Process Table & Tree', vPicker: 'Theme Picker (17)',
      altSystem: 'Task Commander System Overview with CPU, GPU, RAM, Disk, Network and Top Processes',
      altPerf: 'Task Commander Per-Core Performance view with 60-second history across all CPU cores',
      altProc: 'Task Commander Running Processes view powered by GuiExpert Table',
      altPicker: 'Task Commander visual 17-theme gallery picker',
      s0Title: '6-Card Live Overview', s0Desc: 'CPU, GPU/VRAM, RAM/Swap, NVMe I/O & temperature, network rates, and top processes at a glance.',
      s1Title: 'Per-Core 60s History', s1Desc: 'Inspect every logical core individually or switch to combined CPU + temperature timelines.',
      s2Title: 'GuiExpert Process Table', s2Desc: 'Flat list, Parent-Child Tree (F5), or Grouped view with instant filter (/), CSV/JSON export & safe kill.',
      s3Title: '17 Instant Themes', s3Desc: 'Preview Modern Dark, Light, One Dark, Solarized, Matrix, Amber CRT, C64 & Norton Commander live.',
      themesEyebrow: '13 Modern + 4 Retro Classics', themesHeading: 'Try real Task Commander themes live right here.',
      themesLead: 'Click any preset below to swap between authentic 2x screenshots — from crisp Modern Dark & Light to phosphor Matrix green, Amber CRT, and classic Norton Commander blue.',
      themePresetsAria: 'Theme presets',
      sensEyebrow: 'Native Rust HardwareMonitor Trait', sensHeading: 'Push-streamed telemetry. Zero frontend polling.',
      sc1Title: 'Streaming Rust Push Loop', sc1Desc: 'A single Rust background thread pushes {{code:SystemStats}} snapshots at 500 ms–5 s intervals directly into Angular 22 Zoneless Signals — no {{code:zone.js}} overhead.',
      sc2Title: 'Apple Silicon & Intel Sensors', sc2Desc: 'Reads CPU clock, per-core load, memory pressure, APFS purgeable space, and SMC thermal sensors cleanly with graceful {{code:N/A}} fallbacks.',
      sc3Title: 'Direct /sys/class/hwmon & GPU', sc3Desc: 'Queries kernel {{code:hwmon}} thermal zones and optional NVIDIA NVML VRAM/GPU metrics natively without heavy external agents.',
      sc4Title: 'Cross-Platform Parity', sc4Desc: 'Identical high-FPS UI, GuiExpert virtualized process table, process tree view, and safe termination confirmation across all three desktop OSes.',
      keysHeading: 'Instant Keyboard Control', kTabs: 'System / Performance / Processes', kFilter: 'Filter processes by name, PID, or user', kPause: 'Pause / Resume live stream', kTree: 'Toggle Process Tree / Theme Picker',
      faqEyebrow: 'Questions & Answers', faqHeading: 'Good to Know',
      faq1Q: 'How much CPU does Task Commander itself consume?', faq1A: 'Minimal. Telemetry sampling runs in a compiled Rust thread and updates only changed Angular 22 Signals via Tauri v2 Channels. You can also choose intervals from 500 ms up to 5 s or pause anytime with Space.',
      faq2Q: 'Why do some temperature sensors show N/A?', faq2A: 'Every sensor value is modeled as Option<f32> in Rust. If your hardware doesn’t expose a sensor or lacks elevated privileges on your OS, Task Commander displays N/A honestly instead of faking readings.',
      faq3Q: 'Can I export the current process snapshot?', faq3A: 'Yes. The Processes tab lets you filter, switch between List, Parent-Child Tree (F5), and Grouped views, and export directly to CSV or JSON.',
      footerLicense: 'MIT License © 2026 Marc Kronberg', footerTc: 'Tool Commander', footerAll: 'All Products',
    },
    de: {
      pageTitle: 'Task Commander — Echtzeit-System- & Prozess-Monitor für macOS, Windows & Linux',
      metaDescription: 'Echtzeit-System- & Prozess-Monitor mit Tauri 2, Rust und Angular 22 Zoneless: Pro-Kern-CPU, GPU/VRAM, RAM/Swap, NVMe-Temperaturen, Prozessbaum und 17 Themes.',
      skipLink: 'Zum Hauptinhalt springen', navAria: 'Hauptnavigation', navTelemetry: 'Live-Ansichten', navThemes: '17 Themes', navSensors: 'Sensoren', navFaq: 'FAQ', navDownload: 'Download', themeToggleAria: 'Farbschema umschalten', langLabel: 'Sprache',
      heroEyebrow: 'Tauri 2 Channels · Rust sysinfo · Angular 22 Zoneless',
      heroTitle: 'Jeder Kern, Sensor und Prozess — live in nativem Rust gestreamt.',
      heroLead: 'Echtzeit-System- & Prozess-Monitor für macOS, Windows und Linux: Pro-Kern-CPU-Sparklines, GPU & VRAM, RAM/Swap, NVMe-Temperaturen, GuiExpert-Prozessbaum und 17 moderne & Retro-Themes.',
      heroDownload: 'Task Commander laden', heroViaTc: 'Per Tool Commander installieren', heroGithub: 'Quellcode auf GitHub',
      pulsePauseAria: 'Live-Animation pausieren', pulsePlayAria: 'Live-Animation abspielen',
      viewTabsAria: 'Task-Commander-Ansichten', vSystem: 'System-Übersicht', vPerf: '60s-Pro-Kern-Graphen', vProc: 'Prozesse & Baum (F5)', vPicker: 'Theme-Auswahl (17)',
      altSystem: 'Task Commander System-Übersicht mit CPU, GPU, RAM, Speicher, Netzwerk und Top-Prozessen',
      altPerf: 'Task Commander Leistungsansicht mit 60-Sekunden-Verlauf für jeden CPU-Kern',
      altProc: 'Task Commander Prozesstabelle mit GuiExpert Table, Baumansicht, Filter und CSV/JSON-Export',
      altPicker: 'Task Commander Farbschema-Dialog mit 17 Themes und Live-Vorschau',
      s0Title: '6-Karten-Live-Übersicht', s0Desc: 'CPU, GPU/VRAM, RAM/Swap, NVMe-I/O & Temperatur, Netzwerk-Durchsatz und Top-Prozesse auf einen Blick.',
      s1Title: '60-Sekunden-Kern-Verlauf', s1Desc: 'Beobachte jeden logischen Kern einzeln oder wechsle zur kombinierten CPU- + Temperatur-Kurve.',
      s2Title: 'GuiExpert-Prozesstabelle', s2Desc: 'Liste, Prozessbaum (F5) oder gruppierte Ansicht mit Live-Filter (/), CSV/JSON-Export & sicherem Beenden.',
      s3Title: '17 Sofort-Themes', s3Desc: 'Live-Vorschau für Modern Dark, Light, One Dark, Solarized, Matrix, Amber CRT, C64 & Norton Commander.',
      themesEyebrow: '13 Moderne + 4 Retro-Klassiker', themesHeading: 'Probiere echte Task-Commander-Themes direkt hier aus.',
      themesLead: 'Klicke ein Theme an und wechsle sofort zwischen echten 2x-Screenshots — von Modern Dark & Light bis Matrix-Phosphorgrün, Amber CRT und Norton-Commander-Blau.',
      themePresetsAria: 'Theme-Auswahl',
      sensEyebrow: 'Natives Rust HardwareMonitor-Trait', sensHeading: 'Push-Telemetrie per Channel. Kein Frontend-Polling.',
      sc1Title: 'Rust-Push-Loop per Channel', sc1Desc: 'Ein einzelner Rust-Thread pusht {{code:SystemStats}}-Snapshots im 500-ms- bis 5-s-Takt direkt in Angular-22-Zoneless-Signals — ganz ohne {{code:zone.js}}.',
      sc2Title: 'Apple-Silicon- & Intel-Sensoren', sc2Desc: 'Liest CPU-Takt, Kern-Last, Speicherdruck, löschbaren APFS-Platz und SMC-Sensoren sauber mit ehrlichem {{code:N/A}}-Fallback.',
      sc3Title: 'Direktes /sys/class/hwmon & GPU', sc3Desc: 'Liest Kernel-{{code:hwmon}}-Thermalzonen und optionale NVIDIA-NVML-Metriken nativ ohne schwere Hintergrund-Agenten.',
      sc4Title: 'Cross-Plattform-Parität', sc4Desc: 'Identisches High-FPS-UI, virtualisierte GuiExpert-Prozesstabelle, Baumansicht und Sicherheitsabfrage auf allen drei Betriebssystemen.',
      keysHeading: 'Blitzschnelle Tastatur-Steuerung', kTabs: 'System / Leistung / Prozesse', kFilter: 'Prozesse nach Name, PID oder User filtern', kPause: 'Live-Stream pausieren / fortsetzen', kTree: 'Prozessbaum / Theme-Auswahl öffnen',
      faqEyebrow: 'Fragen & Antworten', faqHeading: 'Gut zu wissen',
      faq1Q: 'Wie viel CPU verbraucht Task Commander selbst?', faq1A: 'Minimal. Das Sampling läuft in einem kompilierten Rust-Thread und aktualisiert über Tauri-v2-Channels gezielt geänderte Angular-Signals. Intervall frei wählbar (500 ms bis 5 s) oder mit Leertaste pausierbar.',
      faq2Q: 'Warum zeigen einzelne Temperatursensoren N/A?', faq2A: 'Jeder Sensorwert ist in Rust als Option<f32> modelliert. Fehlt ein Sensor oder eine Systemberechtigung, zeigt Task Commander ehrlich N/A statt geschätzter Werte.',
      faq3Q: 'Kann ich die aktuelle Prozessliste exportieren?', faq3A: 'Ja. Im Tab Prozesse kannst du filtern, zwischen Liste, Baum (F5) und Gruppierung wechseln und direkt als CSV oder JSON exportieren.',
      footerLicense: 'MIT-Lizenz © 2026 Marc Kronberg', footerTc: 'Tool Commander', footerAll: 'Alle Produkte',
    },
    fr: {
      pageTitle: 'Task Commander — Moniteur système et processus temps réel multiplateforme',
      metaDescription: 'Moniteur système temps réel pour macOS, Windows et Linux sur Tauri 2, Rust et Angular 22 Zoneless : CPU par cœur, GPU/VRAM, RAM, températures NVMe, arbre de processus et 17 thèmes.',
      skipLink: 'Aller au contenu principal', navAria: 'Navigation principale', navTelemetry: 'Vues live', navThemes: '17 Thèmes', navSensors: 'Capteurs', navFaq: 'FAQ', navDownload: 'Télécharger', themeToggleAria: 'Changer le thème', langLabel: 'Langue',
      heroEyebrow: 'Tauri 2 Channels · Rust sysinfo · Angular 22 Zoneless',
      heroTitle: 'Chaque cœur, capteur et processus — diffusé en direct par Rust.',
      heroLead: 'Moniteur système temps réel pour macOS, Windows et Linux : courbes CPU par cœur, GPU & VRAM, RAM/Swap, températures SSD, arbre GuiExpert et 17 thèmes modernes et rétro CRT.',
      heroDownload: 'Télécharger Task Commander', heroViaTc: 'Installer via Tool Commander', heroGithub: 'Code sur GitHub',
      pulsePauseAria: 'Mettre en pause', pulsePlayAria: 'Lancer',
      viewTabsAria: 'Vues Task Commander', vSystem: 'Vue système', vPerf: 'Graphes 60s / cœur', vProc: 'Processus & Arbre', vPicker: '17 Thèmes',
      altSystem: 'Vue d’ensemble système de Task Commander', altPerf: 'Historique 60s par cœur CPU', altProc: 'Table des processus GuiExpert', altPicker: 'Sélecteur de 17 thèmes',
      s0Title: '6 cartes temps réel', s0Desc: 'CPU, GPU/VRAM, RAM/Swap, disques & températures, réseau et top processus.',
      s1Title: 'Historique 60s par cœur', s1Desc: 'Inspectez chaque cœur logique ou la courbe combinée CPU + température.',
      s2Title: 'Table GuiExpert', s2Desc: 'Liste, arbre parent-enfant (F5), regroupement, filtre (/), export CSV/JSON et arrêt sûr.',
      s3Title: '17 thèmes instantanés', s3Desc: 'Modern Dark, Light, One Dark, Solarized, Matrix, Amber CRT, C64 & Norton Commander.',
      themesEyebrow: '13 Modernes + 4 Classiques Rétro', themesHeading: 'Essayez les thèmes Task Commander ici en direct.',
      themesLead: 'Cliquez sur un thème pour afficher de véritables captures 2x — de Modern Dark à Matrix vert, Amber CRT et Norton Commander.',
      themePresetsAria: 'Thèmes',
      sensEyebrow: 'Trait Rust HardwareMonitor', sensHeading: 'Télémétrie poussée par canal. Zéro polling frontend.',
      sc1Title: 'Boucle Rust push', sc1Desc: 'Un thread Rust pousse {{code:SystemStats}} toutes les 500 ms–5 s dans Angular 22 sans {{code:zone.js}}.',
      sc2Title: 'Capteurs Apple Silicon & Intel', sc2Desc: 'Fréquence CPU, charge par cœur, APFS et SMC avec repli propre {{code:N/A}}.',
      sc3Title: 'Linux hwmon & NVIDIA NVML', sc3Desc: 'Interroge directement {{code:hwmon}} et NVML sans agent lourd.',
      sc4Title: 'Parité multiplateforme', sc4Desc: 'Même interface fluide, arbre de processus et confirmation d’arrêt sur les trois OS.',
      keysHeading: 'Contrôle au clavier', kTabs: 'Système / Performances / Processus', kFilter: 'Filtrer par nom, PID ou utilisateur', kPause: 'Pause / Reprise du flux', kTree: 'Arbre des processus / Thèmes',
      faqEyebrow: 'Questions fréquentes', faqHeading: 'Bon à savoir',
      faq1Q: 'Quelle est l’empreinte CPU de Task Commander ?', faq1A: 'Très faible : l’échantillonnage tourne en Rust compilé et ne met à jour que les Signals modifiés.',
      faq2Q: 'Pourquoi certains capteurs affichent-ils N/A ?', faq2A: 'Chaque capteur est un Option<f32> en Rust et affiche honnêtement N/A s’il est absent ou restreint.',
      faq3Q: 'Puis-je exporter la liste des processus ?', faq3A: 'Oui, directement en CSV ou JSON depuis l’onglet Processus.',
      footerLicense: 'Licence MIT © 2026 Marc Kronberg', footerTc: 'Tool Commander', footerAll: 'Tous les produits',
    },
    es: {
      pageTitle: 'Task Commander — Monitor de sistema y procesos en tiempo real',
      metaDescription: 'Monitor de sistema y procesos para macOS, Windows y Linux con Tauri 2, Rust y Angular 22 Zoneless: CPU por núcleo, GPU/VRAM, RAM, temperaturas NVMe, árbol de procesos y 17 temas.',
      skipLink: 'Saltar al contenido principal', navAria: 'Navegación principal', navTelemetry: 'Vistas en vivo', navThemes: '17 Temas', navSensors: 'Sensores', navFaq: 'FAQ', navDownload: 'Descargar', themeToggleAria: 'Cambiar tema', langLabel: 'Idioma',
      heroEyebrow: 'Tauri 2 Channels · Rust sysinfo · Angular 22 Zoneless',
      heroTitle: 'Cada núcleo, sensor y proceso — en vivo desde Rust nativo.',
      heroLead: 'Monitor en tiempo real para macOS, Windows y Linux: gráficas CPU por núcleo, GPU y VRAM, RAM/Swap, temperaturas NVMe, árbol GuiExpert y 17 temas modernos y retro CRT.',
      heroDownload: 'Descargar Task Commander', heroViaTc: 'Instalar con Tool Commander', heroGithub: 'Código en GitHub',
      pulsePauseAria: 'Pausar animación', pulsePlayAria: 'Reproducir animación',
      viewTabsAria: 'Vistas de Task Commander', vSystem: 'Vista Sistema', vPerf: 'Gráficas 60s / núcleo', vProc: 'Procesos y Árbol', vPicker: '17 Temas',
      altSystem: 'Resumen del sistema de Task Commander', altPerf: 'Rendimiento de 60 segundos por núcleo', altProc: 'Tabla de procesos GuiExpert', altPicker: 'Selector visual de 17 temas',
      s0Title: '6 tarjetas en vivo', s0Desc: 'CPU, GPU/VRAM, RAM/Swap, E/S y temperatura NVMe, red y procesos principales.',
      s1Title: 'Historial de 60s por núcleo', s1Desc: 'Observa cada núcleo lógico o la línea combinada de CPU y temperatura.',
      s2Title: 'Tabla GuiExpert', s2Desc: 'Lista, árbol padre-hijo (F5), vista agrupada, filtro (/), CSV/JSON y cierre seguro.',
      s3Title: '17 temas instantáneos', s3Desc: 'Modern Dark, Light, One Dark, Solarized, Matrix, Amber CRT, C64 y Norton Commander.',
      themesEyebrow: '13 Modernos + 4 Clásicos Retro', themesHeading: 'Prueba temas reales de Task Commander aquí mismo.',
      themesLead: 'Haz clic en cualquier tema para alternar capturas 2x reales — desde Modern Dark hasta Matrix verde, Amber CRT y Norton Commander.',
      themePresetsAria: 'Temas',
      sensEyebrow: 'Trait Rust HardwareMonitor', sensHeading: 'Telemetría por push. Cero sondeo en el frontend.',
      sc1Title: 'Bucle push en Rust', sc1Desc: 'Un hilo Rust envía {{code:SystemStats}} cada 500 ms–5 s a Angular 22 Signals sin {{code:zone.js}}.',
      sc2Title: 'Sensores Apple Silicon e Intel', sc2Desc: 'Frecuencia CPU, carga por núcleo, APFS y SMC con respaldo limpio {{code:N/A}}.',
      sc3Title: 'Linux hwmon y NVIDIA NVML', sc3Desc: 'Consulta {{code:hwmon}} del kernel y NVML nativamente sin agentes pesados.',
      sc4Title: 'Paridad multiplataforma', sc4Desc: 'Misma fluidez, tabla virtualizada GuiExpert, árbol y confirmación segura en los 3 sistemas.',
      keysHeading: 'Control rápido por teclado', kTabs: 'Sistema / Rendimiento / Procesos', kFilter: 'Filtrar por nombre, PID o usuario', kPause: 'Pausar / Reanudar transmisión', kTree: 'Árbol de procesos / Selector de temas',
      faqEyebrow: 'Preguntas frecuentes', faqHeading: 'Información útil',
      faq1Q: '¿Cuánta CPU consume Task Commander?', faq1A: 'Mínima: el muestreo corre en Rust compilado y actualiza solo Signals modificados.',
      faq2Q: '¿Por qué algunos sensores muestran N/A?', faq2A: 'Cada sensor es un Option<f32> en Rust y muestra N/A honestamente cuando no está disponible.',
      faq3Q: '¿Puedo exportar la lista de procesos?', faq3A: 'Sí, en CSV o JSON directamente desde la pestaña Procesos.',
      footerLicense: 'Licencia MIT © 2026 Marc Kronberg', footerTc: 'Tool Commander', footerAll: 'Todos los productos',
    },
    pl: {
      pageTitle: 'Task Commander — Monitor systemu i procesów w czasie rzeczywistym',
      metaDescription: 'Wieloplatformowy monitor systemu dla macOS, Windows i Linux z Tauri 2, Rust i Angular 22 Zoneless: CPU na rdzeń, GPU/VRAM, RAM, temperatury NVMe, drzewo procesów i 17 motywów.',
      skipLink: 'Przejdź do głównej treści', navAria: 'Nawigacja główna', navTelemetry: 'Widoki live', navThemes: '17 Motywów', navSensors: 'Czujniki', navFaq: 'FAQ', navDownload: 'Pobierz', themeToggleAria: 'Przełącz motyw', langLabel: 'Język',
      heroEyebrow: 'Tauri 2 Channels · Rust sysinfo · Angular 22 Zoneless',
      heroTitle: 'Każdy rdzeń, czujnik i proces — na żywo w natywnym Rust.',
      heroLead: 'Monitor systemu w czasie rzeczywistym dla macOS, Windows i Linux: wykresy na rdzeń CPU, GPU i VRAM, RAM/Swap, temperatury NVMe, drzewo GuiExpert oraz 17 motywów.',
      heroDownload: 'Pobierz Task Commander', heroViaTc: 'Zainstaluj przez Tool Commander', heroGithub: 'Kod na GitHubie',
      pulsePauseAria: 'Wstrzymaj animację', pulsePlayAria: 'Odtwórz animację',
      viewTabsAria: 'Widoki Task Commander', vSystem: 'Przegląd systemu', vPerf: 'Wykresy 60s / rdzeń', vProc: 'Procesy i Drzewo', vPicker: '17 Motywów',
      altSystem: 'Przegląd systemu w Task Commander', altPerf: 'Wykres 60s dla każdego rdzenia CPU', altProc: 'Tabela procesów GuiExpert', altPicker: 'Wybór 17 motywów',
      s0Title: '6 kart na żywo', s0Desc: 'CPU, GPU/VRAM, RAM/Swap, dyski i temperatury, sieć oraz top procesy.',
      s1Title: '60s historii na rdzeń', s1Desc: 'Podgląd każdego rdzenia osobno lub połączonego wykresu CPU i temperatury.',
      s2Title: 'Tabela GuiExpert', s2Desc: 'Lista, drzewo procesów (F5), grupowanie, filtr (/), eksport CSV/JSON i bezpieczne zamykanie.',
      s3Title: '17 gotowych motywów', s3Desc: 'Modern Dark, Light, One Dark, Solarized, Matrix, Amber CRT, C64 i Norton Commander.',
      themesEyebrow: '13 Nowoczesnych + 4 Klasyki Retro', themesHeading: 'Wypróbuj prawdziwe motywy Task Commandera tutaj.',
      themesLead: 'Kliknij motyw, aby przełączać autentyczne zrzuty 2x — od Modern Dark po zielony Matrix, Amber CRT i Norton Commander.',
      themePresetsAria: 'Motywy',
      sensEyebrow: 'Natywny trait Rust HardwareMonitor', sensHeading: 'Telemetria push przez kanał. Zero odpytywania w UI.',
      sc1Title: 'Pętla push w Rust', sc1Desc: 'Jeden wątek Rust wysyła {{code:SystemStats}} co 500 ms–5 s wprost do Angular 22 Signals bez {{code:zone.js}}.',
      sc2Title: 'Czujniki Apple Silicon i Intel', sc2Desc: 'Odczyt taktowania, obciążenia rdzeni, APFS i SMC z uczciwym {{code:N/A}}.',
      sc3Title: 'Linux hwmon i NVIDIA NVML', sc3Desc: 'Natywne odpytywanie {{code:hwmon}} i NVML bez ciężkich agentów.',
      sc4Title: 'Spójność na 3 systemach', sc4Desc: 'Ten sam szybki interfejs, tabela GuiExpert, drzewo i potwierdzenie zakończenia procesu.',
      keysHeading: 'Sterowanie klawiaturą', kTabs: 'System / Wydajność / Procesy', kFilter: 'Filtruj po nazwie, PID lub użytkowniku', kPause: 'Wstrzymaj / Wznów strumień', kTree: 'Drzewo procesów / Wybór motywu',
      faqEyebrow: 'Pytania i odpowiedzi', faqHeading: 'Warto wiedzieć',
      faq1Q: 'Ile CPU zużywa sam Task Commander?', faq1A: 'Minimalnie: pomiary działają w skompilowanym wątku Rust i aktualizują wyłącznie zmienione Signals.',
      faq2Q: 'Dlaczego niektóre czujniki pokazują N/A?', faq2A: 'Każdy czujnik to Option<f32> w Rust — przy braku odczytu uczciwie pokazuje N/A.',
      faq3Q: 'Czy mogę wyeksportować listę procesów?', faq3A: 'Tak, bezpośrednio do CSV lub JSON w zakładce Procesy.',
      footerLicense: 'Licencja MIT © 2026 Marc Kronberg', footerTc: 'Tool Commander', footerAll: 'Wszystkie produkty',
    },
    ru: {
      pageTitle: 'Task Commander — Кроссплатформенный монитор системы и процессов',
      metaDescription: 'Монитор системы и процессов в реальном времени для macOS, Windows и Linux на Tauri 2, Rust и Angular 22 Zoneless: CPU по ядрам, GPU/VRAM, RAM, температуры NVMe, дерево процессов и 17 тем.',
      skipLink: 'Перейти к основному содержанию', navAria: 'Основная навигация', navTelemetry: 'Экраны Live', navThemes: '17 Тем', navSensors: 'Датчики', navFaq: 'FAQ', navDownload: 'Скачать', themeToggleAria: 'Переключить тему', langLabel: 'Язык',
      heroEyebrow: 'Tauri 2 Channels · Rust sysinfo · Angular 22 Zoneless',
      heroTitle: 'Каждое ядро, датчик и процесс — в реальном времени на нативном Rust.',
      heroLead: 'Монитор системы и процессов для macOS, Windows и Linux: графики по ядрам CPU, GPU и VRAM, RAM/Swap, температуры NVMe, дерево процессов GuiExpert и 17 современных и ретро CRT-тем.',
      heroDownload: 'Скачать Task Commander', heroViaTc: 'Установить через Tool Commander', heroGithub: 'Исходный код на GitHub',
      pulsePauseAria: 'Приостановить анимацию', pulsePlayAria: 'Запустить анимацию',
      viewTabsAria: 'Экраны Task Commander', vSystem: 'Обзор системы', vPerf: '60с по ядрам', vProc: 'Процессы и дерево', vPicker: '17 Тем',
      altSystem: 'Обзор системы Task Commander', altPerf: '60-секундные графики по каждому ядру CPU', altProc: 'Таблица процессов GuiExpert', altPicker: 'Галерея 17 тем',
      s0Title: '6 живых карточек', s0Desc: 'CPU, GPU/VRAM, RAM/Swap, диски и температуры, сеть и главные процессы.',
      s1Title: '60с по каждому ядру', s1Desc: 'Следите за каждым ядром отдельно или на общем графике CPU + температура.',
      s2Title: 'Таблица GuiExpert', s2Desc: 'Список, дерево процессов (F5), группировка, фильтр (/), экспорт CSV/JSON и безопасное завершение.',
      s3Title: '17 мгновенных тем', s3Desc: 'Modern Dark, Light, One Dark, Solarized, Matrix, Amber CRT, C64 и Norton Commander.',
      themesEyebrow: '13 современных + 4 ретро-классики', themesHeading: 'Попробуйте настоящие темы Task Commander прямо здесь.',
      themesLead: 'Нажмите на любую тему, чтобы переключать реальные 2x-скриншоты — от Modern Dark до фосфорного Matrix, Amber CRT и Norton Commander.',
      themePresetsAria: 'Выбор темы',
      sensEyebrow: 'Нативный трейт Rust HardwareMonitor', sensHeading: 'Потоковая push-телеметрия. Ноль опроса на фронтенде.',
      sc1Title: 'Push-поток на Rust', sc1Desc: 'Один поток Rust отправляет {{code:SystemStats}} каждые 500 мс–5 с напрямую в Angular 22 Signals без {{code:zone.js}}.',
      sc2Title: 'Датчики Apple Silicon и Intel', sc2Desc: 'Частота CPU, нагрузка по ядрам, APFS и SMC с честным {{code:N/A}} при отсутствии датчика.',
      sc3Title: 'Linux hwmon и NVIDIA NVML', sc3Desc: 'Прямое чтение {{code:hwmon}} ядра и NVML без тяжёлых фоновых агентов.',
      sc4Title: 'Паритет на 3 платформах', sc4Desc: 'Единый плавный интерфейс, таблица GuiExpert, дерево и безопасное завершение процессов.',
      keysHeading: 'Мгновенное управление с клавиатуры', kTabs: 'Система / Производительность / Процессы', kFilter: 'Фильтр по имени, PID или пользователю', kPause: 'Пауза / Возобновление потока', kTree: 'Дерево процессов / Выбор темы',
      faqEyebrow: 'Вопросы и ответы', faqHeading: 'Полезно знать',
      faq1Q: 'Сколько CPU потребляет сам Task Commander?', faq1A: 'Минимум: сбор метрик работает в скомпилированном потоке Rust и обновляет только изменившиеся Signals.',
      faq2Q: 'Почему некоторые датчики показывают N/A?', faq2A: 'Каждый датчик в Rust — это Option<f32>. Если датчик недоступен, честно выводится N/A.',
      faq3Q: 'Можно ли экспортировать список процессов?', faq3A: 'Да, напрямую в CSV или JSON из вкладки Процессы.',
      footerLicense: 'Лицензия MIT © 2026 Marc Kronberg', footerTc: 'Tool Commander', footerAll: 'Все продукты',
    },
  };

  let activeLang = 'en';
  const norm = (r) => { if (!r || typeof r !== 'string') return null; const b = r.trim().toLowerCase().split(/[-_]/)[0]; return SUPPORTED.includes(b) ? b : null; };
  const detect = () => {
    try { const u = norm(new URLSearchParams(location.search).get('lang')); if (u) return u; } catch {}
    try { const s = norm(localStorage.getItem(STORAGE_KEY)); if (s) return s; } catch {}
    for (const c of (navigator.languages || [navigator.language])) { const m = norm(c); if (m) return m; }
    return 'en';
  };
  const render = (el, tpl) => {
    const rx = /\{\{code:([^}]+)\}\}/g;
    if (!rx.test(tpl)) { el.textContent = tpl; return; }
    rx.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let last = 0, m = rx.exec(tpl);
    while (m) {
      if (m.index > last) frag.appendChild(document.createTextNode(tpl.slice(last, m.index)));
      const code = document.createElement('code'); code.textContent = m[1]; frag.appendChild(code);
      last = m.index + m[0].length; m = rx.exec(tpl);
    }
    if (last < tpl.length) frag.appendChild(document.createTextNode(tpl.slice(last)));
    el.replaceChildren(frag);
  };
  window.__TK_I18N_GET__ = (k) => (T[activeLang] || T.en)[k] ?? T.en[k] ?? '';
  function apply(lang, persist) {
    activeLang = norm(lang) || 'en';
    const d = T[activeLang] || T.en;
    document.documentElement.lang = activeLang;
    document.title = d.pageTitle;
    const md = document.querySelector('meta[name="description"]');
    if (md) md.setAttribute('content', d.metaDescription);
    document.querySelectorAll('[data-i18n]').forEach((el) => { const v = d[el.getAttribute('data-i18n')]; if (typeof v === 'string') render(el, v); });
    document.querySelectorAll('[data-i18n-aria-label]').forEach((el) => { const v = d[el.getAttribute('data-i18n-aria-label')]; if (typeof v === 'string') el.setAttribute('aria-label', v); });
    document.querySelectorAll('[data-i18n-alt]').forEach((el) => { const v = d[el.getAttribute('data-i18n-alt')]; if (typeof v === 'string') el.setAttribute('alt', v); });
    const sel = document.getElementById('site-lang-select');
    if (sel && sel.value !== activeLang) sel.value = activeLang;
    if (persist) {
      try { localStorage.setItem(STORAGE_KEY, activeLang); } catch {}
      try { const u = new URL(location.href); u.searchParams.set('lang', activeLang); history.replaceState(null, '', u.toString()); } catch {}
    }
  }
  const init = () => {
    apply(detect(), false);
    const sel = document.getElementById('site-lang-select');
    if (sel) sel.addEventListener('change', (e) => {
      const next = e.target.value;
      if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        document.startViewTransition(() => apply(next, true));
      } else apply(next, true);
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
