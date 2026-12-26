import { SECTORS } from './templates.js';
import { icon, sectorIcon } from './icons.js';
import { getBranding, applyBusinessBranding, resetBodyBranding, renderBrandingEditor } from './branding-ui.js';
import { getBusinessFields, getSectorTitle, getReadyActionLabel, buildReadyMessage, renderFullBusinessEditor, renderCustomFieldsEditor } from './custom-biz-editor.js';
import { activatePageEffects } from './effects.js';
import { maybePlayIntro } from './intro.js';
import { renderFeatureSwitches, renderStyleEditor } from './site-style.js';
import { mountMusicPlayer, destroyMusicPlayer } from './music-player.js';
import {
  SOUND_OPTIONS,
  getSelectedSound,
  setSelectedSound,
  playSound,
  sendNtfyPush,
  showLocalNotification,
  requestBrowserNotificationPermission,
  generateDefaultNotifyTopic,
  randomToken
} from './notify.js';
import {
  loadPublicBusinesses,
  loadBusySlots,
  loadPanelAppointments,
  loadAllLocalAppointments,
  createBooking,
  createPanelBooking,
  loadPanelPrivate,
  verifyAdminPin,
  changeAdminPin,
  useLocalMode,
  updateAppointmentStatus,
  rescheduleAppointment,
  saveBusinessSecure,
  deleteBusinessSecure,
  restoreTwoSampleBusinesses,
  resetDemoData,
  exportBackupJSON,
  getCloudConfig,
  saveCloudConfig,
  isCloudEnabled,
  getAdminPin
} from './store.js';
import {
  DAY_NAMES_SHORT,
  STATUS_META,
  escapeHtml,
  generateBookingCode,
  slugify,
  formatPrice,
  formatServicePrice,
  formatDuration,
  formatServiceDuration,
  serviceSlotMinutes,
  toISODate,
  formatTurkishDate,
  getNextDays,
  generateTimeSlots,
  buildCustomerBookingWhatsApp,
  buildReminderWhatsApp,
  buildStatusWhatsApp,
  buildRescheduleWhatsApp,
  buildWhatsAppUrl,
  goToWhatsApp,
  WA_STEPS,
  hasFeature,
  isWaStepOn,
  directionsUrl,
  bindNameAndPhoneInputs,
  formatTRNameInput,
  formatTRPhoneInput,
  parseCoords,
  requestBrowserGPS,
  showToast
} from './utils.js';
import { generateQrSvg, openPrintablePoster } from './qr.js';

const appEl = document.getElementById('app');

let state = {
  businesses: [],
  localAppointments: [],
  mode: 'local',
  homeSectorFilter: 'all',
  heroSlideIndex: 0,
  heroTimer: null,
  panelPollTimer: null,
  panelPins: new Map(),
  panelAppointments: new Map(),
  adminPinSession: null,
  lastBookingAt: 0,
  booking: {
    slug: null,
    selectedServiceIds: [],
    selectedStaff: 'Fark Etmez',
    selectedDate: null,
    selectedTime: null,
    busySlots: [],
    confirmedApt: null
  },
  panelTab: 'appointments',
  panelFilter: 'today',
  panelSearch: '',
  panelBellOpen: false,
  rescheduleAptId: null,
  adminTab: 'businesses',
  adminEditingBizId: null
};

function setTheme(color = '#0C0D10', colorDark = '#000000', bgTint = '#F3F2EE') {
  resetBodyBranding();
  const root = document.documentElement.style;
  root.setProperty('--brand', color);
  root.setProperty('--brand-dark', colorDark);
  root.setProperty('--brand-tint', bgTint);
}

function getBaseUrl() {
  return window.location.origin + window.location.pathname;
}

function getBookingUrl(slug) {
  return `${getBaseUrl()}#/b/${slug}`;
}

function getPanelUrl(slug) {
  return `${getBaseUrl()}#/panel/${slug}`;
}

function copyText(text, label = 'Link kopyalandı') {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => showToast(label)).catch(() => fallbackCopy(text, label));
  } else {
    fallbackCopy(text, label);
  }
}

function fallbackCopy(text, label) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
  showToast(label);
}

async function refreshBusinesses() {
  const loaded = await loadPublicBusinesses();
  state.businesses = loaded.businesses;
  state.mode = loaded.mode;
  state.localAppointments = await loadAllLocalAppointments();
}

function parseRoute() {
  const hash = (window.location.hash || '#/').replace(/^#/, '');
  const parts = hash.split('/').filter(Boolean);
  if (parts.length === 0) return { view: 'home' };
  if (parts[0] === 'b' && parts[1]) return { view: 'booking', slug: parts[1] };
  if (parts[0] === 'panel' && parts[1]) return { view: 'panel', slug: parts[1] };
  if (parts[0] === 'admin') return { view: 'admin' };
  return { view: 'home' };
}

function renderOffline() {
  destroyMusicPlayer();
  setTheme();
  appEl.innerHTML = `
    <main class="container-narrow">
      <div class="card empty-state" style="margin-top:48px;">
        <h2>Bağlantı kurulamadı</h2>
        <p>Randevu sistemine şu anda ulaşılamıyor. İnternetinizi kontrol edip tekrar deneyin.</p>
        <button type="button" id="btn-retry" class="btn btn-dark mt-1">Tekrar Dene</button>
      </div>
    </main>`;
  document.getElementById('btn-retry').addEventListener('click', async e => {
    e.target.disabled = true;
    await refreshBusinesses();
    render();
  });
}

async function render() {
  if (state.heroTimer) {
    clearInterval(state.heroTimer);
    state.heroTimer = null;
  }
  if (state.panelPollTimer) {
    clearInterval(state.panelPollTimer);
    state.panelPollTimer = null;
  }
  const route = parseRoute();
  document.body.dataset.view = route.view;
  if (state.mode === 'error') {
    renderOffline();
    return;
  }
  if (route.view !== 'booking') {
    destroyMusicPlayer();
  }
  if (route.view === 'home') {
    setTheme();
    renderHome();
  } else if (route.view === 'booking') {
    await renderBooking(route.slug, true, true);
  } else if (route.view === 'panel') {
    await renderPanel(route.slug);
  } else if (route.view === 'admin') {
    setTheme();
    renderAdmin();
  }
  activatePageEffects(appEl);
}

// ==========================================
// 1. PROFESYONEL VİTRİN / LANDING (#/)
// ==========================================
const HERO_SLIDES = [
  {
    slug: 'usta-eller-oto',
    badge: 'Oto Servis & Sanayi',
    accent: '#ea580c',
    name: 'Usta Eller Oto Servis',
    address: 'Silivri Sanayi Sitesi B Blok No:14',
    themeBg: '#ffffff',
    themeCardBg: '#fafafa',
    themeActiveBg: '#fff7ed',
    themeText: '#09090b',
    themeMuted: '#71717a',
    services: [
      { title: 'Periyodik Yağ & Filtre', meta: '60 dk · Ahmet Usta', price: '2.500 ₺', active: true },
      { title: 'Fren Balata & Disk', meta: '90 dk · Lift 2', price: '3.200 ₺', active: false }
    ],
    slots: ['10:00', '11:30', '14:00', '15:30'],
    busySlot: '10:00',
    selectedSlot: '11:30'
  },
  {
    slug: 'silivri-pro-detailing',
    badge: 'Oto Yıkama & Detailing',
    accent: '#0284c7',
    name: 'Silivri Pro Detailing',
    address: 'Alipaşa Mah. E-5 Yan Yol No:42',
    themeBg: '#141417',
    themeCardBg: '#1c1c20',
    themeActiveBg: 'rgba(2, 132, 199, 0.16)',
    themeText: '#fafafa',
    themeMuted: '#a1a1aa',
    services: [
      { title: 'VIP Köpük & Hızlı Cila', meta: '60 dk · İstasyon 1', price: '850 ₺', active: true },
      { title: 'Seramik Kaplama', meta: '6 saat · Detailing Odası', price: '12.000 ₺', active: false }
    ],
    slots: ['11:00', '13:00', '15:00', '17:00'],
    busySlot: '11:00',
    selectedSlot: '13:00'
  },
  {
    slug: 'aura-guzellik-silivri',
    badge: 'Güzellik & Bakım',
    accent: '#be185d',
    name: 'Aura Güzellik Silivri',
    address: 'Mimar Sinan Mah. Sahil Cad. No:26',
    themeBg: '#fffdf9',
    themeCardBg: '#f6f1ea',
    themeActiveBg: '#fdf2f8',
    themeText: '#09090b',
    themeMuted: '#71717a',
    services: [
      { title: 'Hydrafacial Cilt Bakımı', meta: '60 dk · Selin Hanım', price: '1.500 ₺', active: true },
      { title: 'Protez Tırnak / Kalıcı Oje', meta: '60 dk · Buse Hanım', price: '850 ₺', active: false }
    ],
    slots: ['10:30', '12:00', '14:30', '16:00'],
    busySlot: '12:00',
    selectedSlot: '14:30'
  }
];

// Sektöre özel editoryal portföy kapak gradyanları (Selçuk Aker & Recent.design estetiği)
const SECTOR_COVERS = {
  sanayi: 'linear-gradient(135deg, #1c1917 0%, #431407 58%, #9a3412 100%)',
  otoyikama: 'linear-gradient(135deg, #0f172a 0%, #1e3a5f 60%, #0369a1 100%)',
  berber: 'linear-gradient(135deg, #1c1917 0%, #451a03 58%, #92400e 100%)',
  guzellik: 'linear-gradient(135deg, #2e1065 0%, #701a75 58%, #9d174d 100%)',
  saglik: 'linear-gradient(135deg, #052e16 0%, #065f46 60%, #047857 100%)',
  custom: 'linear-gradient(135deg, #18181b 0%, #27272a 55%, #3f3f46 100%)'
};

function renderHeroPhoneSlide(slide, isCenter = false) {
  const isDark = slide.themeBg === '#141417';
  const borderCol = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(12,13,16,0.09)';
  // Yayında olmayan örnekler tıklanınca "İşletme bulunamadı"ya gitmesin
  const isLive = state.businesses.some(b => b.slug === slide.slug && b.active !== false);
  const tag = isLive ? 'a' : 'div';
  return `
    <${tag} ${isLive ? `href="#/b/${encodeURIComponent(slide.slug)}"` : ''} class="showcase-card ${isCenter ? 'is-center' : ''}">
      <div class="phone-screen" style="background:${slide.themeBg};">
        <div class="phone-header" style="border-bottom:2px solid ${slide.accent};">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
            <span style="font-size:10px;font-weight:700;color:${slide.accent};letter-spacing:0.06em;text-transform:uppercase;">${escapeHtml(slide.badge)}</span>
            <span style="display:inline-flex;align-items:center;gap:5px;font-size:10.5px;color:#a1a1aa;"><span class="live-dot" style="width:6px;height:6px;"></span> Açık</span>
          </div>
          <div style="font-weight:800;font-size:15px;letter-spacing:-0.02em;color:#fff;">${escapeHtml(slide.name)}</div>
          <div style="font-size:11px;color:#a1a1aa;margin-top:2px;">${escapeHtml(slide.address)}</div>
        </div>
        <div class="phone-body">
          <div style="font-size:10px;font-weight:700;color:${slide.themeMuted};text-transform:uppercase;letter-spacing:0.06em;">1. İşlem Seçimi</div>
          ${slide.services.map(sv => `
            <div class="mock-row" style="background:${sv.active ? slide.themeActiveBg : slide.themeCardBg};border-color:${sv.active ? slide.accent : borderCol};">
              <div>
                <div style="font-weight:700;color:${slide.themeText};">${escapeHtml(sv.title)}</div>
                <div style="font-size:10.5px;color:${slide.themeMuted};">${escapeHtml(sv.meta)}</div>
              </div>
              <strong class="tabular" style="color:${sv.active ? slide.accent : slide.themeText};">${escapeHtml(sv.price)}</strong>
            </div>
          `).join('')}
          <div style="font-size:10px;font-weight:700;color:${slide.themeMuted};text-transform:uppercase;letter-spacing:0.06em;margin-top:2px;">2. Müsait Saatler</div>
          <div class="mock-slots">
            ${slide.slots.map(t => {
              const isBusy = t === slide.busySlot;
              const isSel = t === slide.selectedSlot;
              const bg = isSel ? slide.accent : isBusy ? (isDark ? '#1c1c20' : '#f3f2ee') : 'transparent';
              const col = isSel ? '#fff' : isBusy ? '#a3a096' : slide.themeText;
              return `<div class="mock-slot" style="background:${bg};color:${col};border-color:${isSel ? slide.accent : borderCol};${isBusy ? 'text-decoration:line-through;opacity:0.55;' : ''}">${t}</div>`;
            }).join('')}
          </div>
          <div style="background:${slide.accent};color:#fff;text-align:center;padding:9px;border-radius:999px;font-weight:700;font-size:12px;margin-top:auto;">
            Randevuyu Onayla →
          </div>
        </div>
      </div>
    </${tag}>
  `;
}

function renderHeroTrio(activeIdx) {
  const len = HERO_SLIDES.length;
  const center = ((activeIdx % len) + len) % len;
  const left = (center - 1 + len) % len;
  const right = (center + 1) % len;
  return [
    renderHeroPhoneSlide(HERO_SLIDES[left], false),
    renderHeroPhoneSlide(HERO_SLIDES[center], true),
    renderHeroPhoneSlide(HERO_SLIDES[right], false)
  ].join('');
}

function renderHome() {
  const activeBusinesses = state.businesses.filter(b => b.active !== false);
  const filteredBiz = state.homeSectorFilter === 'all'
    ? activeBusinesses
    : activeBusinesses.filter(b => state.homeSectorFilter === 'other' ? !SECTORS[b.sector] : b.sector === state.homeSectorFilter);

  const firstDemoSlug = activeBusinesses[0]?.slug || 'usta-eller-oto';
  const currentSlide = HERO_SLIDES[state.heroSlideIndex % HERO_SLIDES.length];

  appEl.innerHTML = `
    <header class="topbar">
      <div class="topbar-inner">
        <a href="#/" class="logo-mark">
          <span class="logo-badge">${icon('calendar', 17)}</span>
          <span>RandevuPro</span>
        </a>
        <nav class="nav-links">
          <a href="#demolar" id="nav-demolar">Canlı Demolar</a>
          <a href="#ozellikler" id="nav-ozellikler">Özellikler</a>
          <a href="#nasil-calisir" id="nav-nasil">Nasıl Çalışır?</a>
        </nav>
        <div style="display:flex;align-items:center;gap:8px;">
          <a href="#/admin" class="btn btn-dark btn-sm">${icon('settings', 15)} Yönetici</a>
        </div>
      </div>
    </header>

    <!-- EDITORIAL STUDIO HERO (Recent.design × Mobbin × Selçuk Aker) -->
    <section class="hero-wrap">
      <div class="container">
        <div class="hero-center">
          <div class="hero-eyebrow">
            <span class="live-dot"></span>
            Silivri & Çevresi Yerel İşletmeler İçin Akıllı Randevu
          </div>
          <h1 class="hero-title">
            Telefon trafiğini bitirin.<br/>
            Randevular <span class="serif-italic">7/24</span> aksın.
          </h1>
          <p class="hero-desc">
            Oto servis, oto yıkama, berber, güzellik merkezi ve klinikler için özel tasarlandı.
            Müşteriniz Instagram'dan veya QR koddan işlemini seçsin, size sadece tek tıkla onaylamak kalsın.
          </p>
          <div class="hero-actions">
            <a href="#/b/${encodeURIComponent(firstDemoSlug)}" class="btn btn-dark btn-lg btn-shimmer">
              ${icon('wrench', 17)} Canlı Demoyu Aç ${icon('arrowRight', 16)}
            </a>
            <a href="#/admin" class="btn btn-secondary btn-lg">
              ${icon('plus', 17)} 2 Dakikada Dükkan Aç
            </a>
          </div>
          <div class="trust-row">
            <span class="trust-item">${icon('checkCircle', 15)} Aylık SMS ücreti yok</span>
            <span class="trust-item">${icon('checkCircle', 15)} Çifte randevu korumalı</span>
            <span class="trust-item">${icon('checkCircle', 15)} Telefona uygulama gibi kurulur</span>
          </div>
        </div>

        <!-- 3'LÜ SEKTÖR VİTRİN GALERİSİ (Masaüstünde yan yana 3 kart, mobilde kaydırmalı) -->
        <div class="hero-carousel-wrap" id="hero-carousel">
          <div class="carousel-stage">
            <button type="button" class="carousel-arrow prev" id="hero-prev" aria-label="Önceki işletme">${icon('arrowLeft', 16)}</button>
            <div id="hero-slide-slot" class="showcase-trio">
              ${renderHeroTrio(state.heroSlideIndex)}
            </div>
            <button type="button" class="carousel-arrow next" id="hero-next" aria-label="Sonraki işletme">${icon('arrowRight', 16)}</button>
          </div>
          <div class="carousel-dots">
            ${HERO_SLIDES.map((s, idx) => `
              <button type="button" class="carousel-dot ${idx === (state.heroSlideIndex % HERO_SLIDES.length) ? 'active' : ''}" data-hero-dot="${idx}" aria-label="${escapeHtml(s.name)}"></button>
            `).join('')}
          </div>
          <div class="carousel-caption" id="hero-caption">${state.heroSlideIndex % HERO_SLIDES.length + 1} / ${HERO_SLIDES.length} · ${escapeHtml(currentSlide.name)}</div>
        </div>
      </div>
    </section>

    <!-- SONSUZ AKAN SEKTÖR ŞERİDİ (MAGIC UI MARQUEE) -->
    <div class="marquee-strip" aria-hidden="true">
      <div class="marquee-track">
        ${['Oto Servis & Sanayi', 'Oto Yıkama & Detailing', 'Berber & Erkek Kuaförü', 'Güzellik Merkezi', 'Reformer Pilates', 'Marangoz & Mobilya', 'Kombi & Klima Servisi', 'Halı & Koltuk Yıkama', 'Diş & Sağlık Kliniği', 'Pet Kuaför',
          'Oto Servis & Sanayi', 'Oto Yıkama & Detailing', 'Berber & Erkek Kuaförü', 'Güzellik Merkezi', 'Reformer Pilates', 'Marangoz & Mobilya', 'Kombi & Klima Servisi', 'Halı & Koltuk Yıkama', 'Diş & Sağlık Kliniği', 'Pet Kuaför'
        ].map(lbl => `<span class="marquee-item"><span class="marquee-dot"></span>${lbl}</span>`).join('')}
      </div>
    </div>

    <!-- CANLI SEKTÖR DEMOLARI -->
    <section class="section" id="sec-demolar">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="section-kicker">Canlı İşletme Demoları</div>
            <h2 class="section-title">Sektörünüze özel anında hazır işletmeler</h2>
          </div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <span class="muted small">Esnaf paneli demo PIN: <strong style="color:var(--text);">1234</strong></span>
          </div>
        </div>

        <div class="filter-bar">
          <button class="filter-pill ${state.homeSectorFilter === 'all' ? 'active' : ''}" data-hfilter="all">
            Tümü (${activeBusinesses.length})
          </button>
          ${Object.values(SECTORS).filter(s => activeBusinesses.some(b => b.sector === s.id)).map(s => `
            <button class="filter-pill ${state.homeSectorFilter === s.id ? 'active' : ''}" data-hfilter="${s.id}">
              ${sectorIcon(s.id, 14)} ${escapeHtml(s.shortName)}
            </button>
          `).join('')}
          ${activeBusinesses.some(b => !SECTORS[b.sector]) ? `<button class="filter-pill ${state.homeSectorFilter === 'other' ? 'active' : ''}" data-hfilter="other">Diğer</button>` : ''}
        </div>

        <div class="grid-cards">
          ${filteredBiz.map(b => {
            const sec = SECTORS[b.sector] || SECTORS.berber;
            const br = getBranding(b, sec);
            const coverStyle = br.banner
              ? `background-image:url('${escapeHtml(br.banner)}');`
              : `background:${SECTOR_COVERS[b.sector] || SECTOR_COVERS.custom};`;
            const previewServices = b.services.slice(0, 2);
            const restCount = Math.max(0, b.services.length - 2);
            return `
              <div class="card biz-card">
                <div class="biz-card-cover" style="${coverStyle}">
                  <span class="cover-badge">${sectorIcon(b.sector, 13)} ${escapeHtml(getSectorTitle(b, sec))}</span>
                  <div style="display:flex;align-items:center;gap:12px;">
                    <div class="biz-icon-box" style="background:rgba(255,255,255,0.16);backdrop-filter:blur(8px);border-color:rgba(255,255,255,0.24);color:#fff;">
                      ${br.logo ? `<img src="${escapeHtml(br.logo)}" alt="${escapeHtml(b.name)}" />` : sectorIcon(b.sector, 20)}
                    </div>
                    <div style="min-width:0;">
                      <h3 class="biz-title" style="color:#fff;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(b.name)}</h3>
                      <div style="font-size:12px;color:rgba(255,255,255,0.78);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(b.workHours.start)} – ${escapeHtml(b.workHours.end)} · ${b.services.length} işlem</div>
                    </div>
                  </div>
                </div>
                <div class="biz-card-inner">
                  <div>
                    <p class="biz-desc">${escapeHtml(b.tagline || '')}</p>

                    <div class="biz-service-tags mt-2">
                      ${previewServices.map(s => `<span class="mini-tag">${escapeHtml(s.name)}</span>`).join('')}
                      ${restCount > 0 ? `<span class="mini-tag">+${restCount} işlem</span>` : ''}
                    </div>
                  </div>

                  <div>
                    <div class="biz-meta mb-2">
                      <span>${icon('mapPin', 14)} ${escapeHtml(b.address || '')}</span>
                      <span>${icon('clock', 14)} ${b.workHours.start} – ${b.workHours.end}${b.workHours.breakStart ? ` · Mola ${b.workHours.breakStart}–${b.workHours.breakEnd}` : ''}</span>
                    </div>
                    <div class="biz-actions">
                      <a href="#/b/${encodeURIComponent(b.slug)}" class="btn btn-dark btn-sm">
                        ${icon('calendar', 14)} Müşteri Ekranı
                      </a>
                      <a href="#/panel/${encodeURIComponent(b.slug)}" class="btn btn-secondary btn-sm">
                        ${icon('store', 14)} Esnaf Paneli
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    </section>

    <!-- BENTO GRID: NEDEN RANDEVUPRO? -->
    <section class="section section-alt" id="sec-ozellikler">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="section-kicker">Kurumsal Altyapı</div>
            <h2 class="section-title">Gerçek esnafın günlük işine göre tasarlandı</h2>
          </div>
        </div>

        <div class="bento-grid">
          <div class="bento-card">
            <div class="bento-icon">${icon('shield', 20)}</div>
            <h3>Çifte Randevu Engeli</h3>
            <p>Aynı saat ve ustaya iki müşteri aynı anda randevu alamaz. Öğle molası ve işlem arası hazırlık payı otomatik hesaplanır.</p>
          </div>
          <div class="bento-card">
            <div class="bento-icon">${icon('message', 20)}</div>
            <h3>0 TL WhatsApp Akışı</h3>
            <p>Aylık SMS paketi veya API ücreti yok. Tek dokunuşla "Randevunuzu hatırlatırız" veya sanayide "Aracınız hazır" mesajı gönderin.</p>
          </div>
          <div class="bento-card">
            <div class="bento-icon">${icon('car', 20)}</div>
            <h3>Plaka & Müşteri Hafızası</h3>
            <p>Plakayı veya telefonu yazın; o aracın daha önce hangi işlemleri yaptırdığını ve randevuya gelmeme (no-show) geçmişini görün.</p>
          </div>
          <div class="bento-card">
            <div class="bento-icon">${icon('qr', 20)}</div>
            <h3>Çevrimdışı Vektörel QR Poster</h3>
            <p>Her dükkan için tek tıkla A5/A4 baskıya hazır cam posteri üretilir. İnternet olmadan bile keskin vektörel QR oluşturur.</p>
          </div>
          <div class="bento-card">
            <div class="bento-icon">${icon('clock', 20)}</div>
            <h3>Öğle Molası & Tampon Süre</h3>
            <p>Kapalı günleri, öğle arasını ve iki işlem arası temizlik/hazırlık dakikasını esnaf kendi panelinden 10 saniyede ayarlar.</p>
          </div>
          <div class="bento-card">
            <div class="bento-icon">${icon('smartphone', 20)}</div>
            <h3>Uygulama Gibi Çalışır (PWA)</h3>
            <p>App Store veya Google Play beklemeden dükkan sahibinin telefonuna ana ekran ikonu olarak eklenir, anında açılır.</p>
          </div>
        </div>
      </div>
    </section>

    <!-- NASIL ÇALIŞIR -->
    <section class="section" id="sec-nasil">
      <div class="container">
        <div class="section-head">
          <div>
            <div class="section-kicker">3 Adımda Kurulum</div>
            <h2 class="section-title">Aynı gün içinde dükkanınızda yayında</h2>
          </div>
        </div>
        <div class="steps-grid">
          <div class="step-card">
            <div class="step-badge">1</div>
            <h3 style="margin:0 0 6px;font-size:15.5px;font-weight:800;">İşletmenizi Oluşturuyoruz</h3>
            <p class="muted small" style="margin:0;">Sektörünüze göre tüm hizmetler, fiyatlar, ustalar ve çalışma saatleri 5 dakikada tanımlanır.</p>
          </div>
          <div class="step-card">
            <div class="step-badge">2</div>
            <h3 style="margin:0 0 6px;font-size:15.5px;font-weight:800;">Link & QR Cam Posteri</h3>
            <p class="muted small" style="margin:0;">Özel randevu linkiniz Instagram biyografinize, baskıya hazır QR posteriniz dükkan camına konur.</p>
          </div>
          <div class="step-card">
            <div class="step-badge">3</div>
            <h3 style="margin:0 0 6px;font-size:15.5px;font-weight:800;">Tek Ekrandan Yönetim</h3>
            <p class="muted small" style="margin:0;">Gelen randevuları telefonunuzdan onaylayın, WhatsApp hatırlatma atın, aylık cironuzu takip edin.</p>
          </div>
        </div>

        <!-- SATIŞ / TEKLİF BANNERI -->
        <div class="cta-banner" style="margin-top:40px;">
          <div>
            <div style="font-size:12px;font-weight:700;color:#a1a1aa;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:8px;">Silivri Yerel Kurulum</div>
            <h2>İşletmenize özel canlı demoyu 2 dakikada hazırlayalım</h2>
            <p>Kendi dükkan adınız, hizmetleriniz ve QR posterinizle hemen test edin. Kurulum, eğitim ve dükkan camı QR posteri dahil.</p>
          </div>
          <div class="cta-price-box">
            <div style="font-size:12px;color:#a1a1aa;font-weight:600;">Anahtar Teslim Kurulum</div>
            <div style="font-size:28px;font-weight:800;letter-spacing:-0.03em;margin:4px 0 12px;">Aylık Gizli Ücret Yok</div>
            <a href="#/admin" class="btn btn-white btn-block">
              ${icon('zap', 16)} Hemen Demo Dükkan Aç
            </a>
          </div>
        </div>
      </div>
    </section>

    <footer class="site-footer">
      <div class="container" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
        <div class="logo-mark" style="font-size:14.5px;">
          <span class="logo-badge" style="width:26px;height:26px;">${icon('calendar', 14)}</span>
          <span>RandevuPro · Silivri</span>
        </div>
        <div>Çok Sektörlü Akıllı Randevu & Müşteri Yönetim Sistemi</div>
      </div>
    </footer>
  `;

  // Smooth scroll linkleri (hash router ile çakışmasın diye)
  const bindScroll = (linkId, targetId) => {
    const el = document.getElementById(linkId);
    if (el) {
      el.addEventListener('click', e => {
        e.preventDefault();
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
      });
    }
  };
  bindScroll('nav-demolar', 'sec-demolar');
  bindScroll('nav-ozellikler', 'sec-ozellikler');
  bindScroll('nav-nasil', 'sec-nasil');

  appEl.querySelectorAll('[data-hfilter]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.homeSectorFilter = btn.dataset.hfilter;
      if (state.heroTimer) clearInterval(state.heroTimer);
      renderHome();
    });
  });

  // Hero 3'lü Vitrin Galerisi (Oklar + Noktalar + Parmakla Swipe + 6sn Otomatik)
  const updateHeroSlide = (nextIdx) => {
    state.heroSlideIndex = (nextIdx + HERO_SLIDES.length) % HERO_SLIDES.length;
    const s = HERO_SLIDES[state.heroSlideIndex];
    const slot = document.getElementById('hero-slide-slot');
    const cap = document.getElementById('hero-caption');
    if (slot) slot.innerHTML = renderHeroTrio(state.heroSlideIndex);
    if (cap) cap.textContent = `${state.heroSlideIndex + 1} / ${HERO_SLIDES.length} · ${s.name}`;
    appEl.querySelectorAll('[data-hero-dot]').forEach(d => {
      d.classList.toggle('active', Number(d.dataset.heroDot) === state.heroSlideIndex);
    });
  };

  const resetHeroTimer = () => {
    if (state.heroTimer) clearInterval(state.heroTimer);
    state.heroTimer = setInterval(() => updateHeroSlide(state.heroSlideIndex + 1), 5000);
  };

  document.getElementById('hero-prev')?.addEventListener('click', () => {
    updateHeroSlide(state.heroSlideIndex - 1);
    resetHeroTimer();
  });

  document.getElementById('hero-next')?.addEventListener('click', () => {
    updateHeroSlide(state.heroSlideIndex + 1);
    resetHeroTimer();
  });

  appEl.querySelectorAll('[data-hero-dot]').forEach(dot => {
    dot.addEventListener('click', () => {
      updateHeroSlide(Number(dot.dataset.heroDot));
      resetHeroTimer();
    });
  });

  const carouselEl = document.getElementById('hero-carousel');
  if (carouselEl) {
    let startX = 0;
    carouselEl.addEventListener('touchstart', e => { startX = e.touches[0].clientX; }, { passive: true });
    carouselEl.addEventListener('touchend', e => {
      const diff = e.changedTouches[0].clientX - startX;
      if (Math.abs(diff) > 40) {
        updateHeroSlide(state.heroSlideIndex + (diff < 0 ? 1 : -1));
        resetHeroTimer();
      }
    }, { passive: true });
  }

  resetHeroTimer();
}

// ==========================================
// 2. MÜŞTERİ RANDEVU EKRANI (#/b/<slug>)
// ==========================================
async function reloadBusySlots(business, booking) {
  const date = booking.selectedDate;
  try {
    const busy = await loadBusySlots(business.id, date);
    if (booking.selectedDate !== date) return;
    booking.busySlots = busy;
    booking.busyError = false;
  } catch {
    if (booking.selectedDate === date) booking.busyError = true;
  }
}

/** Ekran yeniden çizilirken müşterinin yazdıklarını, gün şeridini ve odağı korur. */
function keepBookingInputs() {
  const form = document.getElementById('booking-form');
  if (!form) return () => {};
  const values = [...form.querySelectorAll('input, textarea')].map(el => [el.id, el.value]);
  const stripLeft = appEl.querySelector('.date-strip')?.scrollLeft || 0;
  const active = document.activeElement;
  const attr = ['data-service-id', 'data-staff', 'data-date', 'data-time'].find(a => active?.hasAttribute?.(a));
  const focusSel = attr && `[${attr}="${CSS.escape(active.getAttribute(attr))}"]`;
  return () => {
    values.forEach(([id, value]) => {
      const el = document.getElementById(id);
      if (el) el.value = value;
    });
    const strip = appEl.querySelector('.date-strip');
    if (strip) strip.scrollLeft = stripLeft;
    if (focusSel) appEl.querySelector(focusSel)?.focus({ preventScroll: true });
  };
}

async function renderBooking(slug, reloadBusy = true, entering = false) {
  const business = state.businesses.find(b => b.slug === slug);
  if (!business) {
    setTheme();
    appEl.innerHTML = `
      <main class="container-narrow">
        <div class="card empty-state" style="margin-top:48px;">
          <h2>İşletme bulunamadı</h2>
          <p>Bu randevu linki geçersiz veya kaldırılmış olabilir.</p>
          <a href="#/" class="btn btn-dark mt-1">Ana Sayfaya Dön</a>
        </div>
      </main>`;
    return;
  }

  const sector = SECTORS[business.sector] || SECTORS.berber;
  const br = getBranding(business, sector);
  applyBusinessBranding(business, sector);
  mountMusicPlayer(hasFeature(business, 'music') ? br.musicUrl : '', br.musicTitle || business.name);

  if (business.active === false) {
    appEl.innerHTML = `
      <main class="container-narrow">
        <div class="card empty-state" style="margin-top:48px;">
          <h2>${escapeHtml(business.name)}</h2>
          <p>Online randevu sistemi geçici olarak pasif durumdadır. Lütfen telefonla ulaşın.</p>
          <p><strong>${escapeHtml(business.phone || '')}</strong></p>
        </div>
      </main>`;
    return;
  }

  let isFirstLoad = false;
  if (state.booking.slug !== slug) {
    const days = getNextDays(14, business.workHours?.closedDays || []);
    const firstOpen = days.find(d => !d.isClosed) || days[0];
    state.booking = {
      slug,
      selectedServiceIds: [],
      selectedStaff: (business.staff && business.staff[0]) || 'Fark Etmez',
      selectedDate: firstOpen.iso,
      selectedTime: null,
      busySlots: [],
      confirmedApt: null,
      busyError: false
    };
    isFirstLoad = true;
  }
  if (entering) maybePlayIntro(business);

  if (state.booking.confirmedApt) {
    renderBookingSuccess(business, sector, state.booking.confirmedApt);
    return;
  }

  if (isFirstLoad) {
    // İlk boş saati olan günden başla (akşam açılınca dolu/geçmiş bugünü gösterme)
    const booking = state.booking;
    const openDays = getNextDays(14, business.workHours?.closedDays || []).filter(d => !d.isClosed);
    const hasFree = (iso, busy) => generateTimeSlots(business, iso, busy, 'Fark Etmez', 30).some(s => !s.disabled);
    for (const day of openDays.filter(d => hasFree(d.iso, [])).slice(0, 5)) {
      booking.selectedDate = day.iso;
      await reloadBusySlots(business, booking);
      if (booking.busyError || hasFree(day.iso, booking.busySlots)) break;
    }
    if (parseRoute().slug !== slug || state.booking !== booking) return;
  } else if (reloadBusy) {
    const booking = state.booking;
    const date = booking.selectedDate;
    await reloadBusySlots(business, booking);
    // Beklerken başka gün ya da sayfa seçildiyse bu eski cevabı çizme
    if (parseRoute().slug !== slug || state.booking !== booking || booking.selectedDate !== date) return;
  }

  const selectedServices = business.services.filter(s => state.booking.selectedServiceIds.includes(s.id));
  const totalDuration = selectedServices.reduce((sum, s) => sum + serviceSlotMinutes(s), 0);
  const totalPrice = selectedServices.reduce((sum, s) => sum + (Number(s.price) || 0), 0);

  const days = getNextDays(14, business.workHours?.closedDays || []);
  const slots = state.booking.busyError ? [] : generateTimeSlots(
    business,
    state.booking.selectedDate,
    state.booking.busySlots,
    state.booking.selectedStaff,
    totalDuration || 30
  ).filter(sl => sl.reason !== 'Geçti');
  const noFreeSlot = !slots.some(sl => !sl.disabled);

  if (state.booking.selectedTime && !slots.some(s => s.time === state.booking.selectedTime && !s.disabled)) {
    state.booking.selectedTime = null;
    showToast('Seçtiğiniz saat bu işlemler için uygun değil, lütfen yeniden seçin.', 'error');
  }

  const nextStep = !selectedServices.length ? 'İşlem seçin' : !state.booking.selectedTime ? 'Saat seçin' : '';
  const restoreInputs = keepBookingInputs();

  appEl.innerHTML = `
    <div class="biz-hero ${br.banner ? 'has-banner' : ''}" ${br.banner ? `style="background-image:url('${escapeHtml(br.banner)}');"` : ''}>
      <div class="biz-hero-inner">
        <div class="biz-profile-row">
          <div class="biz-avatar">${br.logo ? `<img src="${escapeHtml(br.logo)}" alt="Logo" />` : sectorIcon(business.sector, 24)}</div>
          <div>
            <h1>${escapeHtml(business.name)}</h1>
            <p>${escapeHtml(business.tagline || '')}</p>
          </div>
        </div>
        <div class="biz-hero-chips">
          ${business.address ? `<a href="${escapeHtml(directionsUrl(business))}" target="_blank" rel="noopener" class="hero-chip">${icon('mapPin', 14)} <span>${escapeHtml(business.address)} · <strong>Yol tarifi</strong></span></a>` : ''}
          ${business.phone ? `<a href="tel:${escapeHtml(business.phone)}" class="hero-chip">${icon('phone', 14)} ${escapeHtml(business.phone)}</a>` : ''}
          <span class="hero-chip">${icon('clock', 14)} ${business.workHours.start} – ${business.workHours.end}</span>
        </div>
      </div>
    </div>

    <main class="container-narrow booking-main">
      <!-- ADIM 1: İŞLEM SEÇİMİ -->
      <section class="card">
        <h2 class="step-heading"><span class="step-num">1</span> Yapılacak İşlemi Seçin</h2>
        <p class="muted small mb-2">Birden fazla işlem seçebilirsiniz; süre ve tahmini tutar otomatik hesaplanır.</p>
        <div class="service-list">
          ${business.services.map(s => {
            const isSelected = state.booking.selectedServiceIds.includes(s.id);
            const durText = formatServiceDuration(s);
            const priceText = formatServicePrice(s);
            return `
              <div class="service-item ${isSelected ? 'selected' : ''}" data-service-id="${escapeHtml(s.id)}" role="checkbox" aria-checked="${isSelected}" tabindex="0">
                <div style="display:flex;align-items:center;gap:12px;">
                  <div class="check-circle">${isSelected ? icon('check', 13) : ''}</div>
                  <div>
                    <div class="service-name">${escapeHtml(s.name)}</div>
                    <div class="service-meta">
                      ${s.category ? `<span>${escapeHtml(s.category)}</span>` : ''}
                      ${s.category && durText ? `<span>·</span>` : ''}
                      ${durText ? `<span>${icon('clock', 12)} ${escapeHtml(durText)}</span>` : ''}
                    </div>
                  </div>
                </div>
                ${business.showPrices !== false && priceText ? `<div class="service-price">${escapeHtml(priceText)}</div>` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <!-- ADIM 2: USTA / PERSONEL -->
      ${business.staff && business.staff.length > 0 ? `
        <section class="card">
          <h2 class="step-heading"><span class="step-num">2</span> ${escapeHtml(sector.staffLabel)}</h2>
          <div class="chip-row">
            ${business.staff.map(st => `
              <button type="button" class="choice-chip ${state.booking.selectedStaff === st ? 'selected' : ''}" data-staff="${escapeHtml(st)}">
                ${escapeHtml(st)}
              </button>
            `).join('')}
          </div>
        </section>
      ` : ''}

      <!-- ADIM 3: GÜN VE SAAT -->
      <section class="card">
        <h2 class="step-heading"><span class="step-num">${business.staff?.length ? 3 : 2}</span> Gün ve Saat Seçin</h2>
        <div class="date-strip">
          ${days.map(d => `
            <button type="button" class="date-btn ${state.booking.selectedDate === d.iso ? 'selected' : ''}" data-date="${d.iso}" ${d.isClosed ? 'disabled' : ''}>
              <div class="d-day">${d.isToday ? 'Bugün' : d.isTomorrow ? 'Yarın' : d.dayShort}</div>
              <div class="d-num">${d.dayNum}</div>
              <div class="d-mon">${d.isClosed ? 'Kapalı' : d.monthShort}</div>
            </button>
          `).join('')}
        </div>

        <div class="time-grid">
          ${noFreeSlot ? '' : slots.map(sl => `
            <button type="button" class="time-btn ${state.booking.selectedTime === sl.time ? 'selected' : ''}" data-time="${sl.time}" ${sl.disabled ? 'disabled' : ''} title="${sl.reason}">
              ${sl.time}
            </button>
          `).join('')}
        </div>
        ${state.booking.busyError
          ? `<p class="small mt-2">Saatler yüklenemedi. <button type="button" id="btn-retry-slots" class="btn btn-secondary btn-sm">Tekrar dene</button></p>`
          : noFreeSlot ? `<p class="muted small mt-2">Bu gün için uygun saat yok. ${selectedServices.length > 1 ? 'Seçtiğiniz işlemler bu güne sığmıyor olabilir; ' : ''}Başka bir gün seçin veya işletmeyi arayın.</p>` : ''}
        ${business.workHours?.breakStart ? `<p class="muted small mt-2">Öğle molası: ${business.workHours.breakStart}–${business.workHours.breakEnd} arası kapalıdır.</p>` : ''}
      </section>

      <!-- ADIM 4: MÜŞTERİ & ARAÇ BİLGİLERİ -->
      <section class="card">
        <h2 class="step-heading"><span class="step-num">${business.staff?.length ? 4 : 3}</span> Bilgilerinizi Girin</h2>
        <form id="booking-form">
          <input id="hp-website" type="text" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px;opacity:0;height:0;width:0;" />

          <div class="form-row">
            <div class="form-group">
              <label for="c-name">Ad Soyad *</label>
              <input id="c-name" class="input" type="text" required minlength="2" maxlength="80" autocomplete="name" placeholder="Ad Soyad" style="text-transform:uppercase;" />
            </div>
            <div class="form-group">
              <label for="c-phone">Cep Telefonu *</label>
              <input id="c-phone" class="input tabular" type="tel" inputmode="numeric" required maxlength="14" autocomplete="tel" placeholder="05XX-XXX-XX-XX" />
            </div>
          </div>

          ${getBusinessFields(business, sector).map(f => {
            const type = f.inputType || 'mixed';
            const inputMode = type === 'number' ? 'numeric' : 'text';
            const minAttr = f.minLength ? `minlength="${Number(f.minLength)}"` : '';
            const maxAttr = f.maxLength ? `maxlength="${Number(f.maxLength)}"` : 'maxlength="120"';
            return `
            <div class="form-group">
              <label for="extra-${f.key}">
                ${escapeHtml(f.label)} ${f.required ? '*' : ''}
              </label>
              <input
                id="extra-${f.key}"
                data-extra-key="${f.key}"
                data-input-type="${type}"
                class="input"
                type="text"
                inputmode="${inputMode}"
                ${minAttr}
                ${maxAttr}
                ${f.required ? 'required' : ''}
                placeholder="${escapeHtml(f.placeholder || '')}"
                ${f.uppercase ? 'style="text-transform:uppercase;font-weight:700;"' : ''}
              />
            </div>
          `;
          }).join('')}

          <div class="form-group">
            <label for="c-note">Not (isteğe bağlı)</label>
            <textarea id="c-note" class="textarea" rows="2" maxlength="300" placeholder="Varsa eklemek istediğiniz not..."></textarea>
          </div>
        </form>
      </section>

      <div class="sticky-bar">
        <div class="sticky-info">
          <div class="sticky-sub">${selectedServices.length ? `${selectedServices.length} işlem · ${formatDuration(totalDuration)}` : 'Randevu özeti'}</div>
          <div class="sticky-main tabular">${[business.showPrices !== false && totalPrice > 0 ? formatPrice(totalPrice) : '', state.booking.selectedTime ? `${formatTurkishDate(state.booking.selectedDate).split(' ').slice(0, 2).join(' ')} ${state.booking.selectedTime}` : ''].filter(Boolean).join(' · ') || 'Henüz seçim yok'}</div>
        </div>
        <button type="submit" form="booking-form" id="btn-submit-booking" class="btn btn-white" ${nextStep ? 'disabled' : ''}>
          ${nextStep || `Onaya Gönder ${icon('check', 16)}`}
        </button>
      </div>
      <p class="powered-by"><a href="#/">RandevuPro</a> ile hazırlandı</p>
    </main>
  `;

  restoreInputs();
  document.getElementById('btn-retry-slots')?.addEventListener('click', () => renderBooking(slug, true));

  appEl.querySelectorAll('[data-service-id]').forEach(el => {
    el.addEventListener('keydown', e => {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); el.click(); }
    });
    el.addEventListener('click', () => {
      const id = el.dataset.serviceId;
      const idx = state.booking.selectedServiceIds.indexOf(id);
      if (idx >= 0) state.booking.selectedServiceIds.splice(idx, 1);
      else state.booking.selectedServiceIds.push(id);
      renderBooking(slug, false);
    });
  });

  appEl.querySelectorAll('[data-staff]').forEach(el => {
    el.addEventListener('click', () => {
      state.booking.selectedStaff = el.dataset.staff;
      state.booking.selectedTime = null;
      renderBooking(slug, false);
    });
  });

  appEl.querySelectorAll('[data-date]').forEach(el => {
    el.addEventListener('click', () => {
      state.booking.selectedDate = el.dataset.date;
      state.booking.selectedTime = null;
      renderBooking(slug, true);
    });
  });

  appEl.querySelectorAll('[data-time]').forEach(el => {
    el.addEventListener('click', () => {
      state.booking.selectedTime = el.dataset.time;
      renderBooking(slug, false);
    });
  });

  // Ad Soyad (yalnızca harf + BÜYÜK HARF) & Telefon kısıtlaması
  bindNameAndPhoneInputs(document.getElementById('c-name'), document.getElementById('c-phone'));

  // Müşteri özel alanlarında canlı tip kısıtlaması (Sadece Sayı / Sadece Yazı)
  appEl.querySelectorAll('[data-input-type]').forEach(inp => {
    inp.addEventListener('input', () => {
      const t = inp.dataset.inputType;
      if (t === 'number') {
        inp.value = inp.value.replace(/[^0-9]/g, '');
      } else if (t === 'letters') {
        inp.value = inp.value.replace(/[0-9]/g, '');
      }
    });
  });

  const form = document.getElementById('booking-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (document.getElementById('hp-website')?.value) return;
    if (Date.now() - state.lastBookingAt < 15000) {
      return showToast('Lütfen yeni bir randevu için birkaç saniye bekleyin.', 'error');
    }
    if (!selectedServices.length) return showToast('Lütfen en az bir işlem seçin.', 'error');
    if (!state.booking.selectedTime) return showToast('Lütfen uygun bir saat seçin.', 'error');

    const cleanName = formatTRNameInput(document.getElementById('c-name').value).trim();
    const cleanPhone = formatTRPhoneInput(document.getElementById('c-phone').value);
    if (cleanName.length < 2) return showToast('Lütfen geçerli bir Ad Soyad girin.', 'error');
    if (cleanPhone.replace(/\D/g, '').length !== 11) {
      return showToast('Lütfen 11 haneli cep telefonu girin.', 'error');
    }

    const submitBtn = document.getElementById('btn-submit-booking');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Kaydediliyor...';

    const extra = {};
    getBusinessFields(business, sector).forEach(f => {
      const inp = document.getElementById(`extra-${f.key}`);
      if (inp) {
        let val = inp.value.trim();
        if (f.uppercase) val = val.toUpperCase();
        extra[f.key] = val;
      }
    });

    const code = generateBookingCode();
    const newApt = {
      id: 'apt-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5),
      bookingCode: code,
      businessId: business.id,
      customerName: cleanName,
      customerPhone: cleanPhone,
      date: state.booking.selectedDate,
      time: state.booking.selectedTime,
      staff: state.booking.selectedStaff,
      services: selectedServices.map(s => ({ id: s.id, name: s.name, duration: serviceSlotMinutes(s), price: s.price })),
      totalDuration,
      totalPrice,
      extra,
      note: document.getElementById('c-note').value.trim(),
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    try {
      const saved = await createBooking(business, newApt);
      state.lastBookingAt = Date.now();
      state.localAppointments = await loadAllLocalAppointments();
      state.booking.confirmedApt = { ...newApt, ...(saved || {}) };
      window.scrollTo({ top: 0, behavior: 'instant' });
      renderBooking(slug, false);
    } catch (err) {
      showToast(err.message || 'Randevu kaydedilemedi', 'error');
      if (err.code === 'DOUBLE_BOOKING') {
        state.booking.selectedTime = null;
        await renderBooking(slug, true);
      } else {
        submitBtn.disabled = false;
        submitBtn.innerHTML = `Onaya Gönder ${icon('check', 16)}`;
      }
    }
  });
}

function renderBookingSuccess(business, sector, apt) {
  const br = getBranding(business, sector);
  const wpUrl = buildCustomerBookingWhatsApp(business, apt);
  appEl.innerHTML = `
    <div class="biz-hero ${br.banner ? 'has-banner' : ''}" ${br.banner ? `style="background-image:url('${escapeHtml(br.banner)}');"` : ''}>
      <div class="biz-hero-inner">
        <div class="biz-profile-row">
          <div class="biz-avatar">${br.logo ? `<img src="${escapeHtml(br.logo)}" alt="Logo" />` : sectorIcon(business.sector, 24)}</div>
          <div>
            <h1>${escapeHtml(business.name)}</h1>
            <p>${escapeHtml(business.address || '')}</p>
          </div>
        </div>
      </div>
    </div>

    <main class="container-narrow">
      <div class="card success-box">
        <div class="success-icon">${icon('checkCircle', 28)}</div>
        <h2 style="margin:0 0 8px;letter-spacing:-0.02em;">Randevu Talebiniz Alındı</h2>
        <div class="tabular" style="display:inline-block;background:var(--stone-100);color:#17181A;border:1px solid var(--border);font-weight:800;font-size:14px;padding:5px 14px;border-radius:999px;margin-bottom:10px;">
          Randevu Kodu: ${escapeHtml(apt.bookingCode || '-')}
        </div>
        <p class="muted small" style="margin:0;">Saatiniz ayrıldı. Randevunuzu WhatsApp'tan işletmeye gönderin; onay ve sonraki bilgiler size WhatsApp'tan yazılır.</p>

        <div class="summary-table">
          <div class="summary-row"><span>Müşteri</span><span>${escapeHtml(apt.customerName)}</span></div>
          <div class="summary-row"><span>Tarih & Saat</span><span class="tabular">${formatTurkishDate(apt.date)} · ${apt.time}</span></div>
          <div class="summary-row"><span>İşlemler</span><span>${escapeHtml(apt.services.map(s => s.name).join(', '))}</span></div>
          ${apt.staff ? `<div class="summary-row"><span>${escapeHtml(sector.staffLabel)}</span><span>${escapeHtml(apt.staff)}</span></div>` : ''}
          ${apt.extra?.plate ? `<div class="summary-row"><span>Plaka</span><span class="tabular">${escapeHtml(apt.extra.plate)}</span></div>` : ''}
          ${apt.extra?.vehicle ? `<div class="summary-row"><span>Araç</span><span>${escapeHtml(apt.extra.vehicle)}</span></div>` : ''}
          ${business.showPrices !== false && apt.totalPrice > 0 ? `<div class="summary-row"><span>Tahmini Tutar</span><span class="tabular">${formatPrice(apt.totalPrice)} (${formatDuration(apt.totalDuration)})</span></div>` : ''}
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;">
          <a href="${wpUrl}" target="_blank" class="btn btn-whatsapp btn-lg btn-block">${icon('message', 17)} WhatsApp'tan İşletmeye Gönder</a>
          <a href="${escapeHtml(directionsUrl(business))}" target="_blank" rel="noopener" class="btn btn-secondary btn-block">${icon('mapPin', 15)} Yol Tarifi Al</a>
          <button type="button" id="btn-close-booking" class="btn btn-outline btn-block">Kapat</button>
        </div>
      </div>
    </main>
  `;

  document.getElementById('btn-close-booking').addEventListener('click', () => {
    state.booking.confirmedApt = null;
    state.booking.selectedServiceIds = [];
    state.booking.selectedTime = null;
    renderBooking(business.slug, true);
  });
}

// ==========================================
// 3. ESNAF YÖNETİM PANELİ (#/panel/<slug>)
// ==========================================
const isPinError = err => ['PIN_BAD', 'PIN_LOCKED', '401', '429'].includes(err.code) || /PIN/.test(err.message || '');

async function renderPanel(slug) {
  const business = state.businesses.find(b => b.slug === slug);
  if (!business) {
    setTheme();
    appEl.innerHTML = `<main class="container-narrow"><div class="card empty-state" style="margin-top:48px;"><h2>İşletme bulunamadı</h2><a href="#/" class="btn btn-dark">Ana Sayfa</a></div></main>`;
    return;
  }

  const sector = SECTORS[business.sector] || SECTORS.berber;
  const br = getBranding(business, sector);
  setTheme(br.accentColor, br.accentColor, sector.bgTint);

  const pinKey = `randevupro_panel_${business.id}`;
  const forgetPin = message => {
    state.panelPins.delete(business.id);
    sessionStorage.removeItem(pinKey);
    if (message) showToast(message, 'error');
    if (parseRoute().slug === slug) render();
  };
  // PIN yalnız bu sekme açık kaldığı sürece hatırlanır; sayfa yenilenince yeniden sorulmaz
  const activePin = state.panelPins.get(business.id) || sessionStorage.getItem(pinKey);
  if (activePin) state.panelPins.set(business.id, activePin);
  if (!activePin) {
    appEl.innerHTML = `
      <header class="topbar">
        <div class="topbar-inner">
          <a href="#/" class="logo-mark"><span class="logo-badge" style="background:${sector.color};">${sectorIcon(business.sector, 16)}</span><span>${escapeHtml(business.name)}</span></a>
          <a href="#/b/${encodeURIComponent(business.slug)}" class="btn btn-secondary btn-sm">Müşteri Ekranı</a>
        </div>
      </header>
      <main class="container-narrow">
        <div class="card pin-card">
          <div class="bento-icon" style="margin:0 auto 14px;width:48px;height:48px;">${icon('lock', 22)}</div>
          <h2 style="margin:0 0 6px;letter-spacing:-0.02em;">Esnaf Paneli Girişi</h2>
          <p class="muted small mb-2">
            ${escapeHtml(business.name)} yönetim paneli için PIN kodunu girin.
            ${state.mode === 'local' ? `<br/>Demo PIN: <strong style="color:var(--text);">${escapeHtml(business.pin || '1234')}</strong>` : ''}
          </p>
          <form id="panel-pin-form">
            <input id="pin-input" class="input tabular" type="password" inputmode="numeric" placeholder="PIN kodu" style="text-align:center;font-size:20px;letter-spacing:0.3em;margin-bottom:12px;" autofocus />
            <button type="submit" class="btn btn-dark btn-lg btn-block">Giriş Yap</button>
          </form>
        </div>
      </main>
    `;
    document.getElementById('panel-pin-form').addEventListener('submit', async e => {
      e.preventDefault();
      const enteredPin = document.getElementById('pin-input').value.trim();
      try {
        const apts = await loadPanelAppointments(business.id, enteredPin);
        state.panelPins.set(business.id, enteredPin);
        sessionStorage.setItem(pinKey, enteredPin);
        state.panelAppointments.set(business.id, apts);
        renderPanel(slug);
      } catch (err) {
        showToast(err.message || 'Hatalı PIN kodu', 'error');
      }
    });
    return;
  }

  try {
    const freshApts = await loadPanelAppointments(business.id, activePin);
    state.panelAppointments.set(business.id, freshApts);
  } catch (err) {
    if (isPinError(err)) return forgetPin(err.message);
    showToast('Randevular yenilenemedi, son bilinen liste gösteriliyor.', 'error');
  }
  if (parseRoute().slug !== slug) return;

  const bizApts = (state.panelAppointments.get(business.id) || [])
    .slice()
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  const today = toISODate(new Date());
  const todayCount = bizApts.filter(a => a.date === today && a.status !== 'cancelled').length;
  const pendingCount = bizApts.filter(a => a.status === 'pending').length;
  const noShowCount = bizApts.filter(a => a.status === 'no_show').length;
  const completedRevenue = bizApts
    .filter(a => a.status === 'completed' && a.date.slice(0, 7) === today.slice(0, 7))
    .reduce((sum, a) => sum + (Number(a.totalPrice) || 0), 0);

  appEl.innerHTML = `
    <header class="topbar">
      <div class="topbar-inner">
        <a href="#/" class="logo-mark">
          <span class="logo-badge" style="background:${sector.color};">${sectorIcon(business.sector, 16)}</span>
          <span>${escapeHtml(business.name)}</span>
        </a>
        <div style="display:flex;align-items:center;gap:8px;">
          <div class="bell-wrap">
            <button type="button" id="panel-bell-btn" class="bell-btn ${pendingCount > 0 ? 'has-pending' : ''}" title="Bildirimler ve Zil Sesi">
              ${icon('bell', 17)}
              ${pendingCount > 0 ? `<span class="bell-badge tabular">${pendingCount}</span>` : ''}
            </button>
            ${state.panelBellOpen ? `
              <div class="bell-popover" id="panel-bell-popover">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
                  <strong style="font-size:13.5px;">Bildirim Zili & Sesleri</strong>
                  ${pendingCount > 0 ? `<button type="button" id="bell-goto-pending" class="btn btn-dark btn-sm" style="padding:4px 9px;font-size:11px;">${pendingCount} Onay Bekliyor →</button>` : '<span class="muted small">Bekleyen yok</span>'}
                </div>
                <div class="small muted mb-1">Yeni randevu zil sesini seç (tıklayınca çalar):</div>
                ${SOUND_OPTIONS.map(opt => {
                  const isSel = getSelectedSound(business.id) === opt.id;
                  return `
                    <button type="button" class="sound-opt ${isSel ? 'active' : ''}" data-pick-sound="${opt.id}">
                      <div>
                        <div style="font-weight:700;font-size:12.5px;">${escapeHtml(opt.name)}</div>
                        <div style="font-size:11px;color:var(--muted);">${escapeHtml(opt.desc)}</div>
                      </div>
                      <span style="font-size:11.5px;font-weight:700;color:${isSel ? '#fb923c' : 'var(--muted)'};">${isSel ? 'Seçili' : 'Dinle'}</span>
                    </button>
                  `;
                }).join('')}
                <div style="display:flex;gap:6px;margin-top:8px;">
                  ${('Notification' in window && Notification.permission !== 'granted') ? `<button type="button" id="btn-enable-notif" class="btn btn-secondary btn-sm" style="flex:1;">Bildirim İzni Ver</button>` : ''}
                  <button type="button" id="bell-close-btn" class="btn btn-secondary btn-sm" style="flex:1;">Kapat</button>
                </div>
              </div>
            ` : ''}
          </div>
          <a href="#/b/${encodeURIComponent(business.slug)}" class="btn btn-secondary btn-sm hide-mobile">Müşteri Sayfası</a>
          <button type="button" id="btn-copy-link" class="btn btn-dark btn-sm" title="Müşteri linkini kopyala">${icon('copy', 14)} Link</button>
          <button type="button" id="btn-panel-logout" class="btn btn-secondary btn-sm">Çıkış</button>
        </div>
      </div>
    </header>

    <main class="container" style="padding-bottom:48px;">
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">Bugünkü Randevu</div>
          <div class="stat-value">${todayCount}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Onay Bekleyen</div>
          <div class="stat-value" style="color:#d97706;">${pendingCount}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Gelmeyen</div>
          <div class="stat-value" style="color:#b91c1c;">${noShowCount}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Bu Ayki Ciro</div>
          <div class="stat-value" style="color:#059669;">${formatPrice(completedRevenue)}</div>
        </div>
      </div>

      <div class="tabs">
        <button class="tab-btn ${state.panelTab === 'appointments' ? 'active' : ''}" data-ptab="appointments">${icon('calendar', 15)} Randevular</button>
        <button class="tab-btn ${state.panelTab === 'quickadd' ? 'active' : ''}" data-ptab="quickadd">${icon('plus', 15)} Telefon Randevusu</button>
        <button class="tab-btn ${state.panelTab === 'form' ? 'active' : ''}" data-ptab="form">${icon('sparkles', 15)} Müşteri Formu</button>
        <button class="tab-btn ${state.panelTab === 'history' ? 'active' : ''}" data-ptab="history">${icon('search', 15)} Müşteri Geçmişi</button>
        <button class="tab-btn ${state.panelTab === 'settings' ? 'active' : ''}" data-ptab="settings">${icon('settings', 15)} Ayarlar & QR</button>
      </div>

      <div id="panel-content"></div>
    </main>
  `;

  document.getElementById('btn-copy-link').addEventListener('click', () => {
    copyText(getBookingUrl(business.slug), 'Müşteri randevu linki kopyalandı!');
  });

  document.getElementById('btn-panel-logout').addEventListener('click', () => forgetPin());

  document.getElementById('panel-bell-btn')?.addEventListener('click', () => {
    state.panelBellOpen = !state.panelBellOpen;
    renderPanel(slug);
  });

  document.getElementById('bell-close-btn')?.addEventListener('click', () => {
    state.panelBellOpen = false;
    renderPanel(slug);
  });

  document.getElementById('bell-goto-pending')?.addEventListener('click', () => {
    state.panelBellOpen = false;
    state.panelTab = 'appointments';
    state.panelFilter = 'pending';
    renderPanel(slug);
  });

  appEl.querySelectorAll('[data-pick-sound]').forEach(btn => {
    btn.addEventListener('click', () => {
      const soundId = btn.dataset.pickSound;
      setSelectedSound(business.id, soundId);
      playSound(soundId);
      const bellEl = document.getElementById('panel-bell-btn');
      if (bellEl) {
        bellEl.classList.remove('ringing');
        void bellEl.offsetWidth;
        bellEl.classList.add('ringing');
      }
      showToast(soundId === 'mute' ? 'Bildirim sesi kapatıldı' : 'Zil sesi seçildi ve test edildi!');
      renderPanel(slug);
    });
  });

  const enableNotifBtn = document.getElementById('btn-enable-notif');
  if (enableNotifBtn) {
    enableNotifBtn.addEventListener('click', async () => {
      const perm = await requestBrowserNotificationPermission();
      if (perm === 'granted') {
        showLocalNotification(business.name, 'Anlık sesli randevu bildirimleri açıldı!', business.id);
        renderPanel(slug);
      } else {
        showToast('Tarayıcı bildirim izni verilmedi.', 'error');
      }
    });
  }

  // Esnaf paneli açıkken 20 sn'de bir yeni randevu kontrolü + seçili zil sesiyle bildirim
  const knownIds = new Set(bizApts.map(a => a.id));
  state.panelPollTimer = setInterval(async () => {
    try {
      const latest = await loadPanelAppointments(business.id, activePin);
      const newlyArrived = latest.filter(a => !knownIds.has(a.id));
      if (newlyArrived.length > 0) {
        newlyArrived.forEach(a => knownIds.add(a.id));
        state.panelAppointments.set(business.id, latest);
        const first = newlyArrived[0];
        showLocalNotification(
          `Yeni Randevu: ${first.customerName}`,
          `${formatTurkishDate(first.date)} · ${first.time} — ${first.services.map(s => s.name).join(', ')}`,
          business.id
        );
        const bellEl = document.getElementById('panel-bell-btn');
        if (bellEl) bellEl.classList.add('ringing');
        showToast(`Yeni randevu geldi: ${first.customerName}!`);
        // Esnaf saat değiştirme formunu doldururken ekranı yenileme
        if (state.panelTab === 'appointments' && !state.rescheduleAptId) renderPanel(slug);
      }
    } catch (err) {
      if (isPinError(err)) forgetPin(err.message);
    }
  }, 20000);

  appEl.querySelectorAll('[data-ptab]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.panelTab = btn.dataset.ptab;
      renderPanel(slug);
    });
  });

  const contentEl = document.getElementById('panel-content');
  if (state.panelTab === 'appointments') renderPanelAppointments(contentEl, business, sector, bizApts, activePin);
  else if (state.panelTab === 'quickadd') renderPanelQuickAdd(contentEl, business, sector, activePin);
  else if (state.panelTab === 'form') renderPanelFormEditor(contentEl, business, sector, activePin);
  else if (state.panelTab === 'history') renderPanelHistory(contentEl, business, sector, bizApts);
  else if (state.panelTab === 'settings') renderPanelSettings(contentEl, business, sector, activePin);
}

function renderPanelFormEditor(container, business, sector, activePin) {
  container.innerHTML = `
    <div class="card">
      <h3 style="margin:0 0 6px;font-size:16px;font-weight:800;">Müşteri Bilgi Formu Alanları</h3>
      <p class="muted small mb-2">
        Burada yaptığın değişiklikler hem <strong>Müşteri Randevu Ekranı</strong>nda hem de <strong>Telefon Randevusu Ekle</strong> ekranında birebir geçerli olur.
        İstemediğin varsayılan alanları (örn. Araç Plakası) silip kendi alanlarını ekleyebilirsin.
      </p>
      <div id="panel-fields-editor-tab"></div>
    </div>
  `;

  renderCustomFieldsEditor(document.getElementById('panel-fields-editor-tab'), getBusinessFields(business, sector), {
    saveLabel: 'Müşteri Bilgi Formunu Kaydet',
    onSave: async (updatedFields) => {
      business.customFields = updatedFields;
      try {
        await saveBusinessSecure(activePin, business);
        await refreshBusinesses();
        showToast('Müşteri bilgi formu kaydedildi!');
        renderPanel(business.slug);
      } catch (err) {
        showToast(err.message || 'Kaydedilemedi', 'error');
      }
    }
  });
}

function countNoShowsForCustomer(bizApts, phone, plate) {
  const cleanPhone = (phone || '').replace(/\D/g, '').slice(-10);
  const cleanPlate = (plate || '').replace(/\s+/g, '').toUpperCase();
  return bizApts.filter(a => {
    if (a.status !== 'no_show') return false;
    const pMatch = cleanPhone && (a.customerPhone || '').replace(/\D/g, '').slice(-10) === cleanPhone;
    const plMatch = cleanPlate && (a.extra?.plate || '').replace(/\s+/g, '').toUpperCase() === cleanPlate;
    return pMatch || plMatch;
  }).length;
}

function renderPanelAppointments(container, business, sector, bizApts, activePin) {
  const today = toISODate(new Date());
  let filtered = bizApts;
  if (state.panelFilter === 'today') filtered = bizApts.filter(a => a.date === today);
  else if (state.panelFilter === 'upcoming') filtered = bizApts.filter(a => a.date >= today && a.status !== 'cancelled');
  else if (state.panelFilter === 'pending') filtered = bizApts.filter(a => a.status === 'pending');

  container.innerHTML = `
    <div class="chip-row mb-2">
      <button class="choice-chip ${state.panelFilter === 'today' ? 'selected' : ''}" data-pfilter="today">Bugün</button>
      <button class="choice-chip ${state.panelFilter === 'upcoming' ? 'selected' : ''}" data-pfilter="upcoming">Yaklaşanlar</button>
      <button class="choice-chip ${state.panelFilter === 'pending' ? 'selected' : ''}" data-pfilter="pending">Onay Bekleyen</button>
      <button class="choice-chip ${state.panelFilter === 'all' ? 'selected' : ''}" data-pfilter="all">Tümü (${bizApts.length})</button>
    </div>

    ${filtered.length === 0 ? `<div class="card empty-state">Bu filtrede randevu bulunmuyor.</div>` : filtered.map(a => {
      const st = STATUS_META[a.status] || STATUS_META.pending;
      const reminderUrl = buildReminderWhatsApp(business, a);
      const readyUrl = buildWhatsAppUrl(a.customerPhone, buildReadyMessage(business, sector, a));
      const priorNoShows = countNoShowsForCustomer(bizApts, a.customerPhone, a.extra?.plate);
      return `
        <div class="apt-card">
          <div class="apt-top">
            <div>
              <span class="apt-time-badge">${icon('calendar', 13)} ${formatTurkishDate(a.date)} · ${a.time}</span>
              ${a.bookingCode ? `<span class="muted small tabular" style="margin-left:8px;font-weight:700;">${escapeHtml(a.bookingCode)}</span>` : ''}
              <div style="font-weight:800;font-size:15.5px;margin-top:8px;">
                ${escapeHtml(a.customerName)}
                <a href="tel:${escapeHtml(a.customerPhone)}" class="muted small tabular" style="font-weight:600;margin-left:8px;white-space:nowrap;display:inline-block;">${icon('phone', 12)} ${escapeHtml(a.customerPhone)}</a>
              </div>
              ${priorNoShows > 0 ? `<div class="small" style="color:#b91c1c;font-weight:700;margin-top:4px;display:inline-flex;align-items:center;gap:5px;">${icon('alert', 14)} Bu müşteri daha önce ${priorNoShows} kez randevuya gelmedi</div>` : ''}
            </div>
            <span class="status-badge" style="background:${st.bg};color:${st.color};">${st.label}</span>
          </div>

          <div style="font-size:13.5px;margin-bottom:4px;">
            <strong>İşlemler:</strong> ${escapeHtml(a.services.map(s => s.name).join(', '))}
            <span class="muted small tabular">(${formatDuration(a.totalDuration)} · ${formatPrice(a.totalPrice)})</span>
          </div>
          ${a.staff ? `<div class="muted small">${escapeHtml(sector.staffLabel)}: <strong style="color:var(--text);">${escapeHtml(a.staff)}</strong></div>` : ''}

          ${a.extra && Object.values(a.extra).some(Boolean) ? `
            <div class="apt-extra-box">
              ${a.extra.plate ? `<span class="plate-badge">${escapeHtml(a.extra.plate)}</span>` : ''}
              ${Object.entries(a.extra).filter(([k, v]) => k !== 'plate' && v).map(([k, v]) => {
                const def = getBusinessFields(business, sector).find(f => f.key === k);
                return `<span><strong>${escapeHtml(def?.label || k)}:</strong> ${escapeHtml(v)}</span>`;
              }).join('')}
            </div>
          ` : ''}

          ${a.note ? `<div class="small" style="background:#fffbeb;border:1px solid #fde68a;color:#92400e;padding:8px 11px;border-radius:10px;margin-top:8px;"><strong>Not:</strong> ${escapeHtml(a.note)}</div>` : ''}

          <div class="apt-actions">
            ${a.status === 'pending' ? `<button class="btn btn-dark" data-status="${a.id}:confirmed">${icon('check', 15)} Onayla</button>` : ''}
            ${a.status === 'confirmed' ? `<button class="btn btn-dark" data-status="${a.id}:in_progress">${icon('wrench', 15)} İşleme Al</button>` : ''}
            ${a.status === 'in_progress' ? `<button class="btn btn-dark" data-status="${a.id}:completed">${icon('checkCircle', 15)} Tamamlandı</button>` : ''}
            ${a.status === 'pending' || a.status === 'confirmed' ? `<a href="${reminderUrl}" target="_blank" rel="noopener" class="btn btn-secondary">${icon('message', 15)} Hatırlat</a>` : ''}
            ${a.status === 'in_progress' || a.status === 'completed' ? `<a href="${readyUrl}" target="_blank" rel="noopener" class="btn btn-secondary">${icon('message', 15)} ${escapeHtml(getReadyActionLabel(business, sector).replace(/\s*\(WP\)/, ''))}</a>` : ''}
            ${a.status !== 'completed' && a.status !== 'cancelled' ? `
              <details class="apt-more">
                <summary class="btn btn-secondary">Diğer</summary>
                <div class="apt-more-menu">
                  <button class="btn btn-secondary btn-sm" data-open-reschedule="${a.id}">${icon('clock', 14)} Tarih/Saat Değiştir</button>
                  ${a.status !== 'in_progress' ? `<button class="btn btn-secondary btn-sm" data-status="${a.id}:completed">${icon('checkCircle', 14)} Tamamlandı</button>` : ''}
                  ${a.status !== 'no_show' ? `<button class="btn btn-danger btn-sm" data-status="${a.id}:no_show">Gelmedi</button>` : ''}
                  <button class="btn btn-danger btn-sm" data-status="${a.id}:cancelled">İptal Et</button>
                </div>
              </details>` : ''}
          </div>

          ${state.rescheduleAptId === a.id ? `
            <form class="reschedule-form" data-reschedule-id="${a.id}" style="margin-top:12px;padding:14px;border-radius:14px;background:var(--stone-50);border:1px solid var(--border);">
              <div class="small" style="font-weight:800;margin-bottom:8px;">Tarih / Saat Değiştir</div>
              <div class="form-row">
                <div class="form-group">
                  <label>Yeni Tarih *</label>
                  <input name="newDate" class="input" type="date" required value="${escapeHtml(a.date)}" />
                </div>
                <div class="form-group">
                  <label>Yeni Saat *</label>
                  <input name="newTime" class="input" type="time" required value="${escapeHtml(a.time)}" />
                </div>
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label>Personel / İlgili</label>
                  <select name="newStaff" class="select">
                    ${(business.staff?.length ? business.staff : ['Fark Etmez']).map(st => `<option value="${escapeHtml(st)}" ${st === a.staff ? 'selected' : ''}>${escapeHtml(st)}</option>`).join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label>Değişiklik Notu (Opsiyonel)</label>
                  <input name="reason" class="input" placeholder="Örn: Yoğunluk nedeniyle 1 saat ertelendi" />
                </div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button type="submit" class="btn btn-dark btn-sm">Kaydet</button>
                <button type="button" class="btn btn-secondary btn-sm" data-close-reschedule>Vazgeç</button>
              </div>
            </form>
          ` : ''}
        </div>
      `;
    }).join('')}
  `;

  container.querySelectorAll('[data-pfilter]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.panelFilter = btn.dataset.pfilter;
      renderPanel(business.slug);
    });
  });

  container.querySelectorAll('[data-open-reschedule]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.openReschedule;
      state.rescheduleAptId = state.rescheduleAptId === id ? null : id;
      renderPanel(business.slug);
    });
  });

  container.querySelectorAll('[data-close-reschedule]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.rescheduleAptId = null;
      renderPanel(business.slug);
    });
  });

  container.querySelectorAll('.reschedule-form').forEach(form => {
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const id = form.dataset.rescheduleId;
      const targetApt = bizApts.find(x => x.id === id);
      if (!targetApt) return;
      const oldDate = targetApt.date;
      const oldTime = targetApt.time;
      const newDate = form.elements.newDate.value;
      const newTime = form.elements.newTime.value;
      const newStaff = form.elements.newStaff.value;
      const reason = form.elements.reason.value.trim();

      try {
        const updated = await rescheduleAppointment(business, activePin, targetApt, newDate, newTime, newStaff, reason);
        state.rescheduleAptId = null;
        goToWhatsApp(business, 'reschedule', 'Tarih/saat güncellendi.', buildRescheduleWhatsApp(business, updated, oldDate, oldTime, reason));
        renderPanel(business.slug);
      } catch (err) {
        showToast(err.message || 'Güncellenemedi', 'error');
      }
    });
  });

  container.querySelectorAll('[data-status]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const [id, newStatus] = btn.dataset.status.split(':');
      const targetApt = bizApts.find(x => x.id === id);
      if (newStatus === 'cancelled' && !confirm('Bu randevu iptal edilsin mi?')) return;
      try {
        await updateAppointmentStatus(business.id, activePin, id, newStatus);
        if (targetApt) {
          goToWhatsApp(business, newStatus, `${targetApt.customerName}: ${STATUS_META[newStatus].label}`, buildStatusWhatsApp(business, targetApt, newStatus));
        }
        renderPanel(business.slug);
      } catch (err) {
        showToast(err.message || 'Güncellenemedi', 'error');
      }
    });
  });
}

function renderPanelQuickAdd(container, business, sector, activePin) {
  const today = toISODate(new Date());
  const customFields = getBusinessFields(business, sector);
  const staffTitle = business.sector === 'custom' ? 'İlgili Kişi / Personel' : (sector.staffLabel || 'Personel');

  container.innerHTML = `
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
        <h3 style="margin:0;font-size:16px;font-weight:800;">Telefonla Gelen Randevuyu Hızlı Ekle</h3>
        <button type="button" id="qa-edit-fields-btn" class="btn btn-secondary btn-sm">${icon('sparkles', 14)} Form Alanlarını Düzenle</button>
      </div>
      <form id="quick-add-form">
        <div class="form-row">
          <div class="form-group">
            <label>Müşteri Ad Soyad *</label>
            <input id="qa-name" class="input" required placeholder="Ad Soyad" style="text-transform:uppercase;" />
          </div>
          <div class="form-group">
            <label>Telefon *</label>
            <input id="qa-phone" class="input tabular" type="tel" inputmode="numeric" maxlength="14" required placeholder="05XX-XXX-XX-XX" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Tarih *</label>
            <input id="qa-date" class="input" type="date" required min="${today}" value="${today}" />
          </div>
          <div class="form-group">
            <label>Saat *</label>
            <input id="qa-time" class="input" type="time" required value="10:00" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>İşlem *</label>
            <select id="qa-service" class="select">
              ${business.services.map(s => {
                const pText = formatServicePrice(s);
                return `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}${pText ? ` (${escapeHtml(pText)})` : ''}</option>`;
              }).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>${escapeHtml(staffTitle)}</label>
            <select id="qa-staff" class="select">
              ${(business.staff?.length ? business.staff : ['Fark Etmez']).map(st => `<option value="${escapeHtml(st)}">${escapeHtml(st)}</option>`).join('')}
            </select>
          </div>
        </div>
        ${customFields.map(f => {
          const type = f.inputType || 'mixed';
          const inputMode = type === 'number' ? 'numeric' : 'text';
          const minAttr = f.minLength ? `minlength="${Number(f.minLength)}"` : '';
          const maxAttr = f.maxLength ? `maxlength="${Number(f.maxLength)}"` : 'maxlength="120"';
          return `
          <div class="form-group">
            <label>
              ${escapeHtml(f.label)} ${f.required ? '*' : ''}
            </label>
            <input
              id="qa-extra-${f.key}"
              data-qa-type="${type}"
              class="input"
              type="text"
              inputmode="${inputMode}"
              ${minAttr}
              ${maxAttr}
              ${f.required ? 'required' : ''}
              placeholder="${escapeHtml(f.placeholder || '')}"
              ${f.uppercase ? 'style="text-transform:uppercase;font-weight:700;"' : ''}
            />
          </div>
        `;
        }).join('')}
        <div class="form-group">
          <label>Not</label>
          <input id="qa-note" class="input" placeholder="Opsiyonel not..." />
        </div>
        <button type="submit" class="btn btn-dark btn-lg">Randevuyu Kaydet</button>
      </form>
    </div>
  `;

  bindNameAndPhoneInputs(document.getElementById('qa-name'), document.getElementById('qa-phone'));

  document.getElementById('qa-edit-fields-btn').addEventListener('click', () => {
    state.panelTab = 'form';
    renderPanel(business.slug);
  });

  container.querySelectorAll('[data-qa-type]').forEach(inp => {
    inp.addEventListener('input', () => {
      const t = inp.dataset.qaType;
      if (t === 'number') inp.value = inp.value.replace(/[^0-9]/g, '');
      else if (t === 'letters') inp.value = inp.value.replace(/[0-9]/g, '');
    });
  });

  document.getElementById('quick-add-form').addEventListener('submit', async e => {
    e.preventDefault();
    const qaName = formatTRNameInput(document.getElementById('qa-name').value).trim();
    const qaPhone = formatTRPhoneInput(document.getElementById('qa-phone').value);
    if (qaName.length < 2) return showToast('Lütfen geçerli bir Ad Soyad girin.', 'error');
    if (qaPhone.replace(/\D/g, '').length !== 11) {
      return showToast('Lütfen 11 haneli telefon girin.', 'error');
    }
    const srv = business.services.find(s => s.id === document.getElementById('qa-service').value) || business.services[0];
    const extra = {};
    getBusinessFields(business, sector).forEach(f => {
      const el = document.getElementById(`qa-extra-${f.key}`);
      if (el) extra[f.key] = f.uppercase ? el.value.trim().toUpperCase() : el.value.trim();
    });

    const newApt = {
      id: 'apt-' + Date.now().toString(36) + '-' + randomToken().slice(0, 4),
      bookingCode: generateBookingCode(),
      businessId: business.id,
      customerName: qaName,
      customerPhone: qaPhone,
      date: document.getElementById('qa-date').value,
      time: document.getElementById('qa-time').value,
      staff: document.getElementById('qa-staff').value,
      services: [srv],
      totalDuration: serviceSlotMinutes(srv),
      totalPrice: Number(srv.price) || 0,
      extra,
      note: document.getElementById('qa-note').value.trim(),
      status: 'confirmed',
      createdAt: new Date().toISOString()
    };

    if (new Date(`${newApt.date}T${newApt.time}`) < new Date()) return showToast('Geçmiş bir saate randevu eklenemez.', 'error');
    const slot = generateTimeSlots({ ...business, workHours: { ...business.workHours, slotMinutes: 1 } }, newApt.date, [], 'Fark Etmez', newApt.totalDuration)
      .find(x => x.time === newApt.time);
    const isClosedDay = (business.workHours?.closedDays || []).includes(new Date(`${newApt.date}T12:00`).getDay());
    if ((isClosedDay || !slot || slot.reason === 'Mola') && !confirm('Bu saat çalışma saatlerinizin dışında. Yine de eklensin mi?')) return;

    try {
      const saved = await createPanelBooking(business, activePin, newApt);
      state.panelTab = 'appointments';
      state.panelFilter = 'all';
      showToast('Randevu eklendi!');
      goToWhatsApp(business, 'confirmed', `${newApt.customerName}: randevu eklendi`, buildStatusWhatsApp(business, { ...newApt, ...(saved || {}) }, 'confirmed'));
      renderPanel(business.slug);
    } catch (err) {
      showToast(err.message || 'Eklenemedi', 'error');
    }
  });
}

function renderPanelHistory(container, business, sector, bizApts) {
  const q = (state.panelSearch || '').toLowerCase().trim();
  const matches = !q ? bizApts : bizApts.filter(a => {
    const hay = [
      a.bookingCode,
      a.customerName,
      a.customerPhone,
      a.extra?.plate,
      a.extra?.vehicle,
      ...a.services.map(s => s.name)
    ].filter(Boolean).join(' ').toLowerCase();
    return hay.includes(q);
  });

  container.innerHTML = `
    <div class="card">
      <div class="form-group" style="margin-bottom:0;">
        <label>Müşteri Adı, Telefon, Takip Kodu veya Araç Plakası ile Ara</label>
        <input id="history-search" class="input" value="${escapeHtml(state.panelSearch)}" placeholder="Örn: 34 KLM 842, RND-4812 veya Hakan..." />
      </div>
    </div>

    <div class="mt-2">
      ${matches.length === 0 ? `<div class="card empty-state">Eşleşen kayıt bulunamadı.</div>` : matches.map(a => {
        const st = STATUS_META[a.status] || STATUS_META.pending;
        return `
          <div class="apt-card">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <strong>${escapeHtml(a.customerName)} (${escapeHtml(a.customerPhone)})</strong>
              <div>
                <span class="status-badge" style="background:${st.bg};color:${st.color};margin-right:6px;">${st.label}</span>
                <span class="muted small tabular">${formatTurkishDate(a.date)} · ${a.time}</span>
              </div>
            </div>
            ${a.extra?.plate ? `<div class="mt-1"><span class="plate-badge">${escapeHtml(a.extra.plate)}</span> <span class="small muted">${escapeHtml(a.extra.vehicle || '')} ${a.extra.km ? '· ' + escapeHtml(a.extra.km) : ''}</span></div>` : ''}
            <div class="small mt-1">${escapeHtml(a.services.map(s => s.name).join(', '))} — <strong class="tabular">${formatPrice(a.totalPrice)}</strong></div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  const inp = document.getElementById('history-search');
  inp.addEventListener('input', () => {
    state.panelSearch = inp.value;
    renderPanelHistory(container, business, sector, bizApts);
    const refreshed = document.getElementById('history-search');
    refreshed.focus();
    refreshed.setSelectionRange(refreshed.value.length, refreshed.value.length);
  });
}

/** Kaydı kopya üzerinde dener; sunucu reddederse ekrandaki veri bozulmaz. */
async function saveBusinessChange(business, pin, changes, message) {
  try {
    await saveBusinessSecure(pin, { ...business, ...changes });
    await refreshBusinesses();
    showToast(message);
    renderPanel(business.slug);
    return true;
  } catch (err) {
    showToast(err.message || 'Kaydedilemedi', 'error');
    return false;
  }
}

function renderPanelSettings(container, business, sector, activePin) {
  const bookingUrl = getBookingUrl(business.slug);
  const qrSvg = generateQrSvg(bookingUrl, 200, '#09090b');
  const closedDays = business.workHours?.closedDays || [];

  container.innerHTML = `
    <div class="card" id="style-card">
      <h3 style="margin:0 0 12px;font-size:16px;font-weight:800;">Site Görünümü ve Giriş</h3>
      <div id="panel-style-editor"></div>
    </div>

    <div class="card" id="wa-steps-card">
      <h3 style="margin:0 0 6px;font-size:16px;font-weight:800;">WhatsApp Yönlendirmesi</h3>
      <p class="muted small mb-2">Açık olan (1) adımda, düğmeye bastığınızda müşteriye gidecek hazır mesajla WhatsApp açılır; siz Gönder'e basarsınız. Kapalı (0) adımda yalnızca durum değişir, müşteriye bir şey gitmez.</p>
      ${WA_STEPS.map(s => `
        <label class="wa-step">
          <span><strong>${s.label}</strong><span class="muted small">${s.desc}</span></span>
          <input type="checkbox" role="switch" data-wa-step="${s.key}" ${isWaStepOn(business, s.key) ? 'checked' : ''} />
          <span class="wa-switch" aria-hidden="true"></span>
        </label>`).join('')}
    </div>

    <div class="card">
      <h3 style="margin:0 0 6px;font-size:16px;font-weight:800;">Marka, Logo, Banner & Müşteri Sayfası Arka Planı</h3>
      <p class="muted small mb-2">Müşteri randevu ekranının logosunu, kapak fotoğrafını, arka plan temasını (Açık / Koyu Gece / Sıcak Krem / Özel Renk / Fotoğraf) ve vurgu rengini buradan değiştirin.</p>
      <div id="panel-branding-editor"></div>
    </div>

    <div class="card">
      <h3 style="margin:0 0 10px;font-size:16px;font-weight:800;">QR Kod & Dükkan Camı Posteri (Çevrimdışı Vektörel)</h3>
      <div class="qr-preview">
        <div style="background:#fff;padding:12px;border-radius:12px;border:1px solid var(--border);">${qrSvg}</div>
        <div class="small muted" style="word-break:break-all;text-align:center;">${escapeHtml(bookingUrl)}</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;">
          <button type="button" id="btn-copy-qr-link" class="btn btn-secondary btn-sm">${icon('copy', 14)} Instagram Bio Linkini Kopyala</button>
          <button type="button" id="btn-print-poster" class="btn btn-dark btn-sm">${icon('printer', 14)} Yazdırılabilir Cam Posteri Aç</button>
        </div>
      </div>
    </div>

    <div class="card">
      <h3 style="margin:0 0 6px;font-size:16px;font-weight:800;">Müşteri Bilgi Formu Alanları (Plaka, Adet, Ölçü vb.)</h3>
      <p class="muted small mb-2">Müşteriden randevu alırken hangi bilgilerin isteneceğini, sadece sayı mı/yazı mı/karışık mı olacağını, karakter sınırını ve içindeki örnek metni tamamen buradan düzenleyin.</p>
      <div id="panel-fields-editor"></div>
    </div>

    <div class="card">
      <h3 style="margin:0 0 12px;font-size:16px;font-weight:800;">Hizmetler ve Fiyatlar</h3>
      <div class="service-list mb-2">
        ${business.services.map((s, idx) => {
          const durText = formatServiceDuration(s);
          const priceText = formatServicePrice(s);
          const metaParts = [s.category, durText, priceText].filter(Boolean);
          return `
          <div class="service-item" style="cursor:default;">
            <div>
              <div class="service-name">${escapeHtml(s.name)}</div>
              <div class="service-meta tabular">${escapeHtml(metaParts.join(' · ') || 'Süre ve fiyat belirtilmedi')}</div>
            </div>
            <div style="display:flex;gap:6px;flex-shrink:0;">
              <button type="button" class="btn btn-secondary btn-sm" data-edit-service="${idx}">Düzenle</button>
              <button type="button" class="btn btn-danger btn-sm" data-del-service="${idx}">Sil</button>
            </div>
          </div>
        `;
        }).join('')}
      </div>
      <form id="add-service-form" style="border-top:1px solid var(--border);padding-top:14px;">
        <div class="form-row">
          <div class="form-group">
            <label>İşlem Adı</label>
            <input id="ns-name" class="input" required placeholder="Örn: Ahşap Kapı / Balans Ayarı" />
          </div>
          <div class="form-group">
            <label>Kategori (Opsiyonel)</label>
            <input id="ns-cat" class="input" placeholder="Örn: Oda, Giriş / Bakım" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Süre (Opsiyonel)</label>
            <div style="display:flex;gap:6px;">
              <input id="ns-dur" class="input" type="number" min="1" step="1" value="" placeholder="Örn: 3" style="flex:1;" />
              <select id="ns-dur-unit" class="select" style="width:115px;">
                <option value="min">Dakika</option>
                <option value="hour">Saat</option>
                <option value="day">Gün</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>Fiyat (TL) ve Birim / Adet (Opsiyonel)</label>
            <div style="display:flex;gap:6px;">
              <input id="ns-price" class="input" type="number" min="0" step="1" value="" placeholder="Boş kalabilir" style="flex:1;" />
              <input id="ns-unit" class="input" type="text" value="" placeholder="adet, m², takım..." style="flex:1;" />
            </div>
          </div>
        </div>
        <button type="submit" id="ns-submit" class="btn btn-dark btn-sm">${icon('plus', 14)} İşlem Ekle</button>
      </form>
    </div>

    <div class="card">
      <h3 style="margin:0 0 12px;font-size:16px;font-weight:800;">İşletme Bilgileri, Öğle Molası & Tampon Süre</h3>
      <form id="biz-settings-form">
        <div class="form-row">
          <div class="form-group">
            <label>İşletme Adı</label>
            <input id="bs-name" class="input" value="${escapeHtml(business.name)}" required />
          </div>
          <div class="form-group">
            <label>Telefon (WhatsApp)</label>
            <input id="bs-phone" class="input" value="${escapeHtml(business.phone || '')}" required />
          </div>
        </div>
        <div class="form-group">
          <label>Adres</label>
          <input id="bs-address" class="input" value="${escapeHtml(business.address || '')}" />
        </div>
        <div class="form-group">
          <label>İşyeri Konumu — Google / Yandex / Apple Yol Tarifi</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input id="bs-location" class="input" style="flex:1;min-width:210px;" value="${business.location?.lat && business.location?.lng ? `${business.location.lat}, ${business.location.lng}` : ''}" placeholder="41.0734, 28.2468 veya Google Maps linki yapıştır" />
            <button type="button" id="bs-gps-btn" class="btn btn-secondary btn-sm">${icon('mapPin', 14)} Şu Anki Konumu Al (GPS)</button>
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Açılış Saati</label>
            <input id="bs-start" class="input" type="time" value="${business.workHours.start}" />
          </div>
          <div class="form-group">
            <label>Kapanış Saati</label>
            <input id="bs-end" class="input" type="time" value="${business.workHours.end}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Öğle Molası Başlangıç</label>
            <input id="bs-bstart" class="input" type="time" value="${business.workHours.breakStart || ''}" />
          </div>
          <div class="form-group">
            <label>Öğle Molası Bitiş</label>
            <input id="bs-bend" class="input" type="time" value="${business.workHours.breakEnd || ''}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>İşlem Arası Mola / Hazırlık (dk)</label>
            <input id="bs-buffer" class="input" type="number" min="0" max="60" step="5" value="${Number(business.workHours.bufferMinutes) || 0}" />
          </div>
          <div class="form-group">
            <label>Yeni Esnaf PIN (değiştirmek için yaz)</label>
            <input id="bs-pin" class="input" value="" placeholder="Aynı kalsın" autocomplete="off" />
          </div>
        </div>
        <div class="form-group">
          <label>Kapalı Günler</label>
          <div class="chip-row">
            ${DAY_NAMES_SHORT.map((dn, idx) => `
              <label class="choice-chip ${closedDays.includes(idx) ? 'selected' : ''}" style="display:inline-flex;align-items:center;gap:5px;">
                <input type="checkbox" class="closed-day-cb" value="${idx}" ${closedDays.includes(idx) ? 'checked' : ''} style="display:none;" />
                ${dn}
              </label>
            `).join('')}
          </div>
        </div>
        <div class="form-group">
          <label>Anlık Telefon Push Bildirim Kanalı (Ücretsiz ntfy.sh — Opsiyonel)</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input id="bs-notify-topic" class="input" style="flex:1;min-width:200px;" value="" placeholder="Yükleniyor..." disabled />
            <button type="button" id="bs-test-notify" class="btn btn-secondary btn-sm">${icon('zap', 14)} Test Bildirimi At</button>
          </div>
          <div class="muted small mt-1">Esnaf telefonuna ücretsiz <strong>ntfy</strong> uygulamasını indirip bu kanal adına abone olursa, yeni randevuda bildirim gelir. Kanal adını kimseyle paylaşmayın; boş bırakıp <strong>Test Bildirimi At</strong> derseniz tahmin edilemeyen bir ad üretilir.</div>
        </div>
        <div class="form-group">
          <label>Usta / Personeller (Virgülle ayırın)</label>
          <input id="bs-staff" class="input" value="${escapeHtml((business.staff || []).join(', '))}" />
        </div>
        <div class="form-group">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
            <input id="bs-show-prices" type="checkbox" ${business.showPrices !== false ? 'checked' : ''} />
            Müşteri ekranında fiyatları göster
          </label>
        </div>
        <button type="submit" class="btn btn-dark">Ayarları Kaydet</button>
      </form>
    </div>
  `;

  // Düğme basıldığı anda kaydedilir; açık formdaki yazılar silinmesin diye panel yeniden çizilmez
  const waInputs = [...container.querySelectorAll('[data-wa-step]')];
  waInputs.forEach(input => input.addEventListener('change', async () => {
    const waSteps = Object.fromEntries(waInputs.map(x => [x.dataset.waStep, x.checked]));
    waInputs.forEach(x => { x.disabled = true; });
    try {
      await saveBusinessSecure(activePin, { ...business, waSteps });
      business.waSteps = waSteps;
      showToast(`${WA_STEPS.find(s => s.key === input.dataset.waStep).label}: WhatsApp ${input.checked ? 'açık' : 'kapalı'}`);
    } catch (err) {
      input.checked = !input.checked;
      showToast(err.message || 'Kaydedilemedi', 'error');
    } finally {
      waInputs.forEach(x => { x.disabled = false; });
    }
  }));

  const hasStyle = renderStyleEditor(document.getElementById('panel-style-editor'), business, async patch => {
    await saveBusinessSecure(activePin, { ...business, ...patch });
    showToast('Kaydedildi, müşteri sayfasında geçerli.');
  });
  document.getElementById('style-card').hidden = !hasStyle;

  renderBrandingEditor(document.getElementById('panel-branding-editor'), getBranding(business, sector), {
    music: hasFeature(business, 'music'),
    saveLabel: 'Görünüm ve Markayı Kaydet',
    onSave: async (newBranding) => {
      business.branding = newBranding;
      try {
        await saveBusinessSecure(activePin, business);
        await refreshBusinesses();
        showToast('Görünüm ve arka plan kaydedildi!');
        renderPanel(business.slug);
      } catch (err) {
        showToast(err.message || 'Kaydedilemedi', 'error');
      }
    }
  });

  renderCustomFieldsEditor(document.getElementById('panel-fields-editor'), getBusinessFields(business, sector), {
    saveLabel: 'Müşteri Bilgi Formunu Kaydet',
    onSave: async (updatedFields) => {
      business.customFields = updatedFields;
      try {
        await saveBusinessSecure(activePin, business);
        await refreshBusinesses();
        showToast('Müşteri bilgi formu güncellendi!');
        renderPanel(business.slug);
      } catch (err) {
        showToast(err.message || 'Kaydedilemedi', 'error');
      }
    }
  });

  container.querySelectorAll('.closed-day-cb').forEach(cb => {
    cb.addEventListener('change', () => {
      cb.parentElement.classList.toggle('selected', cb.checked);
    });
  });

  document.getElementById('btn-copy-qr-link').addEventListener('click', () => copyText(bookingUrl, 'Link kopyalandı!'));
  document.getElementById('btn-print-poster').addEventListener('click', () => openPrintablePoster(business, bookingUrl, sector));

  container.querySelectorAll('[data-del-service]').forEach(btn => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.delService);
      if (!confirm(`"${business.services[idx].name}" silinsin mi?`)) return;
      saveBusinessChange(business, activePin, { services: business.services.filter((_, i) => i !== idx) }, 'İşlem silindi');
    });
  });

  let editingIdx = null;
  container.querySelectorAll('[data-edit-service]').forEach(btn => {
    btn.addEventListener('click', () => {
      editingIdx = Number(btn.dataset.editService);
      const srv = business.services[editingIdx];
      const set = (id, value) => { document.getElementById(id).value = value ?? ''; };
      set('ns-name', srv.name);
      set('ns-cat', srv.category);
      set('ns-dur', srv.durationValue ?? srv.duration);
      set('ns-dur-unit', srv.durationUnit || 'min');
      set('ns-price', srv.price);
      set('ns-unit', srv.priceUnit);
      document.getElementById('ns-submit').textContent = 'Değişikliği Kaydet';
      document.getElementById('ns-name').focus();
    });
  });

  document.getElementById('add-service-form').addEventListener('submit', e => {
    e.preventDefault();
    const durRaw = document.getElementById('ns-dur').value.trim();
    const priceRaw = document.getElementById('ns-price').value.trim();
    const srv = {
      id: editingIdx === null ? 'srv-' + Date.now().toString(36) : business.services[editingIdx].id,
      name: document.getElementById('ns-name').value.trim(),
      category: document.getElementById('ns-cat').value.trim(),
      durationValue: durRaw === '' ? '' : Number(durRaw),
      durationUnit: document.getElementById('ns-dur-unit').value,
      price: priceRaw === '' ? '' : Number(priceRaw),
      priceUnit: document.getElementById('ns-unit').value.trim()
    };
    srv.duration = serviceSlotMinutes(srv);
    const services = editingIdx === null ? [...business.services, srv] : business.services.map((s, i) => (i === editingIdx ? srv : s));
    saveBusinessChange(business, activePin, { services }, editingIdx === null ? 'Yeni işlem eklendi' : 'İşlem güncellendi');
  });

  const bsGpsBtn = document.getElementById('bs-gps-btn');
  if (bsGpsBtn) {
    bsGpsBtn.addEventListener('click', async () => {
      bsGpsBtn.disabled = true;
      bsGpsBtn.textContent = 'Konum alınıyor...';
      try {
        const coords = await requestBrowserGPS();
        document.getElementById('bs-location').value = `${coords.lat}, ${coords.lng}`;
        showToast('GPS konumu alındı! Kaydetmeyi unutma.');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        bsGpsBtn.disabled = false;
        bsGpsBtn.innerHTML = `${icon('mapPin', 14)} Şu Anki Konumu Al (GPS)`;
      }
    });
  }

  const topicInput = document.getElementById('bs-notify-topic');
  loadPanelPrivate(business, activePin).then(info => {
    topicInput.value = info.notifyTopic;
    topicInput.placeholder = 'Kapalı';
    topicInput.disabled = Boolean(info.outdated);
    if (info.outdated) topicInput.placeholder = 'Önce veritabanı güncellemesi gerekiyor';
  }).catch(() => { topicInput.placeholder = 'Yüklenemedi'; });

  const bsTestNotifyBtn = document.getElementById('bs-test-notify');
  if (bsTestNotifyBtn) {
    bsTestNotifyBtn.addEventListener('click', async () => {
      const topicEl = document.getElementById('bs-notify-topic');
      if (topicEl.disabled) return showToast('Bildirim kanalı şu anda kullanılamıyor.', 'error');
      let topic = topicEl.value.trim();
      if (!topic) {
        topic = generateDefaultNotifyTopic(business.slug);
        topicEl.value = topic;
      }
      const ok = await sendNtfyPush(topic, `Test Bildirimi - ${business.name}`, 'RandevuPro anlik bildirim baglantisi basarili!');
      showToast(ok ? `Test bildirimi gönderildi! (Kanal: ${topic})` : 'Bildirim gönderilemedi', ok ? 'success' : 'error');
    });
  }

  document.getElementById('biz-settings-form').addEventListener('submit', async e => {
    e.preventDefault();
    const val = id => document.getElementById(id).value.trim();
    const newPin = val('bs-pin');
    if (newPin && newPin.length < 4) return showToast('PIN en az 4 karakter olmalı.', 'error');
    if (val('bs-end') <= val('bs-start')) return showToast('Kapanış saati açılıştan sonra olmalı.', 'error');
    if (Boolean(val('bs-bstart')) !== Boolean(val('bs-bend'))) return showToast('Molanın başlangıç ve bitişini birlikte girin.', 'error');
    const parsedLoc = parseCoords(val('bs-location'));
    const changes = {
      name: val('bs-name'),
      phone: val('bs-phone'),
      address: val('bs-address'),
      location: parsedLoc || null,
      workHours: {
        ...business.workHours,
        start: val('bs-start'),
        end: val('bs-end'),
        breakStart: val('bs-bstart'),
        breakEnd: val('bs-bend'),
        bufferMinutes: Number(val('bs-buffer')) || 0,
        closedDays: Array.from(container.querySelectorAll('.closed-day-cb:checked')).map(cb => Number(cb.value))
      },
      staff: val('bs-staff').split(',').map(s => s.trim()).filter(Boolean),
      showPrices: document.getElementById('bs-show-prices').checked
    };
    if (parsedLoc) changes.mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${parsedLoc.lat},${parsedLoc.lng}`;
    if (!topicInput.disabled) changes.notifyTopic = topicInput.value.trim(); // yüklenemediyse sunucudaki korunur
    if (newPin) changes.pin = newPin;
    try {
      await saveBusinessSecure(activePin, { ...business, ...changes });
      if (newPin) {
        state.panelPins.set(business.id, newPin);
        sessionStorage.setItem(`randevupro_panel_${business.id}`, newPin);
      }
      await refreshBusinesses();
      showToast('İşletme ayarları kaydedildi!');
      renderPanel(business.slug);
    } catch (err) {
      showToast(err.message || 'Kaydedilemedi', 'error');
    }
  });
}

// ==========================================
// 4. SÜPER ADMİN PANELİ (#/admin)
// ==========================================
function renderAdmin() {
  if (!state.adminPinSession) {
    appEl.innerHTML = `
      <header class="topbar">
        <div class="topbar-inner">
          <a href="#/" class="logo-mark"><span class="logo-badge">${icon('calendar', 16)}</span><span>RandevuPro</span></a>
          <a href="#/" class="btn btn-secondary btn-sm">${icon('arrowLeft', 14)} Ana Sayfa</a>
        </div>
      </header>
      <main class="container-narrow">
        <div class="card pin-card">
          <div class="bento-icon" style="margin:0 auto 14px;width:48px;height:48px;">${icon('shield', 22)}</div>
          <h2 style="margin:0 0 6px;letter-spacing:-0.02em;">Süper Admin Girişi</h2>
          <p class="muted small mb-2">
            Yeni dükkan açmak ve sistemi yönetmek için PIN girin.
            ${state.mode === 'local' ? `<br/>Varsayılan PIN: <strong style="color:var(--text);">${escapeHtml(getAdminPin())}</strong>` : ''}
          </p>
          <form id="admin-pin-form">
            <input id="admin-pin-input" class="input tabular" type="password" inputmode="numeric" placeholder="Yönetici PIN" style="text-align:center;font-size:20px;letter-spacing:0.3em;margin-bottom:12px;" autofocus />
            <button type="submit" class="btn btn-dark btn-lg btn-block">Giriş Yap</button>
          </form>
        </div>
      </main>
    `;
    document.getElementById('admin-pin-form').addEventListener('submit', async e => {
      e.preventDefault();
      const val = document.getElementById('admin-pin-input').value.trim();
      const btn = e.target.querySelector('button');
      btn.disabled = true;
      try {
        await verifyAdminPin(val, state.businesses);
        state.adminPinSession = val;
        if (parseRoute().view === 'admin') renderAdmin();
      } catch (err) {
        showToast(isPinError(err) ? err.message : 'PIN doğrulanamadı, bağlantınızı kontrol edin.', 'error');
        btn.disabled = false;
      }
    });
    return;
  }

  const cloudCfg = getCloudConfig();
  const activeCount = state.businesses.filter(b => b.active !== false).length;

  appEl.innerHTML = `
    <header class="topbar">
      <div class="topbar-inner">
        <a href="#/" class="logo-mark"><span class="logo-badge">${icon('shield', 16)}</span><span>Süper Admin</span></a>
        <a href="#/" class="btn btn-secondary btn-sm">${icon('arrowLeft', 14)} Vitrine Dön</a>
      </div>
    </header>

    <main class="container" style="padding-bottom:48px;">
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">Kayıtlı Dükkan</div>
          <div class="stat-value">${state.businesses.length}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Aktif Dükkan</div>
          <div class="stat-value" style="color:#059669;">${activeCount}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Veri Modu</div>
          <div class="stat-value" style="font-size:17px;margin-top:8px;">${isCloudEnabled() ? 'Canlı' : 'Yerel Demo'}</div>
        </div>
      </div>

      <div class="tabs">
        <button class="tab-btn ${state.adminTab === 'businesses' ? 'active' : ''}" data-atab="businesses">${icon('store', 15)} Dükkanlar (${state.businesses.length})</button>
        <button class="tab-btn ${state.adminTab === 'create' ? 'active' : ''}" data-atab="create">${icon('plus', 15)} Yeni Dükkan Aç</button>
        <button class="tab-btn ${state.adminTab === 'cloud' ? 'active' : ''}" data-atab="cloud">${icon('cloud', 15)} Ücretsiz Bulut & Yedek</button>
      </div>

      <div id="admin-content"></div>
    </main>
  `;

  appEl.querySelectorAll('[data-atab]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.adminTab = btn.dataset.atab;
      renderAdmin();
    });
  });

  const content = document.getElementById('admin-content');

  if (state.adminTab === 'businesses') {
    const editingBiz = state.adminEditingBizId
      ? state.businesses.find(x => x.id === state.adminEditingBizId)
      : null;

    if (editingBiz) {
      renderFullBusinessEditor(content, {
        initialBusiness: editingBiz,
        existingSlugs: state.businesses.map(x => x.slug),
        onCancel: () => {
          state.adminEditingBizId = null;
          renderAdmin();
        },
        onSave: async (updatedBiz) => {
          try {
            await saveBusinessSecure(state.adminPinSession, updatedBiz);
            await refreshBusinesses();
            showToast(`${updatedBiz.name} güncellendi!`);
            state.adminEditingBizId = null;
            renderAdmin();
          } catch (err) {
            showToast(err.message || 'Kaydedilemedi', 'error');
          }
        }
      });
      return;
    }

    const syncWarning = `
      <div class="card mb-2" style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:${isCloudEnabled() ? '#ecfdf5' : '#fffbeb'};border-color:${isCloudEnabled() ? '#a7f3d0' : '#fde68a'};color:${isCloudEnabled() ? '#065f46' : '#92400e'};font-size:13px;">
        <div>
          ${isCloudEnabled()
            ? '<strong>Canlı Bulut Aktif:</strong> Tüm değişiklikler anında tüm cihazlarda eşitlenir.'
            : '<strong>Yerel Mod:</strong> Değişiklikler yalnız bu tarayıcıda saklanır. Tüm cihazlarda eşitlenmesi için Bulut sekmesinden Supabase bağla.'}
        </div>
        <button type="button" id="btn-restore-two-samples" class="btn btn-dark btn-sm">${icon('plus', 14)} Örnek 2 İşletmeyi Geri Yükle</button>
      </div>
    `;

    content.innerHTML = syncWarning + (state.businesses.length === 0
      ? `<div class="card empty-state">Henüz işletme yok. <strong>Yeni Dükkan Aç</strong> sekmesinden sıfırdan ekleyebilirsin.</div>`
      : state.businesses.map(b => {
      const sec = SECTORS[b.sector] || SECTORS.berber;
      const br = getBranding(b, sec);
      const bUrl = getBookingUrl(b.slug);
      const pUrl = getPanelUrl(b.slug);
      return `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
            <div style="display:flex;align-items:flex-start;gap:12px;">
              <div class="biz-icon-box" style="background:${sec.bgTint};color:${br.accentColor};">
                ${br.logo ? `<img src="${escapeHtml(br.logo)}" alt="Logo" />` : sectorIcon(b.sector, 20)}
              </div>
              <div>
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  <strong style="font-size:16px;">${escapeHtml(b.name)}</strong>
                  <span class="status-badge" style="background:${b.active !== false ? '#ecfdf5' : '#fef2f2'};color:${b.active !== false ? '#047857' : '#b91c1c'};">
                    ${b.active !== false ? 'Aktif' : 'Pasif'}
                  </span>
                </div>
                <div class="muted small mt-1">${escapeHtml(getSectorTitle(b, sec))} · ${b.services.length} işlem · ${escapeHtml(b.phone || '-')}</div>
              </div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              <a href="#/b/${encodeURIComponent(b.slug)}" class="btn btn-dark btn-sm">Müşteri Sayfası</a>
              <button class="btn btn-secondary btn-sm" data-edit-brand="${b.id}">${icon('settings', 13)} Tam Düzenle</button>
              <a href="#/panel/${encodeURIComponent(b.slug)}" class="btn btn-secondary btn-sm">Esnaf Paneli</a>
              <button class="btn btn-secondary btn-sm" data-copy="${escapeHtml(bUrl)}">${icon('copy', 13)} Müşteri Linki</button>
              <button class="btn btn-secondary btn-sm" data-copy="${escapeHtml(pUrl)}">${icon('copy', 13)} Panel Linki</button>
              <button class="btn btn-secondary btn-sm" data-poster="${b.id}">${icon('printer', 13)} QR Poster</button>
              <button class="btn btn-secondary btn-sm" data-toggle-active="${b.id}">${b.active !== false ? 'Pasife Al' : 'Aktifleştir'}</button>
              <button class="btn btn-danger btn-sm" data-del-biz="${b.id}">Sil</button>
            </div>
          </div>
          <details class="feature-box">
            <summary>Özel site özellikleri</summary>
            <div data-features="${b.id}"></div>
          </details>
        </div>
      `;
    }).join(''));

    content.querySelectorAll('[data-features]').forEach(box => {
      const biz = state.businesses.find(x => x.id === box.dataset.features);
      renderFeatureSwitches(box, biz, async features => {
        await refreshBusinesses(); // esnaf bu arada ayar değiştirdiyse üstüne yazma
        const fresh = state.businesses.find(x => x.id === biz.id) || biz;
        await saveBusinessSecure(state.adminPinSession, { ...fresh, features });
        fresh.features = features;
        showToast(`${biz.name}: kaydedildi`);
      });
    });

    const restoreTwoBtn = content.querySelector('#btn-restore-two-samples');
    if (restoreTwoBtn) {
      restoreTwoBtn.addEventListener('click', async () => {
        if (!confirm('Bu iki örnek işletmenin ayarları ilk hâline döner. Devam edilsin mi?')) return;
        try {
          await restoreTwoSampleBusinesses(state.adminPinSession);
          await refreshBusinesses();
          showToast('Usta Eller Oto Servis ve Silivri Pro Detailing geri yüklendi!');
          renderAdmin();
        } catch (err) {
          showToast(err.message || 'Geri yüklenemedi', 'error');
        }
      });
    }

    content.querySelectorAll('[data-edit-brand]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.adminEditingBizId = btn.dataset.editBrand;
        renderAdmin();
      });
    });

    content.querySelectorAll('[data-copy]').forEach(btn => {
      btn.addEventListener('click', () => copyText(btn.dataset.copy, 'Link kopyalandı!'));
    });

    content.querySelectorAll('[data-poster]').forEach(btn => {
      btn.addEventListener('click', () => {
        const b = state.businesses.find(x => x.id === btn.dataset.poster);
        if (b) openPrintablePoster(b, getBookingUrl(b.slug), SECTORS[b.sector] || SECTORS.berber);
      });
    });

    content.querySelectorAll('[data-toggle-active]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const b = state.businesses.find(x => x.id === btn.dataset.toggleActive);
        if (!b) return;
        const active = b.active === false;
        try {
          await saveBusinessSecure(state.adminPinSession, { ...b, active });
          await refreshBusinesses();
          showToast(active ? 'İşletme aktifleştirildi' : 'İşletme pasife alındı');
          renderAdmin();
        } catch (err) {
          showToast(err.message || 'Yetkisiz işlem', 'error');
        }
      });
    });

    content.querySelectorAll('[data-del-biz]').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!confirm('Bu işletmeyi ve randevularını silmek istediğine emin misin?')) return;
        try {
          await deleteBusinessSecure(state.adminPinSession, btn.dataset.delBiz);
          await refreshBusinesses();
          showToast('İşletme silindi');
          renderAdmin();
        } catch (err) {
          showToast(err.message || 'Silinemedi', 'error');
        }
      });
    });
  } else if (state.adminTab === 'create') {
    renderFullBusinessEditor(content, {
      initialBusiness: null,
      existingSlugs: state.businesses.map(x => x.slug),
      onSave: async (newBiz) => {
        try {
          await saveBusinessSecure(state.adminPinSession, newBiz);
          await refreshBusinesses();
          state.adminTab = 'businesses';
          showToast(`${newBiz.name} oluşturuldu!`);
          renderAdmin();
        } catch (err) {
          showToast(err.message || 'Oluşturulamadı', 'error');
        }
      }
    });
  } else if (state.adminTab === 'cloud') {
    content.innerHTML = `
      <div class="card">
        <h3 style="margin:0 0 6px;font-size:16px;font-weight:800;">Ücretsiz Çoklu Cihaz Bulut Bağlantısı (Supabase v2 Güvenli RPC)</h3>
        <p class="muted small mb-2">
          Supabase'te <code>supabase-schema.sql</code> dosyasını çalıştırdıktan sonra URL ve Anon Key'i buraya gir. Müşteri verileri RLS ile korunur ve Postgres çifte randevuyu fiziksel olarak engeller.
        </p>
        <form id="cloud-form">
          <div class="form-group">
            <label>Supabase Project URL</label>
            <input id="sb-url" class="input" value="${escapeHtml(cloudCfg.supabaseUrl || '')}" placeholder="https://xxxxxxxx.supabase.co" />
          </div>
          <div class="form-group">
            <label>Supabase Anon Public Key</label>
            <input id="sb-key" class="input" value="${escapeHtml(cloudCfg.supabaseAnonKey || '')}" placeholder="eyJhbGciOiJIUzI1NiIs..." />
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="submit" class="btn btn-dark">${icon('cloud', 15)} Bulut Bağlantısını Kaydet</button>
            <button type="button" id="btn-toggle-mode" class="btn btn-secondary">${isCloudEnabled() ? 'Bu Cihazda Demo Moduna Geç' : 'Canlı Veriye Dön'}</button>
          </div>
        </form>
      </div>

      <div class="card">
        <h3 style="margin:0 0 10px;font-size:16px;font-weight:800;">Yönetici PIN & Yedekleme</h3>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" id="btn-export-json" class="btn btn-secondary">${icon('download', 15)} JSON Yedek İndir</button>
          ${isCloudEnabled() ? '' : '<button type="button" id="btn-reset-demo" class="btn btn-danger">Demo Verilerini Sıfırla</button>'}
        </div>
        <form id="change-admin-pin" class="mt-2" style="display:flex;gap:8px;max-width:360px;">
          <input id="new-admin-pin" class="input" type="password" autocomplete="new-password" placeholder="Yeni Yönetici PIN (en az 6 hane)" />
          <button type="submit" class="btn btn-dark btn-sm">Güncelle</button>
        </form>
      </div>
    `;

    document.getElementById('cloud-form').addEventListener('submit', async e => {
      e.preventDefault();
      saveCloudConfig(document.getElementById('sb-url').value, document.getElementById('sb-key').value);
      await refreshBusinesses();
      showToast(isCloudEnabled() ? 'Supabase bağlantısı kaydedildi!' : 'Yerel moda geçildi');
      renderAdmin();
    });

    document.getElementById('btn-toggle-mode').addEventListener('click', async () => {
      if (isCloudEnabled()) useLocalMode();
      else saveCloudConfig('', '');
      state.adminPinSession = null;
      state.panelPins.clear();
      await refreshBusinesses();
      showToast(isCloudEnabled() ? 'Canlı veriye dönüldü' : 'Bu cihaz demo modunda');
      renderAdmin();
    });

    document.getElementById('btn-export-json').addEventListener('click', async () => {
      try {
        const data = await exportBackupJSON(state.adminPinSession);
        showToast(`Yedek indirildi: ${data.businesses.length} işletme, ${data.appointments.length} randevu`);
      } catch (err) {
        showToast(err.message || 'Yedek alınamadı', 'error');
      }
    });
    document.getElementById('btn-reset-demo')?.addEventListener('click', async () => {
      if (!confirm('Tüm veriler Silivri demo verileriyle sıfırlansın mı?')) return;
      resetDemoData();
      await refreshBusinesses();
      showToast('Demo verileri sıfırlandı');
      renderAdmin();
    });

    document.getElementById('change-admin-pin').addEventListener('submit', async e => {
      e.preventDefault();
      const val = document.getElementById('new-admin-pin').value.trim();
      if (val.length < 6) return showToast('Yönetici PIN en az 6 karakter olmalı', 'error');
      try {
        await changeAdminPin(state.adminPinSession, val);
        state.adminPinSession = val;
        document.getElementById('new-admin-pin').value = '';
        showToast('Yönetici PIN güncellendi');
      } catch (err) {
        showToast(err.message || 'PIN değiştirilemedi', 'error');
      }
    });
  }
}

async function boot() {
  await refreshBusinesses();
  window.addEventListener('hashchange', async () => {
    await render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
  render();
}

boot();
