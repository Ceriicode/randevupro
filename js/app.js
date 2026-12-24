import { SECTORS } from './templates.js';
import {
  loadPublicBusinesses,
  loadBusySlots,
  loadPanelAppointments,
  loadAllLocalAppointments,
  createBooking,
  updateAppointmentStatus,
  saveBusinessSecure,
  deleteBusinessSecure,
  resetDemoData,
  exportBackupJSON,
  getCloudConfig,
  saveCloudConfig,
  isCloudEnabled,
  getAdminPin,
  setAdminPin
} from './store.js';
import {
  DAY_NAMES_SHORT,
  STATUS_META,
  escapeHtml,
  generateBookingCode,
  slugify,
  formatPrice,
  formatDuration,
  toISODate,
  formatTurkishDate,
  getNextDays,
  generateTimeSlots,
  buildCustomerBookingWhatsApp,
  buildReminderWhatsApp,
  buildWhatsAppUrl,
  downloadICS,
  showToast
} from './utils.js';
import { generateQrSvg, openPrintablePoster } from './qr.js';

const appEl = document.getElementById('app');

let state = {
  businesses: [],
  localAppointments: [],
  mode: 'local',
  // Oturum boyunca doğrulanan PIN'ler (businessId -> pin)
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
  adminTab: 'businesses'
};

function setTheme(color = '#0f172a', colorDark = '#020617', bgTint = '#f1f5f9') {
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

async function render() {
  const route = parseRoute();
  if (route.view === 'home') {
    setTheme();
    renderHome();
  } else if (route.view === 'booking') {
    await renderBooking(route.slug);
  } else if (route.view === 'panel') {
    await renderPanel(route.slug);
  } else if (route.view === 'admin') {
    setTheme();
    renderAdmin();
  }
}

// ==========================================
// 1. VİTRİN / DEMO SEÇİCİ (#/)
// ==========================================
function renderHome() {
  const activeBusinesses = state.businesses.filter(b => b.active !== false);
  const modeLabel = state.mode === 'cloud' ? '☁️ Bulut (RLS Güvenli)' : '💾 Yerel Demo Modu';

  appEl.innerHTML = `
    <header class="topbar">
      <div class="topbar-inner">
        <a href="#/" class="logo-mark">
          <span class="logo-badge">📅</span>
          <span>RandevuPro</span>
        </a>
        <div style="display:flex;align-items:center;gap:8px;">
          <span class="mode-pill ${state.mode === 'cloud' ? 'cloud' : ''}">${modeLabel}</span>
          <a href="#/admin" class="btn btn-primary btn-sm">⚙️ Yönetici</a>
        </div>
      </div>
    </header>

    <main class="container">
      <section class="hero">
        <span class="hero-badge">📍 Silivri & Çevresi · Çok Sektörlü Akıllı Randevu v2</span>
        <h1>Tek Sistem, 5 Farklı Sektör.<br/>2 Dakikada Yeni Dükkan Aç.</h1>
        <p>Oto sanayi, oto yıkama, berber, güzellik merkezi ve pilates/klinikler için sıfır maliyetli, çifte randevu korumalı, çevrimdışı vektörel QR ve WhatsApp destekli randevu sistemi.</p>
        <div class="hero-actions">
          <a href="#/b/usta-eller-oto" class="btn btn-white btn-lg">🔧 Oto Sanayi Demosunu Dene</a>
          <a href="#/admin" class="btn btn-ghost-white btn-lg">➕ Yeni Dükkan Oluştur</a>
        </div>
      </section>

      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;flex-wrap:wrap;gap:8px;">
        <h2 style="margin:0;font-size:19px;font-weight:800;">Canlı İşletme Demoları (${activeBusinesses.length})</h2>
        <span class="muted small">Esnaf paneli demo şifresi: <strong>1234</strong></span>
      </div>

      <div class="grid-cards">
        ${activeBusinesses.map(b => {
          const sec = SECTORS[b.sector] || SECTORS.berber;
          const aptCount = state.localAppointments.filter(a => a.businessId === b.id && a.status !== 'cancelled').length;
          return `
            <div class="card biz-card">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                  <span class="sector-pill" style="background:${sec.bgTint};color:${sec.color};">
                    ${sec.icon} ${escapeHtml(sec.name)}
                  </span>
                  ${state.mode === 'local' ? `<span class="muted small">${aptCount} randevu</span>` : `<span class="muted small">🛡️ Canlı</span>`}
                </div>
                <h3 class="biz-title">${escapeHtml(b.name)}</h3>
                <p class="biz-desc">${escapeHtml(b.tagline || '')}</p>
                <div class="biz-meta">
                  <span>📍 ${escapeHtml(b.address || '')}</span>
                  <span>🛠️ ${b.services.length} hazır işlem · ⏰ ${b.workHours.start}–${b.workHours.end}${b.workHours.breakStart ? ` (Mola ${b.workHours.breakStart}–${b.workHours.breakEnd})` : ''}</span>
                </div>
              </div>
              <div class="biz-actions">
                <a href="#/b/${encodeURIComponent(b.slug)}" class="btn btn-primary btn-sm" style="background:${sec.color};">📅 Müşteri Ekranı</a>
                <a href="#/panel/${encodeURIComponent(b.slug)}" class="btn btn-secondary btn-sm">🏪 Esnaf Paneli</a>
              </div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="card mt-2" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
        <div>
          <strong style="font-size:15px;">Sahada Satışa Hazır mısın?</strong>
          <p class="muted small" style="margin:4px 0 0;">Yönetici panelinden 2 dakikada gideceğin dükkanın adını ve sektörünü ekle, telefonundan kendi canlı randevu sayfasını ve çevrimdışı QR posterini göster.</p>
        </div>
        <a href="#/admin" class="btn btn-primary">Süper Admin'e Git →</a>
      </div>
    </main>
  `;
}

// ==========================================
// 2. MÜŞTERİ RANDEVU EKRANI (#/b/<slug>)
// ==========================================
async function renderBooking(slug, reloadBusy = true) {
  const business = state.businesses.find(b => b.slug === slug);
  if (!business) {
    setTheme();
    appEl.innerHTML = `
      <main class="container-narrow">
        <div class="card empty-state" style="margin-top:40px;">
          <h2>İşletme bulunamadı</h2>
          <p>Bu randevu linki geçersiz veya kaldırılmış olabilir.</p>
          <a href="#/" class="btn btn-primary mt-1">Ana Sayfaya Dön</a>
        </div>
      </main>`;
    return;
  }

  const sector = SECTORS[business.sector] || SECTORS.berber;
  setTheme(sector.color, sector.colorDark, sector.bgTint);

  if (business.active === false) {
    appEl.innerHTML = `
      <main class="container-narrow">
        <div class="card empty-state" style="margin-top:40px;">
          <h2>${escapeHtml(business.name)}</h2>
          <p>Online randevu sistemi geçici olarak pasif durumdadır. Lütfen telefonla ulaşın.</p>
          <p><strong>${escapeHtml(business.phone || '')}</strong></p>
        </div>
      </main>`;
    return;
  }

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
      confirmedApt: null
    };
    reloadBusy = true;
  }

  if (state.booking.confirmedApt) {
    renderBookingSuccess(business, sector, state.booking.confirmedApt);
    return;
  }

  if (reloadBusy) {
    state.booking.busySlots = await loadBusySlots(business.id, state.booking.selectedDate);
  }

  const selectedServices = business.services.filter(s => state.booking.selectedServiceIds.includes(s.id));
  const totalDuration = selectedServices.reduce((sum, s) => sum + (Number(s.duration) || 30), 0);
  const totalPrice = selectedServices.reduce((sum, s) => sum + (Number(s.price) || 0), 0);

  const days = getNextDays(14, business.workHours?.closedDays || []);
  const slots = generateTimeSlots(
    business,
    state.booking.selectedDate,
    state.booking.busySlots,
    state.booking.selectedStaff,
    totalDuration || 30
  );

  if (state.booking.selectedTime && !slots.some(s => s.time === state.booking.selectedTime && !s.disabled)) {
    state.booking.selectedTime = null;
  }

  appEl.innerHTML = `
    <div class="biz-hero">
      <div class="biz-hero-inner">
        <div class="biz-hero-top">
          <a href="#/" class="hero-chip">← Demolar</a>
          <a href="#/panel/${encodeURIComponent(business.slug)}" class="hero-chip">🏪 Esnaf Paneli</a>
        </div>
        <h1>${sector.icon} ${escapeHtml(business.name)}</h1>
        <p>${escapeHtml(business.tagline || '')}</p>
        <div class="biz-hero-chips">
          ${business.address ? `<a href="${escapeHtml(business.mapsUrl || '#')}" target="_blank" class="hero-chip">📍 ${escapeHtml(business.address)}</a>` : ''}
          ${business.phone ? `<a href="tel:${escapeHtml(business.phone)}" class="hero-chip">📞 ${escapeHtml(business.phone)}</a>` : ''}
          <span class="hero-chip">⏰ ${business.workHours.start} – ${business.workHours.end}</span>
        </div>
      </div>
    </div>

    <main class="container-narrow" style="padding-bottom: 40px;">
      <!-- ADIM 1: İŞLEM SEÇİMİ -->
      <section class="card">
        <h2 class="step-heading"><span class="step-num">1</span> Yapılacak İşlemi Seçin</h2>
        <p class="muted small mb-1">Birden fazla işlem seçebilirsiniz; süre ve tahmini tutar otomatik hesaplanır.</p>
        <div class="service-list">
          ${business.services.map(s => {
            const isSelected = state.booking.selectedServiceIds.includes(s.id);
            return `
              <div class="service-item ${isSelected ? 'selected' : ''}" data-service-id="${escapeHtml(s.id)}">
                <div style="display:flex;align-items:center;gap:12px;">
                  <div class="check-circle">${isSelected ? '✓' : ''}</div>
                  <div>
                    <div class="service-name">${escapeHtml(s.name)}</div>
                    <div class="service-meta">${s.category ? escapeHtml(s.category) + ' · ' : ''}⏱️ ${formatDuration(s.duration)}</div>
                  </div>
                </div>
                ${business.showPrices !== false ? `<div class="service-price">${formatPrice(s.price)}</div>` : ''}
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
          ${slots.length === 0 ? `<p class="muted small">Bu gün için uygun saat bulunmuyor.</p>` : slots.map(sl => `
            <button type="button" class="time-btn ${state.booking.selectedTime === sl.time ? 'selected' : ''}" data-time="${sl.time}" ${sl.disabled ? 'disabled' : ''} title="${sl.reason}">
              ${sl.time}
            </button>
          `).join('')}
        </div>
        ${business.workHours?.breakStart ? `<p class="muted small mt-1">Öğle molası: ${business.workHours.breakStart}–${business.workHours.breakEnd} arası kapalıdır.</p>` : ''}
      </section>

      <!-- ADIM 4: MÜŞTERİ & ARAÇ BİLGİLERİ -->
      <section class="card">
        <h2 class="step-heading"><span class="step-num">${business.staff?.length ? 4 : 3}</span> Bilgilerinizi Girin</h2>
        <form id="booking-form">
          <!-- Spam bot koruması (görünmez honeypot alanı) -->
          <input id="hp-website" type="text" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px;opacity:0;height:0;width:0;" />

          <div class="form-row">
            <div class="form-group">
              <label for="c-name">Ad Soyad *</label>
              <input id="c-name" class="input" type="text" required minlength="2" maxlength="80" placeholder="Örn: Ahmet Yılmaz" />
            </div>
            <div class="form-group">
              <label for="c-phone">Cep Telefonu *</label>
              <input id="c-phone" class="input" type="tel" required minlength="10" maxlength="20" placeholder="Örn: 0532 123 45 67" />
            </div>
          </div>

          ${(sector.customerExtraFields || []).map(f => `
            <div class="form-group">
              <label for="extra-${f.key}">${escapeHtml(f.label)} ${f.required ? '*' : ''}</label>
              <input
                id="extra-${f.key}"
                data-extra-key="${f.key}"
                class="input"
                type="text"
                maxlength="60"
                ${f.required ? 'required' : ''}
                placeholder="${escapeHtml(f.placeholder)}"
                ${f.uppercase ? 'style="text-transform:uppercase;font-weight:700;"' : ''}
              />
            </div>
          `).join('')}

          <div class="form-group">
            <label for="c-note">Ek Not / Şikayet (Opsiyonel)</label>
            <textarea id="c-note" class="textarea" rows="2" maxlength="300" placeholder="Varsa eklemek istediğiniz not..."></textarea>
          </div>

          <div class="sticky-bar">
            <div>
              <div style="font-size:12px;opacity:0.8;">
                ${selectedServices.length ? `${selectedServices.length} işlem · ${formatDuration(totalDuration)}` : 'İşlem seçilmedi'}
              </div>
              <div style="font-size:16px;font-weight:800;">
                ${business.showPrices !== false && totalPrice > 0 ? formatPrice(totalPrice) : (state.booking.selectedTime ? `${state.booking.selectedTime}` : 'Saat seçin')}
              </div>
            </div>
            <button type="submit" id="btn-submit-booking" class="btn btn-white btn-lg" ${(!selectedServices.length || !state.booking.selectedTime) ? 'disabled' : ''}>
              Randevuyu Onayla ✓
            </button>
          </div>
        </form>
      </section>
    </main>
  `;

  appEl.querySelectorAll('[data-service-id]').forEach(el => {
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

  const form = document.getElementById('booking-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    // Honeypot & spam hız sınırı
    if (document.getElementById('hp-website')?.value) return;
    if (Date.now() - state.lastBookingAt < 15000) {
      return showToast('Lütfen yeni bir randevu için birkaç saniye bekleyin.', 'error');
    }
    if (!selectedServices.length) return showToast('Lütfen en az bir işlem seçin.', 'error');
    if (!state.booking.selectedTime) return showToast('Lütfen uygun bir saat seçin.', 'error');

    const submitBtn = document.getElementById('btn-submit-booking');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Kaydediliyor...';

    const extra = {};
    (sector.customerExtraFields || []).forEach(f => {
      const inp = document.getElementById(`extra-${f.key}`);
      if (inp) {
        let val = inp.value.trim();
        if (f.uppercase) val = val.toUpperCase();
        extra[f.key] = val;
      }
    });

    const newApt = {
      id: 'apt-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 5),
      bookingCode: generateBookingCode(),
      businessId: business.id,
      customerName: document.getElementById('c-name').value.trim(),
      customerPhone: document.getElementById('c-phone').value.trim(),
      date: state.booking.selectedDate,
      time: state.booking.selectedTime,
      staff: state.booking.selectedStaff,
      services: selectedServices.map(s => ({ id: s.id, name: s.name, duration: s.duration, price: s.price })),
      totalDuration,
      totalPrice,
      extra,
      note: document.getElementById('c-note').value.trim(),
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    try {
      await createBooking(business, newApt);
      state.lastBookingAt = Date.now();
      state.localAppointments = await loadAllLocalAppointments();
      state.booking.confirmedApt = newApt;
      showToast('Randevunuz oluşturuldu!');
      renderBooking(slug, false);
    } catch (err) {
      showToast(err.message || 'Randevu kaydedilemedi', 'error');
      if (err.code === 'DOUBLE_BOOKING') {
        state.booking.selectedTime = null;
        await renderBooking(slug, true);
      } else {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Randevuyu Onayla ✓';
      }
    }
  });
}

function renderBookingSuccess(business, sector, apt) {
  const wpUrl = buildCustomerBookingWhatsApp(business, apt);
  appEl.innerHTML = `
    <div class="biz-hero">
      <div class="biz-hero-inner">
        <h1>${sector.icon} ${escapeHtml(business.name)}</h1>
        <p>${escapeHtml(business.address || '')}</p>
      </div>
    </div>

    <main class="container-narrow">
      <div class="card success-box">
        <div class="success-icon">✓</div>
        <h2 style="margin:0 0 6px;">Randevunuz Alındı!</h2>
        <div style="display:inline-block;background:var(--brand-tint);color:var(--brand);font-weight:800;font-size:15px;padding:6px 14px;border-radius:999px;margin:6px 0 10px;">
          🔖 Takip Kodu: ${escapeHtml(apt.bookingCode || '-')}
        </div>
        <p class="muted" style="margin:0;">Aşağıdaki butondan tek tıkla WhatsApp üzerinden işletmeye bildirebilirsiniz.</p>

        <div class="summary-table">
          <div class="summary-row"><span>Müşteri</span><span>${escapeHtml(apt.customerName)}</span></div>
          <div class="summary-row"><span>Tarih & Saat</span><span>${formatTurkishDate(apt.date)} · ${apt.time}</span></div>
          <div class="summary-row"><span>İşlemler</span><span>${escapeHtml(apt.services.map(s => s.name).join(', '))}</span></div>
          ${apt.staff ? `<div class="summary-row"><span>${escapeHtml(sector.staffLabel)}</span><span>${escapeHtml(apt.staff)}</span></div>` : ''}
          ${apt.extra?.plate ? `<div class="summary-row"><span>Plaka</span><span>${escapeHtml(apt.extra.plate)}</span></div>` : ''}
          ${apt.extra?.vehicle ? `<div class="summary-row"><span>Araç</span><span>${escapeHtml(apt.extra.vehicle)}</span></div>` : ''}
          ${business.showPrices !== false ? `<div class="summary-row"><span>Tahmini Tutar</span><span>${formatPrice(apt.totalPrice)} (${formatDuration(apt.totalDuration)})</span></div>` : ''}
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;">
          <a href="${wpUrl}" target="_blank" class="btn btn-whatsapp btn-lg btn-block">💬 WhatsApp'tan İşletmeye Gönder</a>
          <button type="button" id="btn-ics" class="btn btn-secondary btn-block">📅 Telefon Takvimine Ekle (.ics)</button>
          <button type="button" id="btn-new-booking" class="btn btn-outline btn-block">Yeni Randevu Oluştur</button>
        </div>
      </div>
    </main>
  `;

  document.getElementById('btn-ics').addEventListener('click', () => downloadICS(business, apt));
  document.getElementById('btn-new-booking').addEventListener('click', () => {
    state.booking.confirmedApt = null;
    state.booking.selectedServiceIds = [];
    state.booking.selectedTime = null;
    renderBooking(business.slug, true);
  });
}

// ==========================================
// 3. ESNAF YÖNETİM PANELİ (#/panel/<slug>)
// ==========================================
async function renderPanel(slug) {
  const business = state.businesses.find(b => b.slug === slug);
  if (!business) {
    setTheme();
    appEl.innerHTML = `<main class="container-narrow"><div class="card empty-state" style="margin-top:40px;"><h2>İşletme bulunamadı</h2><a href="#/" class="btn btn-primary">Ana Sayfa</a></div></main>`;
    return;
  }

  const sector = SECTORS[business.sector] || SECTORS.berber;
  setTheme(sector.color, sector.colorDark, sector.bgTint);

  const activePin = state.panelPins.get(business.id);
  if (!activePin) {
    appEl.innerHTML = `
      <header class="topbar">
        <div class="topbar-inner">
          <a href="#/" class="logo-mark"><span class="logo-badge">${sector.icon}</span><span>${escapeHtml(business.name)}</span></a>
          <a href="#/b/${encodeURIComponent(business.slug)}" class="btn btn-secondary btn-sm">Müşteri Ekranı</a>
        </div>
      </header>
      <main class="container-narrow">
        <div class="card pin-card">
          <div style="font-size:38px;margin-bottom:8px;">🔐</div>
          <h2 style="margin:0 0 6px;">Esnaf Paneli Girişi</h2>
          <p class="muted small mb-2">
            ${escapeHtml(business.name)} yönetim paneli için PIN kodunu girin.
            ${state.mode === 'local' ? `<br/>(Demo PIN: <strong>${escapeHtml(business.pin || '1234')}</strong>)` : ''}
          </p>
          <form id="panel-pin-form">
            <input id="pin-input" class="input" type="password" inputmode="numeric" placeholder="PIN kodu" style="text-align:center;font-size:20px;letter-spacing:0.3em;margin-bottom:12px;" autofocus />
            <button type="submit" class="btn btn-primary btn-lg btn-block">Giriş Yap</button>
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
        state.panelAppointments.set(business.id, apts);
        renderPanel(slug);
      } catch (err) {
        showToast(err.message || 'Hatalı PIN kodu', 'error');
      }
    });
    return;
  }

  // Güncel randevuları çek
  try {
    const freshApts = await loadPanelAppointments(business.id, activePin);
    state.panelAppointments.set(business.id, freshApts);
  } catch {}

  const bizApts = (state.panelAppointments.get(business.id) || [])
    .slice()
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));

  const today = toISODate(new Date());
  const todayCount = bizApts.filter(a => a.date === today && a.status !== 'cancelled').length;
  const pendingCount = bizApts.filter(a => a.status === 'pending').length;
  const noShowCount = bizApts.filter(a => a.status === 'no_show').length;
  const completedRevenue = bizApts
    .filter(a => a.status === 'completed')
    .reduce((sum, a) => sum + (Number(a.totalPrice) || 0), 0);

  appEl.innerHTML = `
    <header class="topbar">
      <div class="topbar-inner">
        <a href="#/" class="logo-mark">
          <span class="logo-badge">${sector.icon}</span>
          <span>${escapeHtml(business.name)}</span>
        </a>
        <div style="display:flex;gap:6px;">
          <a href="#/b/${encodeURIComponent(business.slug)}" class="btn btn-outline btn-sm">Müşteri Linki</a>
          <button type="button" id="btn-copy-link" class="btn btn-primary btn-sm">📋 Link Kopyala</button>
        </div>
      </div>
    </header>

    <main class="container">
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
          <div class="stat-label">Gelmedi (No-Show)</div>
          <div class="stat-value" style="color:#b91c1c;">${noShowCount}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Tamamlanan Ciro</div>
          <div class="stat-value" style="color:#059669;">${formatPrice(completedRevenue)}</div>
        </div>
      </div>

      <div class="tabs">
        <button class="tab-btn ${state.panelTab === 'appointments' ? 'active' : ''}" data-ptab="appointments">📋 Randevular</button>
        <button class="tab-btn ${state.panelTab === 'quickadd' ? 'active' : ''}" data-ptab="quickadd">➕ Telefon Randevusu</button>
        <button class="tab-btn ${state.panelTab === 'history' ? 'active' : ''}" data-ptab="history">🔎 Müşteri / Plaka</button>
        <button class="tab-btn ${state.panelTab === 'settings' ? 'active' : ''}" data-ptab="settings">⚙️ Hizmetler & QR</button>
      </div>

      <div id="panel-content"></div>
    </main>
  `;

  document.getElementById('btn-copy-link').addEventListener('click', () => {
    copyText(getBookingUrl(business.slug), 'Müşteri randevu linki kopyalandı!');
  });

  appEl.querySelectorAll('[data-ptab]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.panelTab = btn.dataset.ptab;
      renderPanel(slug);
    });
  });

  const contentEl = document.getElementById('panel-content');
  if (state.panelTab === 'appointments') renderPanelAppointments(contentEl, business, sector, bizApts, activePin);
  else if (state.panelTab === 'quickadd') renderPanelQuickAdd(contentEl, business, sector);
  else if (state.panelTab === 'history') renderPanelHistory(contentEl, business, sector, bizApts);
  else if (state.panelTab === 'settings') renderPanelSettings(contentEl, business, sector, activePin);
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

    ${filtered.length === 0 ? `<div class="card empty-state">Bu filtrede randevu yok.</div>` : filtered.map(a => {
      const st = STATUS_META[a.status] || STATUS_META.pending;
      const reminderUrl = buildReminderWhatsApp(business, a);
      const readyUrl = buildWhatsAppUrl(a.customerPhone, sector.readyMessageTemplate(business, a));
      const priorNoShows = countNoShowsForCustomer(bizApts, a.customerPhone, a.extra?.plate);
      return `
        <div class="apt-card">
          <div class="apt-top">
            <div>
              <span class="apt-time-badge">📅 ${formatTurkishDate(a.date)} · ⏰ ${a.time}</span>
              ${a.bookingCode ? `<span class="muted small" style="margin-left:6px;font-weight:700;">${escapeHtml(a.bookingCode)}</span>` : ''}
              <div style="font-weight:800;font-size:16px;margin-top:6px;">
                ${escapeHtml(a.customerName)}
                <a href="tel:${escapeHtml(a.customerPhone)}" class="muted small" style="font-weight:600;margin-left:6px;">📞 ${escapeHtml(a.customerPhone)}</a>
              </div>
              ${priorNoShows > 0 ? `<div class="small" style="color:#b91c1c;font-weight:700;margin-top:2px;">⚠️ Bu müşteri daha önce ${priorNoShows} kez randevuya gelmedi</div>` : ''}
            </div>
            <span class="status-badge" style="background:${st.bg};color:${st.color};">${st.label}</span>
          </div>

          <div style="font-size:14px;margin-bottom:4px;">
            <strong>İşlemler:</strong> ${escapeHtml(a.services.map(s => s.name).join(', '))}
            <span class="muted small">(${formatDuration(a.totalDuration)} · ${formatPrice(a.totalPrice)})</span>
          </div>
          ${a.staff ? `<div class="muted small">${escapeHtml(sector.staffLabel)}: <strong>${escapeHtml(a.staff)}</strong></div>` : ''}

          ${(a.extra?.plate || a.extra?.vehicle || a.extra?.km || a.extra?.visitType) ? `
            <div class="apt-extra-box">
              ${a.extra.plate ? `<span class="plate-badge">${escapeHtml(a.extra.plate)}</span>` : ''}
              ${a.extra.vehicle ? `<span>🚗 <strong>${escapeHtml(a.extra.vehicle)}</strong></span>` : ''}
              ${a.extra.km ? `<span>🛣️ ${escapeHtml(a.extra.km)}</span>` : ''}
              ${a.extra.visitType ? `<span>📌 ${escapeHtml(a.extra.visitType)}</span>` : ''}
            </div>
          ` : ''}

          ${a.note ? `<div class="small" style="background:#fffbeb;padding:7px 10px;border-radius:8px;margin-top:6px;">📝 ${escapeHtml(a.note)}</div>` : ''}

          <div class="apt-actions">
            ${a.status === 'pending' ? `<button class="btn btn-primary btn-sm" data-status="${a.id}:confirmed">✓ Onayla</button>` : ''}
            ${(a.status === 'pending' || a.status === 'confirmed') ? `<button class="btn btn-secondary btn-sm" data-status="${a.id}:in_progress">🔧 İşleme Al</button>` : ''}
            ${a.status !== 'completed' && a.status !== 'cancelled' ? `<button class="btn btn-secondary btn-sm" data-status="${a.id}:completed">✅ Tamamlandı</button>` : ''}
            <a href="${reminderUrl}" target="_blank" class="btn btn-whatsapp btn-sm">💬 Hatırlat</a>
            <a href="${readyUrl}" target="_blank" class="btn btn-outline btn-sm">🚀 ${escapeHtml(sector.readyMessageLabel)}</a>
            ${a.status !== 'no_show' && a.status !== 'completed' && a.status !== 'cancelled' ? `<button class="btn btn-danger btn-sm" data-status="${a.id}:no_show">🚫 Gelmedi</button>` : ''}
            ${a.status !== 'cancelled' ? `<button class="btn btn-danger btn-sm" data-status="${a.id}:cancelled">İptal</button>` : ''}
          </div>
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

  container.querySelectorAll('[data-status]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const [id, newStatus] = btn.dataset.status.split(':');
      try {
        await updateAppointmentStatus(business.id, activePin, id, newStatus);
        showToast(`Durum güncellendi: ${STATUS_META[newStatus].label}`);
        renderPanel(business.slug);
      } catch (err) {
        showToast(err.message || 'Güncellenemedi', 'error');
      }
    });
  });
}

function renderPanelQuickAdd(container, business, sector) {
  const today = toISODate(new Date());
  container.innerHTML = `
    <div class="card">
      <h3 style="margin:0 0 12px;">Telefonla Gelen Randevuyu Hızlı Ekle</h3>
      <form id="quick-add-form">
        <div class="form-row">
          <div class="form-group">
            <label>Müşteri Ad Soyad *</label>
            <input id="qa-name" class="input" required placeholder="Örn: Mustafa Kaya" />
          </div>
          <div class="form-group">
            <label>Telefon *</label>
            <input id="qa-phone" class="input" required placeholder="05XX XXX XX XX" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Tarih *</label>
            <input id="qa-date" class="input" type="date" required value="${today}" />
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
              ${business.services.map(s => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} (${formatPrice(s.price)})</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label>${escapeHtml(sector.staffLabel)}</label>
            <select id="qa-staff" class="select">
              ${(business.staff || ['Fark Etmez']).map(st => `<option value="${escapeHtml(st)}">${escapeHtml(st)}</option>`).join('')}
            </select>
          </div>
        </div>
        ${(sector.customerExtraFields || []).map(f => `
          <div class="form-group">
            <label>${escapeHtml(f.label)}</label>
            <input id="qa-extra-${f.key}" class="input" placeholder="${escapeHtml(f.placeholder)}" ${f.uppercase ? 'style="text-transform:uppercase;"' : ''} />
          </div>
        `).join('')}
        <div class="form-group">
          <label>Not</label>
          <input id="qa-note" class="input" placeholder="Opsiyonel not..." />
        </div>
        <button type="submit" class="btn btn-primary btn-lg">Randevuyu Kaydet</button>
      </form>
    </div>
  `;

  document.getElementById('quick-add-form').addEventListener('submit', async e => {
    e.preventDefault();
    const srv = business.services.find(s => s.id === document.getElementById('qa-service').value) || business.services[0];
    const extra = {};
    (sector.customerExtraFields || []).forEach(f => {
      const el = document.getElementById(`qa-extra-${f.key}`);
      if (el) extra[f.key] = f.uppercase ? el.value.trim().toUpperCase() : el.value.trim();
    });

    const newApt = {
      id: 'apt-' + Date.now().toString(36),
      bookingCode: generateBookingCode(),
      businessId: business.id,
      customerName: document.getElementById('qa-name').value.trim(),
      customerPhone: document.getElementById('qa-phone').value.trim(),
      date: document.getElementById('qa-date').value,
      time: document.getElementById('qa-time').value,
      staff: document.getElementById('qa-staff').value,
      services: [srv],
      totalDuration: Number(srv.duration) || 30,
      totalPrice: Number(srv.price) || 0,
      extra,
      note: document.getElementById('qa-note').value.trim(),
      status: 'confirmed',
      createdAt: new Date().toISOString()
    };

    try {
      await createBooking(business, newApt);
      state.panelTab = 'appointments';
      state.panelFilter = 'all';
      showToast('Randevu eklendi!');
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
                <span class="muted small">${formatTurkishDate(a.date)} · ${a.time}</span>
              </div>
            </div>
            ${a.extra?.plate ? `<div class="mt-1"><span class="plate-badge">${escapeHtml(a.extra.plate)}</span> <span class="small muted">${escapeHtml(a.extra.vehicle || '')} ${a.extra.km ? '· ' + escapeHtml(a.extra.km) : ''}</span></div>` : ''}
            <div class="small mt-1">🛠️ ${escapeHtml(a.services.map(s => s.name).join(', '))} — <strong>${formatPrice(a.totalPrice)}</strong></div>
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

function renderPanelSettings(container, business, sector, activePin) {
  const bookingUrl = getBookingUrl(business.slug);
  const qrSvg = generateQrSvg(bookingUrl, 200, '#0f172a');
  const closedDays = business.workHours?.closedDays || [];

  container.innerHTML = `
    <div class="card">
      <h3 style="margin:0 0 10px;">QR Kod & Dükkan Camı Posteri (%100 Çevrimdışı Vektörel)</h3>
      <div class="qr-preview">
        <div style="background:#fff;padding:10px;border-radius:12px;border:1px solid var(--border);">${qrSvg}</div>
        <div class="small muted" style="word-break:break-all;text-align:center;">${escapeHtml(bookingUrl)}</div>
        <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;">
          <button type="button" id="btn-copy-qr-link" class="btn btn-secondary btn-sm">📋 Instagram Bio Linkini Kopyala</button>
          <button type="button" id="btn-print-poster" class="btn btn-primary btn-sm">🖨️ Yazdırılabilir Cam Posteri Aç</button>
        </div>
      </div>
    </div>

    <div class="card">
      <h3 style="margin:0 0 12px;">Hizmetler ve Fiyatlar</h3>
      <div class="service-list mb-2">
        ${business.services.map((s, idx) => `
          <div class="service-item" style="cursor:default;">
            <div>
              <div class="service-name">${escapeHtml(s.name)}</div>
              <div class="service-meta">⏱️ ${formatDuration(s.duration)} · 💰 ${formatPrice(s.price)}</div>
            </div>
            <button type="button" class="btn btn-danger btn-sm" data-del-service="${idx}">Sil</button>
          </div>
        `).join('')}
      </div>
      <form id="add-service-form" style="border-top:1px solid var(--border);padding-top:12px;">
        <div class="form-row">
          <div class="form-group">
            <label>Yeni İşlem Adı</label>
            <input id="ns-name" class="input" required placeholder="Örn: Balans Ayarı" />
          </div>
          <div class="form-group">
            <label>Kategori</label>
            <input id="ns-cat" class="input" placeholder="Örn: Bakım" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Süre (Dakika)</label>
            <input id="ns-dur" class="input" type="number" min="10" step="5" value="45" required />
          </div>
          <div class="form-group">
            <label>Fiyat (TL)</label>
            <input id="ns-price" class="input" type="number" min="0" step="50" value="500" required />
          </div>
        </div>
        <button type="submit" class="btn btn-primary btn-sm">➕ İşlem Ekle</button>
      </form>
    </div>

    <div class="card">
      <h3 style="margin:0 0 12px;">İşletme Bilgileri, Öğle Molası & Tampon Süre</h3>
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
            <label>Öğle Molası Başlangıç (Opsiyonel)</label>
            <input id="bs-bstart" class="input" type="time" value="${business.workHours.breakStart || ''}" />
          </div>
          <div class="form-group">
            <label>Öğle Molası Bitiş (Opsiyonel)</label>
            <input id="bs-bend" class="input" type="time" value="${business.workHours.breakEnd || ''}" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>İşlem Arası Mola / Hazırlık (dk)</label>
            <input id="bs-buffer" class="input" type="number" min="0" max="60" step="5" value="${Number(business.workHours.bufferMinutes) || 0}" />
          </div>
          <div class="form-group">
            <label>Esnaf Paneli PIN Kodu</label>
            <input id="bs-pin" class="input" value="${escapeHtml(business.pin || activePin)}" />
          </div>
        </div>
        <div class="form-group">
          <label>Kapalı Günler (Seçili günler randevuya kapanır)</label>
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
          <label>Usta / Personeller (Virgülle ayırın)</label>
          <input id="bs-staff" class="input" value="${escapeHtml((business.staff || []).join(', '))}" />
        </div>
        <div class="form-group">
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
            <input id="bs-show-prices" type="checkbox" ${business.showPrices !== false ? 'checked' : ''} />
            Müşteri ekranında fiyatları göster
          </label>
        </div>
        <button type="submit" class="btn btn-primary">Ayarları Kaydet</button>
      </form>
    </div>
  `;

  container.querySelectorAll('.closed-day-cb').forEach(cb => {
    cb.addEventListener('change', () => {
      cb.parentElement.classList.toggle('selected', cb.checked);
    });
  });

  document.getElementById('btn-copy-qr-link').addEventListener('click', () => copyText(bookingUrl, 'Link kopyalandı!'));
  document.getElementById('btn-print-poster').addEventListener('click', () => openPrintablePoster(business, bookingUrl, sector));

  container.querySelectorAll('[data-del-service]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const idx = Number(btn.dataset.delService);
      business.services.splice(idx, 1);
      await saveBusinessSecure(activePin, business);
      await refreshBusinesses();
      showToast('İşlem silindi');
      renderPanel(business.slug);
    });
  });

  document.getElementById('add-service-form').addEventListener('submit', async e => {
    e.preventDefault();
    business.services.push({
      id: 'srv-' + Date.now().toString(36),
      name: document.getElementById('ns-name').value.trim(),
      category: document.getElementById('ns-cat').value.trim() || 'Genel',
      duration: Number(document.getElementById('ns-dur').value) || 30,
      price: Number(document.getElementById('ns-price').value) || 0
    });
    await saveBusinessSecure(activePin, business);
    await refreshBusinesses();
    showToast('Yeni işlem eklendi!');
    renderPanel(business.slug);
  });

  document.getElementById('biz-settings-form').addEventListener('submit', async e => {
    e.preventDefault();
    business.name = document.getElementById('bs-name').value.trim();
    business.phone = document.getElementById('bs-phone').value.trim();
    business.address = document.getElementById('bs-address').value.trim();
    business.workHours.start = document.getElementById('bs-start').value;
    business.workHours.end = document.getElementById('bs-end').value;
    business.workHours.breakStart = document.getElementById('bs-bstart').value || '';
    business.workHours.breakEnd = document.getElementById('bs-bend').value || '';
    business.workHours.bufferMinutes = Number(document.getElementById('bs-buffer').value) || 0;
    business.workHours.closedDays = Array.from(container.querySelectorAll('.closed-day-cb:checked')).map(cb => Number(cb.value));
    business.staff = document.getElementById('bs-staff').value.split(',').map(s => s.trim()).filter(Boolean);
    const newPin = document.getElementById('bs-pin').value.trim() || '1234';
    business.pin = newPin;
    business.showPrices = document.getElementById('bs-show-prices').checked;

    try {
      await saveBusinessSecure(activePin, business);
      state.panelPins.set(business.id, newPin);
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
          <a href="#/" class="logo-mark"><span class="logo-badge">📅</span><span>RandevuPro</span></a>
          <a href="#/" class="btn btn-secondary btn-sm">← Ana Sayfa</a>
        </div>
      </header>
      <main class="container-narrow">
        <div class="card pin-card">
          <div style="font-size:38px;margin-bottom:8px;">👑</div>
          <h2 style="margin:0 0 6px;">Süper Admin Girişi</h2>
          <p class="muted small mb-2">
            Yeni dükkan açmak ve sistemi yönetmek için PIN girin.
            ${state.mode === 'local' ? `<br/>(Varsayılan PIN: <strong>${escapeHtml(getAdminPin())}</strong>)` : ''}
          </p>
          <form id="admin-pin-form">
            <input id="admin-pin-input" class="input" type="password" inputmode="numeric" placeholder="Yönetici PIN" style="text-align:center;font-size:20px;letter-spacing:0.3em;margin-bottom:12px;" autofocus />
            <button type="submit" class="btn btn-primary btn-lg btn-block">Giriş Yap</button>
          </form>
        </div>
      </main>
    `;
    document.getElementById('admin-pin-form').addEventListener('submit', e => {
      e.preventDefault();
      const val = document.getElementById('admin-pin-input').value.trim();
      if (state.mode === 'cloud' ? val.length >= 4 : val === getAdminPin()) {
        state.adminPinSession = val;
        renderAdmin();
      } else {
        showToast('Hatalı yönetici PIN kodu', 'error');
      }
    });
    return;
  }

  const cloudCfg = getCloudConfig();
  const activeCount = state.businesses.filter(b => b.active !== false).length;

  appEl.innerHTML = `
    <header class="topbar">
      <div class="topbar-inner">
        <a href="#/" class="logo-mark"><span class="logo-badge">👑</span><span>Süper Admin</span></a>
        <a href="#/" class="btn btn-secondary btn-sm">← Vitrine Dön</a>
      </div>
    </header>

    <main class="container">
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
          <div class="stat-label">Güvenlik</div>
          <div class="stat-value" style="font-size:17px;margin-top:8px;">${isCloudEnabled() ? '🛡️ RLS + GiST' : '💾 Yerel'}</div>
        </div>
      </div>

      <div class="tabs">
        <button class="tab-btn ${state.adminTab === 'businesses' ? 'active' : ''}" data-atab="businesses">🏪 Dükkanlar (${state.businesses.length})</button>
        <button class="tab-btn ${state.adminTab === 'create' ? 'active' : ''}" data-atab="create">➕ Yeni Dükkan Aç</button>
        <button class="tab-btn ${state.adminTab === 'cloud' ? 'active' : ''}" data-atab="cloud">☁️ Ücretsiz Bulut & Yedek</button>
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
    content.innerHTML = state.businesses.map(b => {
      const sec = SECTORS[b.sector] || SECTORS.berber;
      const bUrl = getBookingUrl(b.slug);
      const pUrl = getPanelUrl(b.slug);
      return `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap;">
            <div>
              <span class="sector-pill" style="background:${sec.bgTint};color:${sec.color};">${sec.icon} ${escapeHtml(sec.shortName)}</span>
              <span class="status-badge" style="margin-left:6px;background:${b.active !== false ? '#dcfce7' : '#fee2e2'};color:${b.active !== false ? '#15803d' : '#b91c1c'};">
                ${b.active !== false ? 'Aktif' : 'Pasif'}
              </span>
              <h3 style="margin:8px 0 2px;">${escapeHtml(b.name)}</h3>
              <div class="muted small">📍 ${escapeHtml(b.address || '-')} · 📞 ${escapeHtml(b.phone || '-')}</div>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              <a href="#/b/${encodeURIComponent(b.slug)}" class="btn btn-primary btn-sm" style="background:${sec.color};">Müşteri Sayfası</a>
              <a href="#/panel/${encodeURIComponent(b.slug)}" class="btn btn-secondary btn-sm">Esnaf Paneli</a>
              <button class="btn btn-secondary btn-sm" data-copy="${escapeHtml(bUrl)}">📋 Müşteri Linki</button>
              <button class="btn btn-secondary btn-sm" data-copy="${escapeHtml(pUrl)}">📋 Panel Linki</button>
              <button class="btn btn-secondary btn-sm" data-poster="${b.id}">🖨️ QR Poster</button>
              <button class="btn btn-outline btn-sm" data-toggle-active="${b.id}">${b.active !== false ? 'Pasife Al' : 'Aktifleştir'}</button>
              <button class="btn btn-danger btn-sm" data-del-biz="${b.id}">Sil</button>
            </div>
          </div>
        </div>
      `;
    }).join('');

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
        b.active = b.active === false ? true : false;
        try {
          await saveBusinessSecure(state.adminPinSession, b);
          await refreshBusinesses();
          showToast(b.active ? 'İşletme aktifleştirildi' : 'İşletme pasife alındı');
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
    content.innerHTML = `
      <div class="card">
        <h3 style="margin:0 0 6px;">2 Dakikada Yeni Dükkan Oluştur</h3>
        <p class="muted small mb-2">Sektörü seçtiğinde o sektöre özel hazır işlemler, öğle molası ve tampon süre otomatik eklenir.</p>
        <form id="create-biz-form">
          <div class="form-row">
            <div class="form-group">
              <label>Sektör Şablonu *</label>
              <select id="cb-sector" class="select">
                ${Object.values(SECTORS).map(s => `<option value="${s.id}">${s.icon} ${escapeHtml(s.name)}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label>Dükkan / İşletme Adı *</label>
              <input id="cb-name" class="input" required placeholder="Örn: Silivri Yıldız Oto Servis" />
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>WhatsApp Telefonu *</label>
              <input id="cb-phone" class="input" required placeholder="Örn: 0532 000 00 00" />
            </div>
            <div class="form-group">
              <label>Esnaf Paneli PIN Kodu *</label>
              <input id="cb-pin" class="input" value="1234" required />
            </div>
          </div>
          <div class="form-group">
            <label>Kısa Açıklama / Slogan</label>
            <input id="cb-tagline" class="input" placeholder="Örn: Periyodik Bakım, Fren & Bilgisayarlı Arıza Tespit" />
          </div>
          <div class="form-group">
            <label>Adres (Silivri)</label>
            <input id="cb-address" class="input" placeholder="Örn: Silivri Sanayi Sitesi C Blok No:8, Silivri" />
          </div>
          <button type="submit" class="btn btn-primary btn-lg">🚀 Dükkanı Oluştur ve Linki Hazırla</button>
        </form>
      </div>
    `;

    document.getElementById('create-biz-form').addEventListener('submit', async e => {
      e.preventDefault();
      const sectorKey = document.getElementById('cb-sector').value;
      const sec = SECTORS[sectorKey];
      const name = document.getElementById('cb-name').value.trim();
      let slug = slugify(name);
      if (state.businesses.some(b => b.slug === slug)) {
        slug += '-' + Math.random().toString(36).slice(2, 5);
      }

      const newBiz = {
        id: 'biz-' + Date.now().toString(36),
        slug,
        name,
        sector: sectorKey,
        tagline: document.getElementById('cb-tagline').value.trim() || sec.name,
        phone: document.getElementById('cb-phone').value.trim(),
        address: document.getElementById('cb-address').value.trim() || 'Silivri / İstanbul',
        mapsUrl: `https://maps.google.com/?q=${encodeURIComponent(name + ' Silivri')}`,
        pin: document.getElementById('cb-pin').value.trim() || '1234',
        active: true,
        showPrices: true,
        workHours: { start: '09:00', end: '19:30', breakStart: '12:30', breakEnd: '13:30', slotMinutes: 30, bufferMinutes: 10, closedDays: [0] },
        staff: [...sec.defaultStaff],
        services: sec.defaultServices.map(s => ({ ...s })),
        createdAt: new Date().toISOString()
      };

      try {
        await saveBusinessSecure(state.adminPinSession, newBiz);
        await refreshBusinesses();
        state.adminTab = 'businesses';
        showToast(`${name} oluşturuldu!`);
        renderAdmin();
      } catch (err) {
        showToast(err.message || 'Oluşturulamadı', 'error');
      }
    });
  } else if (state.adminTab === 'cloud') {
    content.innerHTML = `
      <div class="card">
        <h3 style="margin:0 0 6px;">Ücretsiz Çoklu Cihaz Bulut Bağlantısı (Supabase v2 Güvenli RPC)</h3>
        <p class="muted small mb-2">
          Supabase'te <code>supabase-schema.sql</code> dosyasını çalıştırdıktan sonra URL ve Anon Key'i buraya gir. Müşteri verileri RLS ile korunur (dışarıdan telefon/plaka okunamaz) ve Postgres çifte randevuyu fiziksel olarak engeller.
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
            <button type="submit" class="btn btn-primary">☁️ Bulut Bağlantısını Kaydet</button>
            ${isCloudEnabled() ? `<button type="button" id="btn-disconnect-cloud" class="btn btn-danger">Yerel Moda Dön</button>` : ''}
          </div>
        </form>
      </div>

      <div class="card">
        <h3 style="margin:0 0 10px;">Yönetici PIN & Yedekleme</h3>
        <div style="display:flex;flex-wrap:wrap;gap:8px;">
          <button type="button" id="btn-export-json" class="btn btn-secondary">⬇️ JSON Yedek İndir</button>
          <button type="button" id="btn-reset-demo" class="btn btn-danger">🔄 Demo Verilerini Sıfırla</button>
        </div>
        <form id="change-admin-pin" class="mt-2" style="display:flex;gap:8px;max-width:360px;">
          <input id="new-admin-pin" class="input" placeholder="Yeni Yerel Yönetici PIN (min 4 hane)" />
          <button type="submit" class="btn btn-primary btn-sm">Güncelle</button>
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

    const discBtn = document.getElementById('btn-disconnect-cloud');
    if (discBtn) {
      discBtn.addEventListener('click', async () => {
        saveCloudConfig('', '');
        await refreshBusinesses();
        showToast('Yerel moda geçildi');
        renderAdmin();
      });
    }

    document.getElementById('btn-export-json').addEventListener('click', exportBackupJSON);
    document.getElementById('btn-reset-demo').addEventListener('click', async () => {
      if (!confirm('Tüm veriler Silivri demo verileriyle sıfırlansın mı?')) return;
      await resetDemoData(state.adminPinSession);
      await refreshBusinesses();
      showToast('Demo verileri sıfırlandı');
      renderAdmin();
    });

    document.getElementById('change-admin-pin').addEventListener('submit', e => {
      e.preventDefault();
      const val = document.getElementById('new-admin-pin').value.trim();
      if (val.length < 4) return showToast('PIN en az 4 karakter olmalı', 'error');
      setAdminPin(val);
      state.adminPinSession = val;
      showToast('Yerel yönetici PIN güncellendi!');
      document.getElementById('new-admin-pin').value = '';
    });
  }
}

async function boot() {
  await refreshBusinesses();
  window.addEventListener('hashchange', render);
  render();
}

boot();
