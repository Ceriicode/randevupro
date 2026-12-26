// İşe özel görünümler ve bu özelliklerin ayar kartı (yönetici ve esnaf paneli ortak kullanır)
import { escapeHtml, FEATURES, hasFeature, showToast } from './utils.js';
import { INTRO_KINDS, playIntro, resolveIntro, sectorIntro } from './intro.js';

// font: yalnızca o görünüm açılınca indirilir
export const LOOKS = {
  auto: { label: 'Otomatik (işe göre)' },
  garaj: { label: 'Garaj', font: 'Barlow+Condensed:wght@600;700', dark: true },
  kopuk: { label: 'Köpük', font: 'Outfit:wght@600;800' },
  berber: { label: 'Klasik berber', font: 'Yeseva+One', dark: true },
  salon: { label: 'Salon', font: 'Cormorant+Garamond:wght@600;700' },
  dis: { label: 'Diş kliniği', font: 'Nunito:wght@700;900' },
  klinik: { label: 'Stüdyo & klinik', font: 'Fraunces:wght@500;600' },
  kapi: { label: 'Kapı mağazası', font: 'Marcellus' },
  sade: { label: 'Sade' }
};
const BY_INTRO = { shutter: 'garaj', wash: 'kopuk', barber: 'berber', curtain: 'salon', dental: 'dis', clinic: 'klinik', door: 'kapi' };

const sectorLook = business => BY_INTRO[sectorIntro(business)] || 'sade';

/** Seçilen görünüm her zaman geçerli; otomatikte dükkanın kendi arka plan teması varsa o korunur. */
export function resolveLook(business) {
  if (!hasFeature(business, 'look')) return 'sade';
  const look = business.look || 'auto';
  if (look !== 'auto') return LOOKS[look] ? look : 'sade';
  return (business.branding?.theme || 'light') === 'light' ? sectorLook(business) : 'sade';
}

export function applyLook(business) {
  const key = resolveLook(business);
  if (key === 'sade') return;
  const { font, dark } = LOOKS[key];
  document.body.classList.remove('theme-dark', 'theme-warm', 'has-bg-image');
  document.body.style.backgroundColor = document.body.style.backgroundImage = '';
  document.body.classList.add('look', `look-${key}`);
  if (dark) document.body.classList.add('theme-dark');
  if (!document.getElementById(`font-${key}`)) {
    const link = document.createElement('link');
    link.id = `font-${key}`;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${font}&display=swap`;
    document.head.appendChild(link);
  }
}

export function clearLook() {
  document.body.classList.remove('look', ...Object.keys(LOOKS).map(k => `look-${k}`));
}

const switchRow = (attr, label, desc, on) => `
  <label class="wa-step">
    <span><strong>${label}</strong><span class="muted small">${desc}</span></span>
    <input type="checkbox" role="switch" ${attr} ${on ? 'checked' : ''} />
    <span class="wa-switch" aria-hidden="true"></span>
  </label>`;

/** Yöneticinin 1/0 düğmeleri. onChange(features) bir söz (promise) döner; hata olursa düğmeler geri alınır. */
export function renderFeatureSwitches(container, business, onChange) {
  const now = () => Object.fromEntries(FEATURES.map(f => [f.key, hasFeature(business, f.key)]));
  const draw = () => {
    const all = Object.values(now()).some(Boolean);
    container.innerHTML = switchRow('data-feature-all', 'Özel site', all ? 'Kapatırsanız dükkanın sayfası düz site olur.' : 'Şu an düz site. Açarsanız tüm özellikler gelir.', all)
      + `<div class="feature-list">${FEATURES.map(f => switchRow(`data-feature="${f.key}"`, f.label, f.desc, now()[f.key])).join('')}</div>`;
    const inputs = [...container.querySelectorAll('input')];
    inputs.forEach(input => input.addEventListener('change', async () => {
      const features = now();
      if (input.dataset.feature) features[input.dataset.feature] = input.checked;
      else for (const k of Object.keys(features)) features[k] = input.checked;
      inputs.forEach(x => { x.disabled = true; });
      try {
        await onChange(features);
        business.features = features;
      } catch (err) {
        showToast(err.message || 'Kaydedilemedi', 'error');
      }
      draw();
    }));
  };
  draw();
}

/** Dükkanın kendi seçimleri: görünüm, giriş, ses. Yalnızca yöneticinin açtıkları görünür. Seçim yoksa false döner. */
export function renderStyleEditor(container, business, onChange) {
  const can = k => hasFeature(business, k);
  if (!can('look') && !can('intro')) { container.innerHTML = ''; return false; }

  const save = async patch => {
    try {
      await onChange(patch);
      Object.assign(business, patch);
    } catch (err) {
      showToast(err.message || 'Kaydedilemedi', 'error');
    }
    renderStyleEditor(container, business, onChange);
  };

  const look = business.look || 'auto';
  const autoLook = sectorLook(business);
  const tile = key => {
    const img = key === 'auto' ? autoLook : key;
    return `
      <button type="button" class="look-tile ${look === key ? 'active' : ''}" data-look="${key}" aria-pressed="${look === key}">
        <span class="look-thumb" ${img === 'sade' ? '' : `style="background-image:url('./img/site-${img}.webp')"`}></span>
        <span>${LOOKS[key].label}</span>
      </button>`;
  };
  container.innerHTML = `
    ${can('look') ? `
      <div class="form-group">
        <label>Site görünümü</label>
        <div class="look-grid">${Object.keys(LOOKS).map(tile).join('')}</div>
        <p class="small muted" style="margin:8px 0 0;">Fotoğraf, yazı tipi, renk ve kart biçimi birlikte değişir. Kendi kapak fotoğrafınız varsa o kullanılır. Kendi arka plan temanız için Sade'yi seçin.</p>
      </div>` : ''}
    ${can('intro') ? `
      <div class="form-group">
        <label for="st-intro">Giriş animasyonu</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <select id="st-intro" class="select" style="flex:1;min-width:190px;">
            ${Object.entries(INTRO_KINDS).map(([k, label]) => `<option value="${k}" ${(business.intro || 'auto') === k ? 'selected' : ''}>${escapeHtml(label)}</option>`).join('')}
          </select>
          <button type="button" id="st-play" class="btn btn-secondary btn-sm">Önizle</button>
        </div>
        <p class="small muted" style="margin:6px 0 0;">Müşteri günün ilk açışında görür; ekrana dokununca başlar, 2–3 saniye sürer.</p>
      </div>
      ${can('sound') ? switchRow('id="st-sound"', 'Giriş sesi', 'Makas, su, kepenk gibi kısa ses. Müşteri dokununca çalar.', business.introSound !== false) : ''}` : ''}
  `;

  container.querySelectorAll('[data-look]').forEach(btn => btn.addEventListener('click', () => save({ look: btn.dataset.look })));
  container.querySelector('#st-intro')?.addEventListener('change', e => save({ intro: e.target.value }));
  container.querySelector('#st-sound')?.addEventListener('change', e => save({ introSound: e.target.checked }));
  container.querySelector('#st-play')?.addEventListener('click', () => {
    const kind = resolveIntro(business);
    if (kind === 'none') return showToast('Giriş animasyonu kapalı seçili.', 'error');
    playIntro(business, kind);
  });
  return true;
}
