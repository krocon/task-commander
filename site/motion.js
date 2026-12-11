(() => {
  'use strict';

  const root = document.documentElement;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduced) root.classList.add('tk-anim');

  /* Theme toggle */
  const THEME_KEY = 'task-commander-site-theme';
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') root.setAttribute('data-theme', saved);
  } catch {}
  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const cur = root.getAttribute('data-theme') || (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
      const next = cur === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { window.localStorage.setItem(THEME_KEY, next); } catch {}
    });
  }

  /* Header nav pill + scroll progress fallback */
  const header = document.getElementById('site-header');
  const nav = header && header.querySelector('nav');
  const pill = nav && nav.querySelector('.nav-pill');
  const links = nav ? [...nav.querySelectorAll('a[href^="#"]')] : [];
  const sections = links.map((a) => document.getElementById(a.hash.slice(1)));
  const progress = document.querySelector('.scroll-progress');
  const nativeScroll = CSS.supports('animation-timeline', 'scroll()');
  let activeLink = null;

  const placePill = () => {
    if (!pill || !activeLink) { if (pill) pill.style.opacity = '0'; return; }
    pill.style.opacity = '1';
    pill.style.width = `${activeLink.offsetWidth}px`;
    pill.style.transform = `translateX(${activeLink.offsetLeft}px)`;
  };
  let raf = 0;
  const onScroll = () => {
    raf = 0;
    const y = window.scrollY;
    if (header) header.classList.toggle('is-stuck', y > 8);
    if (progress && !nativeScroll) {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      progress.style.transform = `scaleX(${Math.min(1, Math.max(0, y / max))})`;
    }
    const line = window.innerHeight * 0.34;
    let found = null;
    sections.forEach((s, i) => { if (s && s.getBoundingClientRect().top <= line) found = links[i]; });
    if (found !== activeLink) {
      if (activeLink) activeLink.removeAttribute('aria-current');
      activeLink = found;
      if (activeLink) activeLink.setAttribute('aria-current', 'location');
      placePill();
    }
  };
  const schedule = () => { if (!raf) raf = window.requestAnimationFrame(onScroll); };
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', () => { placePill(); schedule(); });
  if (nav && 'ResizeObserver' in window) new ResizeObserver(placePill).observe(nav);
  onScroll();

  /* Live Simulated Oscilloscope Ribbon + Auto-Advancing View Stage */
  const wavePath = document.getElementById('sim-wave-path');
  const cpuEl = document.getElementById('sim-cpu');
  const tempEl = document.getElementById('sim-temp');
  const coreBars = [...document.querySelectorAll('#sim-cores span')];
  const pauseBtn = document.getElementById('pulse-pause-btn');
  const pPause = pauseBtn && pauseBtn.querySelector('.p-pause');
  const pPlay = pauseBtn && pauseBtn.querySelector('.p-play');

  const viewTabs = [...document.querySelectorAll('.view-tab')];
  const shots = [...document.querySelectorAll('.tc-shot')];
  const rail = [...document.querySelectorAll('#tc-rail .step-card')];
  const stage = document.getElementById('tc-stage');

  const points = Array.from({ length: 32 }, (_, i) => 34 + Math.sin(i * 0.45) * 8 + Math.cos(i * 0.9) * 4);
  let playing = !reduced;
  let step = 0;
  let elapsed = 0;
  let sampleTick = 0;
  let lastTs = 0;
  let inView = true;
  let phase = 0;
  const STEP_MS = 5000;

  function renderWave() {
    if (!wavePath) return;
    const dx = 360 / (points.length - 1);
    const d = points
      .map((val, idx) => {
        const x = (idx * dx).toFixed(1);
        const y = (40 - (val / 100) * 34).toFixed(1);
        return `${idx === 0 ? 'M' : 'L'}${x} ${y}`;
      })
      .join(' ');
    wavePath.setAttribute('d', d);
  }

  function stepTelemetry() {
    phase += 0.55;
    const nextCpu = Math.max(12, Math.min(82, 36 + Math.sin(phase) * 14 + Math.cos(phase * 1.7) * 7));
    points.shift();
    points.push(nextCpu);
    renderWave();
    if (cpuEl) cpuEl.textContent = `${nextCpu.toFixed(1)}%`;
    if (tempEl) tempEl.textContent = `${(48.5 + nextCpu * 0.14).toFixed(1)} °C`;
    coreBars.forEach((bar, i) => {
      const h = Math.max(0.18, Math.min(0.98, (nextCpu / 100) + Math.sin(phase + i * 0.85) * 0.22));
      bar.style.setProperty('--h', h.toFixed(2));
    });
  }

  function applyView(idx) {
    step = idx;
    shots.forEach((img, i) => img.classList.toggle('is-active', i === idx));
    viewTabs.forEach((btn, i) => {
      btn.classList.toggle('is-active', i === idx);
      btn.setAttribute('aria-selected', String(i === idx));
    });
    rail.forEach((li, i) => {
      li.classList.toggle('is-active', i === idx);
      if (i < idx) li.style.setProperty('--p', '1');
      else if (i > idx) li.style.setProperty('--p', '0');
    });
  }

  function syncPauseBtn() {
    if (!pauseBtn) return;
    if (pPause) pPause.hidden = !playing;
    if (pPlay) pPlay.hidden = playing;
    const aKey = playing ? 'pulsePauseAria' : 'pulsePlayAria';
    pauseBtn.setAttribute('data-i18n-aria-label', aKey);
    if (window.__TK_I18N_GET__) pauseBtn.setAttribute('aria-label', window.__TK_I18N_GET__(aKey));
  }

  viewTabs.forEach((b, i) => b.addEventListener('click', () => { elapsed = 0; applyView(i); if (reduced) rail[i].style.setProperty('--p', '1'); }));
  rail.forEach((li, i) => {
    const b = li.querySelector('button');
    if (b) b.addEventListener('click', () => { elapsed = 0; applyView(i); if (reduced) rail[i].style.setProperty('--p', '1'); });
  });
  if (pauseBtn) pauseBtn.addEventListener('click', () => { playing = !playing; lastTs = performance.now(); syncPauseBtn(); });
  if (stage && 'IntersectionObserver' in window) {
    new IntersectionObserver((es) => { inView = es[es.length - 1].isIntersecting; }, { threshold: 0.12 }).observe(stage);
  }

  renderWave();
  coreBars.forEach((b, i) => b.style.setProperty('--h', (0.32 + (i % 3) * 0.18).toFixed(2)));
  applyView(0);
  if (reduced && rail[0]) rail[0].style.setProperty('--p', '1');
  syncPauseBtn();

  const tick = (now) => {
    if (!lastTs) lastTs = now;
    const dt = Math.min(80, now - lastTs);
    lastTs = now;
    if (playing && inView && !document.hidden) {
      sampleTick += dt;
      if (sampleTick >= 550) {
        sampleTick = 0;
        stepTelemetry();
      }
      elapsed += dt;
      if (rail[step]) rail[step].style.setProperty('--p', Math.min(1, elapsed / STEP_MS).toFixed(4));
      if (elapsed >= STEP_MS) {
        elapsed = 0;
        applyView((step + 1) % shots.length);
      }
    }
    window.requestAnimationFrame(tick);
  };
  window.requestAnimationFrame(tick);

  /* Interactive 17-Theme Preview Lab */
  const lab = document.getElementById('theme-lab');
  const tChips = [...document.querySelectorAll('.t-chip')];
  const tImgs = [...document.querySelectorAll('.t-img')];
  tChips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const target = chip.dataset.preview;
      if (lab) lab.dataset.preview = target;
      tChips.forEach((c) => {
        const on = c.dataset.preview === target;
        c.classList.toggle('is-active', on);
        c.setAttribute('aria-selected', String(on));
      });
      tImgs.forEach((img) => img.classList.toggle('is-active', img.dataset.timg === target));
    });
  });

  /* Scroll reveals */
  if (reduced || !('IntersectionObserver' in window)) {
    document.querySelectorAll('.reveal').forEach((el) => el.classList.add('is-in'));
  } else {
    const obs = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('is-in');
        obs.unobserve(e.target);
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    document.querySelectorAll('.reveal').forEach((el) => obs.observe(el));
  }
})();
