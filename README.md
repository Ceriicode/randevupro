# RandevuPro — Silivri Çok Sektörlü Akıllı Randevu Sistemi

Tamamen ücretsiz çalışabilen, sıfır bağımlılıklı, mobil öncelikli (PWA) ve çok işletmeli randevu sistemi.

## İçerdiği 5 Hazır Sektör Şablonu
1. **Oto Servis & Sanayi** (`sanayi`) — Yağ değişimi, fren bakımı, arıza tespit + otomatik **Araç Plakası / Marka-Model / KM** alanları + *"Aracınız Hazır"* WhatsApp butonu.
2. **Oto Yıkama & Detailing** (`otoyikama`) — İç/dış yıkama, pasta cila, seramik kaplama + **Plaka & Araç Tipi**.
3. **Berber & Erkek Kuaförü** (`berber`) — Usta seçimi + hızlı saat slotları.
4. **Güzellik Merkezi & Kadın Kuaförü** (`guzellik`) — Uzman seçimi, çoklu işlem.
5. **Pilates / Klinik / Diyetisyen** (`saglik`) — Görüşme tipi + seans hatırlatma.

## Varsayılan Giriş Şifreleri
- **Süper Admin (`#/admin`):** `1453`
- **Demo Esnaf Panelleri (`#/panel/<slug>`):** `1234`

## Ücretsiz GitHub Pages ile Yayınlama
`app/` klasörü doğrudan statik site olarak çalışır (build gerekmez). GitHub Pages'te yayınlandığında her telefondan açılır.

## Gerçek Müşteriye Satınca Ücretsiz Çoklu Cihaz (Supabase) Geçişi
1. [supabase.com](https://supabase.com) üzerinden ücretsiz hesap ve proje aç (0 TL).
2. Sol menüden **SQL Editor**'a gir ve `supabase-schema.sql` dosyasının içeriğini yapıştırıp **Run** de.
3. **Project Settings → API** altından `Project URL` ve `anon public` anahtarını kopyala.
4. İstersen `#/admin` → **Ücretsiz Bulut & Yedek** sekmesinden yapıştır (veya tüm cihazlarda sabit olsun diye `app/js/store.js` içindeki `DEFAULT_CLOUD_CONFIG` alanına yazıp GitHub'a push et).
