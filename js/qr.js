// %100 Çevrimdışı Vektörel SVG QR Kod & Yazdırılabilir Dükkan Camı Posteri
// Kütüphane: datalog/qrcode-generator (MIT License) — harici API'ye bağımlılık YOK!
import { escapeHtml } from './utils.js';

export function generateQrSvg(targetUrl, size = 220, fgColor = '#0f172a') {
  if (typeof window !== 'undefined' && typeof window.QRCode === 'function') {
    return window.QRCode({
      msg: targetUrl,
      dim: size,
      pad: 2,
      ecl: 'M',
      pal: [fgColor, '#ffffff'],
      str: true
    });
  }
  return `<div style="width:${size}px;height:${size}px;display:grid;place-items:center;border:1px dashed #94a3b8;">QR yüklenemedi</div>`;
}

export function openPrintablePoster(business, bookingUrl, sector) {
  const accent = business.branding?.accentColor || sector.color;
  const logoUrl = business.branding?.logo || '';
  const qrSvg = generateQrSvg(bookingUrl, 250, '#09090b');
  const win = window.open('', '_blank', 'width=720,height=960');
  if (!win) {
    alert('Tarayıcı açılır pencereyi engelledi. Lütfen izin verip tekrar deneyin.');
    return;
  }
  win.document.write(`<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(business.name)} - QR Randevu Posteri</title>
  <style>
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    body { margin: 0; padding: 24px; background: #f1f5f9; display: flex; justify-content: center; }
    .poster {
      width: 148mm; min-height: 205mm; background: #fff; border-radius: 20px;
      overflow: hidden; box-shadow: 0 12px 40px rgba(0,0,0,0.12); text-align: center;
      display: flex; flex-direction: column; justify-content: space-between;
      border: 2px solid #e2e8f0;
    }
    .header { background: #09090b; border-bottom: 5px solid ${accent}; color: #fff; padding: 32px 24px 28px; }
    .logo-img { width: 72px; height: 72px; border-radius: 16px; object-fit: cover; border: 2px solid rgba(255,255,255,0.2); margin-bottom: 10px; }
    h1 { margin: 0; font-size: 28px; font-weight: 800; letter-spacing: -0.02em; }
    .sub { margin: 8px 0 0; opacity: 0.85; font-size: 14px; }
    .body { padding: 28px 24px; }
    .cta { font-size: 22px; font-weight: 800; color: #09090b; margin: 0 0 8px; }
    .desc { font-size: 14px; color: #52525b; margin: 0 0 22px; line-height: 1.5; }
    .qr-box {
      display: inline-block; padding: 14px; border: 3px solid ${accent};
      border-radius: 20px; background: #fff;
    }
    .qr-box svg { display: block; width: 240px; height: 240px; }
    .steps {
      display: flex; justify-content: center; gap: 16px; margin-top: 22px;
      font-size: 13px; color: #3f3f46; font-weight: 700;
    }
    .footer {
      background: #fafafa; padding: 16px 20px; border-top: 1px solid #e4e4e7;
      font-size: 12px; color: #52525b;
    }
    .print-btn {
      position: fixed; bottom: 20px; right: 20px; background: #09090b; color: #fff;
      border: none; padding: 14px 22px; border-radius: 12px; font-size: 15px;
      font-weight: 700; cursor: pointer; box-shadow: 0 8px 24px rgba(0,0,0,0.2);
    }
    @media print {
      body { background: #fff; padding: 0; }
      .poster { box-shadow: none; border: none; width: 100%; }
      .print-btn { display: none; }
    }
  </style>
</head>
<body>
  <div class="poster">
    <div class="header">
      ${logoUrl ? `<img class="logo-img" src="${escapeHtml(logoUrl)}" alt="Logo" />` : ''}
      <h1>${escapeHtml(business.name)}</h1>
      <p class="sub">${escapeHtml(business.tagline || '')}</p>
    </div>
    <div class="body">
      <p class="cta">Sıra Beklemeden Online Randevu Alın</p>
      <p class="desc">Telefon kameranızı aşağıdaki QR koda okutun,<br/>yapılacak işlemi ve saatinizi 30 saniyede seçin.</p>
      <div class="qr-box">${qrSvg}</div>
      <div class="steps">
        <span>1. İşlem Seç</span>
        <span>•</span>
        <span>2. Saat Seç</span>
        <span>•</span>
        <span>3. Onayla</span>
      </div>
    </div>
    <div class="footer">
      <div><strong>${escapeHtml(business.phone || '')}</strong> · ${escapeHtml(business.address || '')}</div>
    </div>
  </div>
  <button class="print-btn" onclick="window.print()">Yazdır / PDF Kaydet</button>
</body>
</html>`);
  win.document.close();
}
