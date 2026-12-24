// Marka, Logo, Kapak Banner ve Müşteri Sayfası Arka Plan / Tema Editörü
import { escapeHtml, compressImageFile, showToast } from './utils.js';

export const ACCENT_SWATCHES = [
  { name: 'Sanayi Turuncu', color: '#ea580c' },
  { name: 'Detailing Mavi', color: '#0284c7' },
  { name: 'Berber Altın', color: '#b45309' },
  { name: 'Güzellik Gül', color: '#be185d' },
  { name: 'Sağlık Zümrüt', color: '#059669' },
  { name: 'Klasik Siyah', color: '#18181b' }
];

export function getBranding(business, sector) {
  const b = business?.branding || {};
  return {
    logo: b.logo || '',
    banner: b.banner || '',
    bgImage: b.bgImage || '',
    theme: b.theme || 'light', // light | dark | warm | custom | image
    bgColor: b.bgColor || '#f4f4f5',
    accentColor: b.accentColor || sector?.color || '#18181b'
  };
}

export function resetBodyBranding() {
  document.body.classList.remove('theme-dark', 'theme-warm', 'has-bg-image');
  document.body.style.backgroundColor = '';
  document.body.style.backgroundImage = '';
}

export function applyBusinessBranding(business, sector) {
  resetBodyBranding();
  const br = getBranding(business, sector);

  const root = document.documentElement.style;
  root.setProperty('--brand', br.accentColor);
  root.setProperty('--brand-dark', br.accentColor);
  root.setProperty('--brand-tint', sector?.bgTint || '#f4f4f5');

  if (br.theme === 'dark') {
    document.body.classList.add('theme-dark');
  } else if (br.theme === 'warm') {
    document.body.classList.add('theme-warm');
  } else if (br.theme === 'custom' && br.bgColor) {
    document.body.style.backgroundColor = br.bgColor;
  } else if (br.theme === 'image' && br.bgImage) {
    document.body.classList.add('has-bg-image');
    document.body.style.backgroundImage = `linear-gradient(rgba(9,9,11,0.35), rgba(9,9,11,0.35)), url("${br.bgImage}")`;
  }
}

/**
 * Hem Süper Admin'de hem Esnaf Paneli'nde çalışan ortak Marka & Görünüm Editörü
 */
export function renderBrandingEditor(container, initialBranding, { onSave, saveLabel = 'Görünümü Kaydet' } = {}) {
  const draft = { ...initialBranding };

  function draw() {
    container.innerHTML = `
      <div class="media-upload-grid">
        <!-- LOGO -->
        <div class="media-upload-box">
          <strong style="font-size:13px;">İşletme Logosu / İkon</strong>
          <div class="media-preview logo-prev">
            ${draft.logo ? `<img src="${escapeHtml(draft.logo)}" alt="Logo" />` : '<span>Logo yok (Sektör ikonu)</span>'}
          </div>
          <label class="btn btn-secondary btn-sm btn-block" style="cursor:pointer;">
            Galeriden Logo Seç
            <input type="file" accept="image/*" id="br-logo-file" style="display:none;" />
          </label>
          <input id="br-logo-url" class="input" style="font-size:12px;padding:7px 9px;" value="${draft.logo.startsWith('data:') ? '' : escapeHtml(draft.logo)}" placeholder="veya görsel URL yapıştır..." />
          ${draft.logo ? `<button type="button" id="br-logo-clear" class="btn btn-danger btn-sm">Logoyu Kaldır</button>` : ''}
        </div>

        <!-- BANNER -->
        <div class="media-upload-box">
          <strong style="font-size:13px;">Üst Kapak (Banner) Fotoğrafı</strong>
          <div class="media-preview">
            ${draft.banner ? `<img src="${escapeHtml(draft.banner)}" alt="Banner" />` : '<span>Kapak görseli yok</span>'}
          </div>
          <label class="btn btn-secondary btn-sm btn-block" style="cursor:pointer;">
            Galeriden Banner Seç
            <input type="file" accept="image/*" id="br-banner-file" style="display:none;" />
          </label>
          <input id="br-banner-url" class="input" style="font-size:12px;padding:7px 9px;" value="${draft.banner.startsWith('data:') ? '' : escapeHtml(draft.banner)}" placeholder="veya görsel URL yapıştır..." />
          ${draft.banner ? `<button type="button" id="br-banner-clear" class="btn btn-danger btn-sm">Banner'ı Kaldır</button>` : ''}
        </div>

        <!-- ARKA PLAN GÖRSELİ -->
        <div class="media-upload-box">
          <strong style="font-size:13px;">Sayfa Arka Plan Görseli (Opsiyonel)</strong>
          <div class="media-preview">
            ${draft.bgImage ? `<img src="${escapeHtml(draft.bgImage)}" alt="Arka Plan" />` : '<span>Arka plan görseli yok</span>'}
          </div>
          <label class="btn btn-secondary btn-sm btn-block" style="cursor:pointer;">
            Galeriden Arka Plan Seç
            <input type="file" accept="image/*" id="br-bg-file" style="display:none;" />
          </label>
          <input id="br-bg-url" class="input" style="font-size:12px;padding:7px 9px;" value="${draft.bgImage.startsWith('data:') ? '' : escapeHtml(draft.bgImage)}" placeholder="veya görsel URL yapıştır..." />
          ${draft.bgImage ? `<button type="button" id="br-bg-clear" class="btn btn-danger btn-sm">Arka Planı Kaldır</button>` : ''}
        </div>
      </div>

      <!-- MÜŞTERİ SAYFASI ARKA PLAN TEMASI -->
      <div class="form-group">
        <label>Müşteri Sayfası Arka Plan Teması</label>
        <div class="theme-option-grid">
          <button type="button" class="theme-opt ${draft.theme === 'light' ? 'active' : ''}" data-theme-pick="light">
            <div class="theme-swatch-bar" style="background:#fafafa;"></div>
            Açık Ferah
          </button>
          <button type="button" class="theme-opt ${draft.theme === 'dark' ? 'active' : ''}" data-theme-pick="dark">
            <div class="theme-swatch-bar" style="background:#09090b;"></div>
            Koyu Gece
          </button>
          <button type="button" class="theme-opt ${draft.theme === 'warm' ? 'active' : ''}" data-theme-pick="warm">
            <div class="theme-swatch-bar" style="background:#f6f1ea;"></div>
            Sıcak Krem
          </button>
          <button type="button" class="theme-opt ${draft.theme === 'custom' ? 'active' : ''}" data-theme-pick="custom">
            <div class="theme-swatch-bar" style="background:${escapeHtml(draft.bgColor || '#e4e4e7')};"></div>
            Özel Renk
          </button>
          <button type="button" class="theme-opt ${draft.theme === 'image' ? 'active' : ''}" data-theme-pick="image">
            <div class="theme-swatch-bar" style="background:linear-gradient(135deg,#27272a,#71717a);"></div>
            Görsel Zemin
          </button>
        </div>
      </div>

      ${draft.theme === 'custom' ? `
        <div class="form-group">
          <label>Özel Arka Plan Rengi</label>
          <div style="display:flex;align-items:center;gap:10px;">
            <input type="color" id="br-bg-color" value="${escapeHtml(draft.bgColor || '#f4f4f5')}" style="width:46px;height:38px;border:1px solid var(--border);border-radius:8px;cursor:pointer;" />
            <span class="small muted tabular">${escapeHtml(draft.bgColor || '#f4f4f5')}</span>
          </div>
        </div>
      ` : ''}

      <!-- VURGU / AKSAN RENGİ -->
      <div class="form-group">
        <label>Marka Vurgu (Aksan) Rengi</label>
        <div class="color-swatches">
          ${ACCENT_SWATCHES.map(sw => `
            <button type="button" class="swatch-btn ${draft.accentColor?.toLowerCase() === sw.color ? 'active' : ''}" data-accent="${sw.color}" style="background:${sw.color};" title="${sw.name}"></button>
          `).join('')}
          <input type="color" id="br-accent-picker" value="${escapeHtml(draft.accentColor || '#18181b')}" title="Özel renk seç" style="width:34px;height:34px;border:1px solid var(--border);border-radius:8px;cursor:pointer;" />
        </div>
      </div>

      ${onSave ? `<button type="button" id="br-save-btn" class="btn btn-dark">${escapeHtml(saveLabel)}</button>` : ''}
    `;

    // File upload bindings
    const bindFile = (id, key, maxW, maxH) => {
      const el = container.querySelector(`#${id}`);
      if (!el) return;
      el.addEventListener('change', async () => {
        const file = el.files?.[0];
        if (!file) return;
        try {
          draft[key] = await compressImageFile(file, maxW, maxH, 0.8);
          if (key === 'bgImage') draft.theme = 'image';
          showToast('Görsel optimize edilip yüklendi!');
          draw();
        } catch (err) {
          showToast(err.message || 'Görsel yüklenemedi', 'error');
        }
      });
    };

    bindFile('br-logo-file', 'logo', 260, 260);
    bindFile('br-banner-file', 'banner', 1000, 420);
    bindFile('br-bg-file', 'bgImage', 1200, 900);

    const bindUrl = (id, key) => {
      const el = container.querySelector(`#${id}`);
      if (!el) return;
      el.addEventListener('change', () => {
        const v = el.value.trim();
        if (v) {
          draft[key] = v;
          if (key === 'bgImage') draft.theme = 'image';
          draw();
        }
      });
    };
    bindUrl('br-logo-url', 'logo');
    bindUrl('br-banner-url', 'banner');
    bindUrl('br-bg-url', 'bgImage');

    const bindClear = (id, key) => {
      const el = container.querySelector(`#${id}`);
      if (el) el.addEventListener('click', () => { draft[key] = ''; draw(); });
    };
    bindClear('br-logo-clear', 'logo');
    bindClear('br-banner-clear', 'banner');
    bindClear('br-bg-clear', 'bgImage');

    container.querySelectorAll('[data-theme-pick]').forEach(btn => {
      btn.addEventListener('click', () => {
        draft.theme = btn.dataset.themePick;
        draw();
      });
    });

    const bgColorInput = container.querySelector('#br-bg-color');
    if (bgColorInput) {
      bgColorInput.addEventListener('input', () => {
        draft.bgColor = bgColorInput.value;
      });
      bgColorInput.addEventListener('change', () => draw());
    }

    container.querySelectorAll('[data-accent]').forEach(btn => {
      btn.addEventListener('click', () => {
        draft.accentColor = btn.dataset.accent;
        draw();
      });
    });

    const accentPicker = container.querySelector('#br-accent-picker');
    if (accentPicker) {
      accentPicker.addEventListener('change', () => {
        draft.accentColor = accentPicker.value;
        draw();
      });
    }

    const saveBtn = container.querySelector('#br-save-btn');
    if (saveBtn && onSave) {
      saveBtn.addEventListener('click', () => onSave({ ...draft }));
    }
  }

  draw();
  return () => ({ ...draft });
}
