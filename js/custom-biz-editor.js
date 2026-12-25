// Serbest İşletme Oluşturucu & Tam Düzenleyici
// Kalıba bağlı kalmadan tek tek hizmet, özel müşteri alanı, personel, saat ve görünüm ekleme.
import { SECTORS } from './templates.js';
import { escapeHtml, slugify, formatServiceDuration, formatServicePrice, serviceSlotMinutes, parseCoords, requestBrowserGPS, showToast } from './utils.js';
import { getBranding, renderBrandingEditor } from './branding-ui.js';
import { icon } from './icons.js';
import { INTRO_KINDS, playIntro, resolveIntro } from './intro.js';

const QUICK_FIELD_PRESETS = [
  { key: 'plate', label: 'Araç Plakası', placeholder: 'Örn: 34 ABC 123', required: true, uppercase: true },
  { key: 'vehicle', label: 'Araç Marka / Model', placeholder: 'Örn: VW Passat 2020', required: true, uppercase: false },
  { key: 'km', label: 'Kilometre', placeholder: 'Örn: 120.000 km', required: false, uppercase: false },
  { key: 'address', label: 'Müşteri Adresi (Yerinde Hizmet)', placeholder: 'Mahalle, sokak, bina no', required: true, uppercase: false },
  { key: 'device', label: 'Cihaz / Ürün Modeli', placeholder: 'Örn: Demirdöküm Kombi / iPhone 14', required: true, uppercase: false },
  { key: 'people', label: 'Kişi / Adet Sayısı', placeholder: 'Örn: 2 Kişi / 4 Halı', required: false, uppercase: false }
];

export const FIELD_INPUT_TYPES = {
  mixed: 'Karışık (Harf + Sayı)',
  number: 'Sadece Sayı',
  letters: 'Sadece Yazı (Harf)'
};

export function getBusinessFields(business, sector) {
  if (Array.isArray(business?.customFields)) return business.customFields;
  return sector?.customerExtraFields || [];
}

/**
 * Hem Esnaf Paneli'nde hem Süper Admin'de çalışan Müşteri Bilgi Formu Editörü:
 * Alan ekle/sil, veri tipi (sayı / yazı / karışık), min-max karakter/hane, örnek metin (placeholder), zorunlu/büyük harf.
 */
export function renderCustomFieldsEditor(container, initialFields = [], { onSave = null, onChange = null, saveLabel = 'Müşteri Formunu Kaydet' } = {}) {
  let fields = initialFields.map(f => ({
    key: f.key,
    label: f.label || '',
    placeholder: f.placeholder || '',
    inputType: f.inputType || 'mixed',
    minLength: f.minLength || '',
    maxLength: f.maxLength || '',
    required: Boolean(f.required),
    uppercase: Boolean(f.uppercase)
  }));

  function notify() {
    if (onChange) onChange(fields.map(f => ({ ...f })));
  }

  function draw() {
    container.innerHTML = `
      <div class="service-list mb-2">
        ${fields.length === 0
          ? `<div class="small muted" style="padding:12px;border:1px dashed var(--stone-300);border-radius:10px;text-align:center;">
               Ekstra alan yok. Müşteriden yalnızca Ad Soyad, Cep Telefonu ve Not istenir.
             </div>`
          : fields.map((f, idx) => {
            const typeLabel = FIELD_INPUT_TYPES[f.inputType] || FIELD_INPUT_TYPES.mixed;
            const lenParts = [];
            if (f.minLength) lenParts.push(`min ${f.minLength}`);
            if (f.maxLength) lenParts.push(`max ${f.maxLength}`);
            const lenText = lenParts.length ? ` · ${lenParts.join(' / ')} karakter` : '';
            return `
              <div class="service-item" style="cursor:default;padding:11px 13px;">
                <div>
                  <div class="service-name" style="font-size:13.5px;">
                    ${escapeHtml(f.label)}
                    ${f.required ? '<span style="color:#dc2626;">*</span>' : '<span class="muted small">(Opsiyonel)</span>'}
                    ${f.uppercase ? '<span class="mini-tag" style="margin-left:4px;">BÜYÜK HARF</span>' : ''}
                  </div>
                  <div class="service-meta">
                    <span>${escapeHtml(typeLabel)}${escapeHtml(lenText)}</span>
                    ${f.placeholder ? `<span>· Örnek: "${escapeHtml(f.placeholder)}"</span>` : ''}
                  </div>
                </div>
                <button type="button" class="btn btn-danger btn-sm" data-cfe-del="${idx}">Sil</button>
              </div>
            `;
          }).join('')}
      </div>

      <div style="background:var(--stone-50);border:1px solid var(--border);border-radius:12px;padding:13px;margin-bottom:12px;">
        <div class="small" style="font-weight:800;margin-bottom:10px;">Yeni Müşteri Bilgi Alanı Ekle</div>
        <div class="form-row">
          <div class="form-group">
            <label>Alan Başlığı *</label>
            <input id="cfe-label" class="input" placeholder="Örn: Kapı Adedi / Ölçü / Adres" />
          </div>
          <div class="form-group">
            <label>İçindeki Yarı Saydam Örnek Metin</label>
            <input id="cfe-ph" class="input" placeholder="Örn: 4 adet iç kapı veya 90x210 cm" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Giriş Tipi</label>
            <select id="cfe-type" class="select">
              <option value="mixed">Karışık (Harf + Sayı)</option>
              <option value="number">Sadece Sayı</option>
              <option value="letters">Sadece Yazı (Harf)</option>
            </select>
          </div>
          <div class="form-group">
            <label>Karakter / Hane Sınırı (Opsiyonel)</label>
            <div style="display:flex;gap:6px;">
              <input id="cfe-min" class="input" type="number" min="1" max="200" placeholder="En az" />
              <input id="cfe-max" class="input" type="number" min="1" max="300" placeholder="En fazla" />
            </div>
          </div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
          <div style="display:flex;gap:14px;flex-wrap:wrap;">
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;">
              <input id="cfe-req" type="checkbox" checked /> Zorunlu alan
            </label>
            <label style="display:inline-flex;align-items:center;gap:6px;font-size:13px;cursor:pointer;">
              <input id="cfe-upper" type="checkbox" /> Otomatik büyük harf
            </label>
          </div>
          <button type="button" id="cfe-add" class="btn btn-secondary btn-sm">${icon('plus', 14)} Alanı Ekle</button>
        </div>
      </div>

      ${onSave ? `<button type="button" id="cfe-save" class="btn btn-dark">${escapeHtml(saveLabel)}</button>` : ''}
    `;

    container.querySelectorAll('[data-cfe-del]').forEach(btn => {
      btn.addEventListener('click', () => {
        fields.splice(Number(btn.dataset.cfeDel), 1);
        notify();
        draw();
      });
    });

    container.querySelector('#cfe-add').addEventListener('click', () => {
      const label = container.querySelector('#cfe-label').value.trim();
      if (!label) return showToast('Önce alan başlığını yaz.', 'error');
      const minVal = container.querySelector('#cfe-min').value.trim();
      const maxVal = container.querySelector('#cfe-max').value.trim();
      fields.push({
        key: 'cf_' + slugify(label).replace(/-/g, '_') + '_' + Math.random().toString(36).slice(2, 4),
        label,
        placeholder: container.querySelector('#cfe-ph').value.trim(),
        inputType: container.querySelector('#cfe-type').value,
        minLength: minVal ? Number(minVal) : '',
        maxLength: maxVal ? Number(maxVal) : '',
        required: container.querySelector('#cfe-req').checked,
        uppercase: container.querySelector('#cfe-upper').checked
      });
      notify();
      draw();
    });

    const saveBtn = container.querySelector('#cfe-save');
    if (saveBtn && onSave) {
      saveBtn.addEventListener('click', () => onSave(fields.map(f => ({ ...f }))));
    }
  }

  draw();
  return () => fields.map(f => ({ ...f }));
}

export function getSectorTitle(business, sector) {
  return business?.sectorName || sector?.name || 'Genel İşletme';
}

export function getReadyActionLabel(business, sector) {
  return business?.readyLabel || sector?.readyMessageLabel || 'Hazır / Bilgi Ver (WP)';
}

export function buildReadyMessage(business, sector, apt) {
  if (business?.readyTemplate) {
    return business.readyTemplate
      .replace(/\{ad\}/gi, apt.customerName || '')
      .replace(/\{isletme\}/gi, business.name || '')
      .replace(/\{tarih\}/gi, apt.date || '')
      .replace(/\{saat\}/gi, apt.time || '')
      .replace(/\{islem\}/gi, (apt.services || []).map(s => s.name).join(', '))
      .replace(/\{plaka\}/gi, apt.extra?.plate || '');
  }
  if (sector?.readyMessageTemplate) return sector.readyMessageTemplate(business, apt);
  return `Merhaba ${apt.customerName}, ${business.name} olarak işleminiz/randevunuz hakkında bilgi vermek isteriz.`;
}

export function renderFullBusinessEditor(container, { initialBusiness = null, existingSlugs = [], onSave, onCancel = null }) {
  const isEdit = Boolean(initialBusiness);
  const initSec = initialBusiness ? (SECTORS[initialBusiness.sector] || SECTORS.berber) : SECTORS.sanayi;

  const draft = {
    id: initialBusiness?.id || ('biz-' + Date.now().toString(36)),
    slug: initialBusiness?.slug || '',
    name: initialBusiness?.name || '',
    sector: initialBusiness?.sector || 'custom',
    sectorName: initialBusiness ? getSectorTitle(initialBusiness, initSec) : '',
    tagline: initialBusiness?.tagline || '',
    phone: initialBusiness?.phone || '',
    address: initialBusiness?.address || '',
    locationText: (initialBusiness?.location?.lat && initialBusiness?.location?.lng)
      ? `${initialBusiness.location.lat}, ${initialBusiness.location.lng}`
      : '',
    pin: initialBusiness ? '' : String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000),
    active: initialBusiness ? initialBusiness.active !== false : true,
    showPrices: initialBusiness ? initialBusiness.showPrices !== false : true,
    intro: initialBusiness?.intro || 'auto',
    waSteps: initialBusiness?.waSteps || {},
    readyLabel: initialBusiness ? getReadyActionLabel(initialBusiness, initSec) : 'Hazır / Bilgi Ver (WP)',
    readyTemplate: initialBusiness?.readyTemplate || 'Merhaba {ad}, {isletme} olarak {islem} işleminiz tamamlandı / sizi bekliyoruz.',
    workHours: {
      start: initialBusiness?.workHours?.start || '09:00',
      end: initialBusiness?.workHours?.end || '19:30',
      breakStart: initialBusiness?.workHours?.breakStart || '',
      breakEnd: initialBusiness?.workHours?.breakEnd || '',
      slotMinutes: Number(initialBusiness?.workHours?.slotMinutes) || 30,
      bufferMinutes: Number(initialBusiness?.workHours?.bufferMinutes) || 0,
      closedDays: Array.isArray(initialBusiness?.workHours?.closedDays) ? [...initialBusiness.workHours.closedDays] : [0]
    },
    staff: Array.isArray(initialBusiness?.staff) ? [...initialBusiness.staff] : [],
    services: Array.isArray(initialBusiness?.services) ? initialBusiness.services.map(s => ({ ...s })) : [],
    customFields: initialBusiness ? getBusinessFields(initialBusiness, initSec).map(f => ({ ...f })) : [],
    branding: initialBusiness
      ? getBranding(initialBusiness, initSec)
      : { logo: '', banner: '', bgImage: '', theme: 'light', bgColor: '#f4f4f5', accentColor: '#18181b' },
    createdAt: initialBusiness?.createdAt || new Date().toISOString()
  };

  let getBrandingState = () => ({ ...draft.branding });

  function syncTopInputs() {
    const val = id => container.querySelector(`#${id}`)?.value;
    if (container.querySelector('#fe-name')) draft.name = val('fe-name').trim();
    if (container.querySelector('#fe-sector-name')) draft.sectorName = val('fe-sector-name').trim();
    if (container.querySelector('#fe-phone')) draft.phone = val('fe-phone').trim();
    if (container.querySelector('#fe-pin')) draft.pin = val('fe-pin').trim();
    if (container.querySelector('#fe-tagline')) draft.tagline = val('fe-tagline').trim();
    if (container.querySelector('#fe-address')) draft.address = val('fe-address').trim();
    if (container.querySelector('#fe-location')) draft.locationText = val('fe-location').trim();
    if (container.querySelector('#fe-start')) draft.workHours.start = val('fe-start');
    if (container.querySelector('#fe-end')) draft.workHours.end = val('fe-end');
    if (container.querySelector('#fe-bstart')) draft.workHours.breakStart = val('fe-bstart');
    if (container.querySelector('#fe-bend')) draft.workHours.breakEnd = val('fe-bend');
    if (container.querySelector('#fe-buffer')) draft.workHours.bufferMinutes = Number(val('fe-buffer')) || 0;
    if (container.querySelector('#fe-staff')) {
      draft.staff = val('fe-staff').split(',').map(s => s.trim()).filter(Boolean);
    }
    if (container.querySelector('#fe-ready-label')) draft.readyLabel = val('fe-ready-label').trim() || 'Hazır (WP)';
    if (container.querySelector('#fe-ready-tpl')) draft.readyTemplate = val('fe-ready-tpl').trim();
    if (container.querySelector('#fe-show-prices')) draft.showPrices = container.querySelector('#fe-show-prices').checked;
    if (container.querySelector('#fe-intro')) draft.intro = val('fe-intro');
    draft.branding = getBrandingState();
  }

  function draw() {
    container.innerHTML = `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;">
          <div>
            <h3 style="margin:0;font-size:17px;font-weight:800;">${isEdit ? `${escapeHtml(draft.name)} — Tam Düzenleme` : 'Sıfırdan Özel İşletme Oluştur'}</h3>
            <p class="muted small" style="margin:3px 0 0;">Kalıba bağlı kalmadan işletmenin tüm işlemlerini, form alanlarını ve tasarımını tek tek belirle.</p>
          </div>
          ${onCancel ? `<button type="button" id="fe-cancel" class="btn btn-secondary btn-sm">${icon('arrowLeft', 14)} Vazgeç</button>` : ''}
        </div>

        ${!isEdit ? `
          <div style="background:var(--stone-50);border:1px solid var(--border);border-radius:12px;padding:12px;margin-bottom:16px;">
            <div class="small" style="font-weight:700;margin-bottom:8px;">İstersen tek tıkla başlangıç doldur (sonra istediğini silip ekle):</div>
            <div class="chip-row">
              <button type="button" class="choice-chip" data-prefill="empty">Tamamen Boş Başla</button>
              ${Object.values(SECTORS).map(s => `
                <button type="button" class="choice-chip" data-prefill="${s.id}">${escapeHtml(s.shortName)} Örneği</button>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <!-- 1. TEMEL BİLGİLER -->
        <h4 style="margin:0 0 10px;font-size:14px;font-weight:800;">1. İşletme Bilgileri</h4>
        <div class="form-row">
          <div class="form-group">
            <label>İşletme / Dükkan Adı *</label>
            <input id="fe-name" class="input" value="${escapeHtml(draft.name)}" placeholder="Örn: Silivri Yıldız Oto / Mert Halı Yıkama" required />
          </div>
          <div class="form-group">
            <label>Sektör / Kategori (Serbest Yaz) *</label>
            <input id="fe-sector-name" class="input" value="${escapeHtml(draft.sectorName)}" placeholder="Örn: Oto Servis, Kombi Bakım, Pet Kuaför..." required />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>WhatsApp Telefonu *</label>
            <input id="fe-phone" class="input" value="${escapeHtml(draft.phone)}" placeholder="0532 000 00 00" required />
          </div>
          <div class="form-group">
            <label>Esnaf Paneli PIN Kodu ${isEdit ? '(değiştirmek için yaz)' : '*'}</label>
            <input id="fe-pin" class="input" value="${escapeHtml(draft.pin)}" placeholder="${isEdit ? 'Aynı kalsın' : 'En az 4 hane'}" autocomplete="off" />
          </div>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label>Kısa Slogan / Açıklama</label>
            <input id="fe-tagline" class="input" value="${escapeHtml(draft.tagline)}" placeholder="Örn: Aynı gün servis, garantili işçilik" />
          </div>
          <div class="form-group">
            <label>Adres</label>
            <input id="fe-address" class="input" value="${escapeHtml(draft.address)}" placeholder="Örn: Silivri Merkez / Sanayi Sitesi..." />
          </div>
        </div>
        <div class="form-group">
          <label>İşyeri Konumu — Google / Yandex / Apple Yol Tarifi (Opsiyonel)</label>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input id="fe-location" class="input" style="flex:1;min-width:210px;" value="${escapeHtml(draft.locationText)}" placeholder="Enlem, Boylam (41.0734, 28.2468) veya Google Maps linki" />
            <button type="button" id="fe-gps-btn" class="btn btn-secondary btn-sm">${icon('mapPin', 14)} Şu Anki Konumu Al (GPS)</button>
          </div>
        </div>

        <!-- 2. TEK TEK HİZMET / İŞLEM EKLEME -->
        <div style="border-top:1px solid var(--border);margin:18px 0;padding-top:16px;">
          <h4 style="margin:0 0 6px;font-size:14px;font-weight:800;">2. Hizmetler / İşlemler (${draft.services.length})</h4>
          <p class="muted small mb-2">Müşterinin seçeceği işlemleri tek tek ekle (ör. Yağ Değişimi, Koltuk Yıkama, Saç Kesimi).</p>

          <div class="service-list mb-2">
            ${draft.services.length === 0
              ? `<div class="small muted" style="padding:10px;border:1px dashed var(--stone-300);border-radius:10px;text-align:center;">Henüz işlem eklenmedi. Aşağıdan ilk işlemini ekle.</div>`
              : draft.services.map((s, idx) => {
                const durText = formatServiceDuration(s);
                const priceText = formatServicePrice(s);
                const metaParts = [s.category, durText, priceText].filter(Boolean);
                return `
                <div class="service-item" style="cursor:default;">
                  <div>
                    <div class="service-name">${escapeHtml(s.name)}</div>
                    <div class="service-meta tabular">${escapeHtml(metaParts.join(' · ') || 'Süre ve fiyat belirtilmedi')}</div>
                  </div>
                  <button type="button" class="btn btn-danger btn-sm" data-rm-srv="${idx}">Sil</button>
                </div>
              `;
              }).join('')}
          </div>

          <div class="form-row">
            <div class="form-group">
              <label>İşlem Adı</label>
              <input id="fe-srv-name" class="input" placeholder="Örn: Ahşap Kapı / Yağ Değişimi" />
            </div>
            <div class="form-group">
              <label>Kategori (Opsiyonel)</label>
              <input id="fe-srv-cat" class="input" placeholder="Örn: Oda, Giriş / Bakım" />
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Süre (Opsiyonel)</label>
              <div style="display:flex;gap:6px;">
                <input id="fe-srv-dur" class="input" type="number" min="1" step="1" value="" placeholder="Örn: 3" style="flex:1;" />
                <select id="fe-srv-dur-unit" class="select" style="width:115px;">
                  <option value="min">Dakika</option>
                  <option value="hour">Saat</option>
                  <option value="day">Gün</option>
                </select>
              </div>
            </div>
            <div class="form-group">
              <label>Fiyat (TL) ve Birim / Adet (Opsiyonel)</label>
              <div style="display:flex;gap:6px;">
                <input id="fe-srv-price" class="input" type="number" min="0" step="1" value="" placeholder="Fiyat (boş kalabilir)" style="flex:1;" />
                <input id="fe-srv-unit" class="input" type="text" value="" placeholder="adet, m², takım..." style="flex:1;" />
              </div>
            </div>
          </div>
          <button type="button" id="fe-add-srv" class="btn btn-secondary btn-sm">${icon('plus', 14)} İşlemi Listeye Ekle</button>
        </div>

        <!-- 3. MÜŞTERİDEN İSTENECEK ÖZEL ALANLAR -->
        <div style="border-top:1px solid var(--border);margin:18px 0;padding-top:16px;">
          <h4 style="margin:0 0 6px;font-size:14px;font-weight:800;">3. Müşteriden İstenecek Özel Bilgiler (${draft.customFields.length})</h4>
          <p class="muted small mb-2">Ad Soyad ve Telefon her zaman istenir. Ekstra ne sorulsun? Tek tıkla seç veya kendin yaz:</p>

          <div class="chip-row mb-2">
            ${QUICK_FIELD_PRESETS.map((pf, i) => `
              <button type="button" class="choice-chip" data-add-preset="${i}">+ ${escapeHtml(pf.label)}</button>
            `).join('')}
          </div>

          <div id="fe-fields-slot"></div>
        </div>

        <!-- 4. PERSONEL, SAATLER & WHATSAPP MESAJI -->
        <div style="border-top:1px solid var(--border);margin:18px 0;padding-top:16px;">
          <h4 style="margin:0 0 10px;font-size:14px;font-weight:800;">4. Çalışma Saatleri, Personel & WhatsApp</h4>
          <div class="form-group">
            <label>Usta / Personel / Bölüm (Opsiyonel — virgülle ayır, boş bırakırsan müşteri ekranında sorulmaz)</label>
            <input id="fe-staff" class="input" value="${escapeHtml(draft.staff.join(', '))}" placeholder="Örn: Ahmet Usta, Murat Usta, Fark Etmez" />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Açılış</label>
              <input id="fe-start" class="input" type="time" value="${draft.workHours.start}" />
            </div>
            <div class="form-group">
              <label>Kapanış</label>
              <input id="fe-end" class="input" type="time" value="${draft.workHours.end}" />
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Öğle Molası Başlangıç</label>
              <input id="fe-bstart" class="input" type="time" value="${draft.workHours.breakStart}" />
            </div>
            <div class="form-group">
              <label>Öğle Molası Bitiş</label>
              <input id="fe-bend" class="input" type="time" value="${draft.workHours.breakEnd}" />
            </div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>İşlem Arası Mola / Buffer (dk)</label>
              <input id="fe-buffer" class="input" type="number" min="0" max="60" step="5" value="${draft.workHours.bufferMinutes}" />
            </div>
            <div class="form-group">
              <label>Esnaf Paneli Hızlı WP Buton Adı</label>
              <input id="fe-ready-label" class="input" value="${escapeHtml(draft.readyLabel)}" placeholder="Örn: Aracınız Hazır (WP)" />
            </div>
          </div>
          <div class="form-group">
            <label>Hızlı WP Mesaj Şablonu ({ad}, {isletme}, {islem}, {plaka}, {saat} kullanabilirsin)</label>
            <input id="fe-ready-tpl" class="input" value="${escapeHtml(draft.readyTemplate)}" />
          </div>
          <div class="form-group">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;">
              <input id="fe-show-prices" type="checkbox" ${draft.showPrices ? 'checked' : ''} />
              Müşteri ekranında fiyatları göster
            </label>
          </div>
        </div>

        <!-- 5. LOGO, BANNER VE ARKA PLAN -->
        <div style="border-top:1px solid var(--border);margin:18px 0;padding-top:16px;">
          <h4 style="margin:0 0 10px;font-size:14px;font-weight:800;">5. Logo, Banner & Müşteri Sayfası Arka Planı</h4>
          <div id="fe-branding-slot"></div>
          <div class="field" style="margin-top:14px;">
            <label for="fe-intro">Giriş Animasyonu</label>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <select id="fe-intro" class="select" style="flex:1;min-width:190px;">
                ${Object.entries(INTRO_KINDS).map(([k, label]) => `<option value="${k}" ${draft.intro === k ? 'selected' : ''}>${label}</option>`).join('')}
              </select>
              <button type="button" id="fe-intro-play" class="btn btn-secondary btn-sm">Önizle</button>
            </div>
            <p class="small muted" style="margin:6px 0 0;">Müşteri sayfayı günün ilk açışında dükkanın kapısını görür; dokununca kapı açılır ve içeri girer (yaklaşık 2 saniye).</p>
          </div>
        </div>

        <button type="button" id="fe-save-all" class="btn btn-dark btn-lg btn-block" style="margin-top:14px;">
          ${icon('check', 17)} ${isEdit ? 'Tüm Değişiklikleri Kaydet' : 'İşletmeyi Oluştur ve Yayına Al'}
        </button>
      </div>
    `;

    getBrandingState = renderBrandingEditor(container.querySelector('#fe-branding-slot'), draft.branding);
    renderCustomFieldsEditor(container.querySelector('#fe-fields-slot'), draft.customFields, {
      onChange: (updated) => {
        draft.customFields = updated;
      }
    });

    container.querySelector('#fe-intro-play').addEventListener('click', () => {
      syncTopInputs();
      const kind = resolveIntro(draft);
      if (kind === 'none') return showToast('Bu işletmede giriş animasyonu kapalı.', 'error');
      playIntro(draft, kind);
    });

    const cancelBtn = container.querySelector('#fe-cancel');
    if (cancelBtn && onCancel) cancelBtn.addEventListener('click', onCancel);

    const gpsBtn = container.querySelector('#fe-gps-btn');
    if (gpsBtn) {
      gpsBtn.addEventListener('click', async () => {
        gpsBtn.disabled = true;
        gpsBtn.textContent = 'Konum alınıyor...';
        try {
          const coords = await requestBrowserGPS();
          draft.locationText = `${coords.lat}, ${coords.lng}`;
          const locInput = container.querySelector('#fe-location');
          if (locInput) locInput.value = draft.locationText;
          showToast('GPS konumu alındı!');
        } catch (err) {
          showToast(err.message, 'error');
        } finally {
          gpsBtn.disabled = false;
          gpsBtn.innerHTML = `${icon('mapPin', 14)} Şu Anki Konumu Al (GPS)`;
        }
      });
    }

    // Opsiyonel başlangıç doldurucu
    container.querySelectorAll('[data-prefill]').forEach(btn => {
      btn.addEventListener('click', () => {
        syncTopInputs();
        const key = btn.dataset.prefill;
        if (key === 'empty') {
          draft.sector = 'custom';
          draft.sectorName = '';
          draft.services = [];
          draft.customFields = [];
          draft.staff = [];
          draft.branding.accentColor = '#18181b';
        } else {
          const sec = SECTORS[key];
          if (sec) {
            draft.sector = sec.id;
            draft.sectorName = sec.name;
            draft.services = sec.defaultServices.map(s => ({ ...s }));
            draft.customFields = (sec.customerExtraFields || []).map(f => ({ ...f }));
            draft.staff = [...sec.defaultStaff];
            draft.readyLabel = sec.readyMessageLabel;
            draft.branding.accentColor = sec.color;
          }
        }
        draw();
      });
    });

    // İşlem ekle/sil
    container.querySelector('#fe-add-srv').addEventListener('click', () => {
      syncTopInputs();
      const sName = container.querySelector('#fe-srv-name').value.trim();
      if (!sName) return showToast('Önce işlem adını yaz.', 'error');
      const durRaw = container.querySelector('#fe-srv-dur').value.trim();
      const durUnit = container.querySelector('#fe-srv-dur-unit').value;
      const priceRaw = container.querySelector('#fe-srv-price').value.trim();
      const priceUnit = container.querySelector('#fe-srv-unit').value.trim();
      const newSrv = {
        id: 'srv-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4),
        name: sName,
        category: container.querySelector('#fe-srv-cat').value.trim(),
        durationValue: durRaw === '' ? '' : Number(durRaw),
        durationUnit: durUnit,
        price: priceRaw === '' ? '' : Number(priceRaw),
        priceUnit
      };
      newSrv.duration = serviceSlotMinutes(newSrv);
      draft.services.push(newSrv);
      draw();
    });

    container.querySelectorAll('[data-rm-srv]').forEach(btn => {
      btn.addEventListener('click', () => {
        syncTopInputs();
        draft.services.splice(Number(btn.dataset.rmSrv), 1);
        draw();
      });
    });

    // Hazır özel alan ekle
    container.querySelectorAll('[data-add-preset]').forEach(btn => {
      btn.addEventListener('click', () => {
        syncTopInputs();
        const pf = QUICK_FIELD_PRESETS[Number(btn.dataset.addPreset)];
        if (pf && !draft.customFields.some(f => f.key === pf.key)) {
          draft.customFields.push({ ...pf });
          draw();
        }
      });
    });

    // Kaydet
    container.querySelector('#fe-save-all').addEventListener('click', async () => {
      syncTopInputs();
      if (!draft.name) return showToast('İşletme adını girmelisin.', 'error');
      if (!draft.phone) return showToast('WhatsApp telefonunu girmelisin.', 'error');
      if (!isEdit && !draft.pin) return showToast('Esnaf paneli için bir PIN belirle.', 'error');
      if (draft.pin && draft.pin.length < 4) return showToast('PIN en az 4 karakter olmalı.', 'error');
      if (draft.services.length === 0) return showToast('En az 1 hizmet/işlem eklemelisin.', 'error');

      let finalSlug = draft.slug || slugify(draft.name);
      if (!isEdit && existingSlugs.includes(finalSlug)) {
        finalSlug += '-' + Math.random().toString(36).slice(2, 5);
      }

      const parsedLoc = parseCoords(draft.locationText);
      const finalBiz = {
        ...draft,
        slug: finalSlug,
        sectorName: draft.sectorName || 'Özel İşletme',
        tagline: draft.tagline || draft.sectorName || 'Online Randevu',
        address: draft.address || 'Silivri / İstanbul',
        location: parsedLoc || null,
        mapsUrl: parsedLoc
          ? `https://www.google.com/maps/dir/?api=1&destination=${parsedLoc.lat},${parsedLoc.lng}`
          : `https://maps.google.com/?q=${encodeURIComponent(draft.name + ' ' + (draft.address || 'Silivri'))}`
      };
      delete finalBiz.locationText;
      if (!finalBiz.pin) delete finalBiz.pin; // sunucudaki PIN korunur

      await onSave(finalBiz);
    });
  }

  draw();
}
