# RandevuPro v2 — Silivri Çok Sektörlü Akıllı Randevu Sistemi

Tamamen ücretsiz çalışabilen, sıfır bağımlılıklı, mobil öncelikli (PWA) ve çok işletmeli randevu sistemi.

## v2 Güvenlik ve Mimari Yükseltmeleri (Açık Kaynak Best Practices)
- **KVKK & Sıkı Supabase RLS (`supabase-schema.sql`):** Müşteriler yalnızca anonim dolu saat aralıklarını (`get_busy_slots`) görür; telefon, ad, plaka ve işletme PIN'leri dışarıdan asla okunamaz.
- **Postgres Seviyesinde Çifte Randevu Engeli (`btree_gist`):** İki müşteri aynı anda aynı saati seçse bile `prevent_double_booking` kısıtı çakışmayı fiziksel olarak engeller.
- **%100 Çevrimdışı Vektörel SVG QR Kod:** Harici API bağımlılığı kaldırıldı; MIT lisanslı `datalog/qrcode-generator` projeye gömüldü.
- **Öğle Molası + Tampon Süre (Buffer) + Kapalı Günler:** Cal.com / Easy!Appointments standardında mola ve işlem arası hazırlık payı.
- **Randevu Takip Kodu (`RND-XXXX`), Gelmedi (No-Show) Uyarısı, Spam Koruması (Honeypot + Hız Sınırı) ve PWA Service Worker (`sw.js`).**

## İçerdiği 5 Hazır Sektör Şablonu
1. **Oto Servis & Sanayi** (`sanayi`) — Yağ değişimi, fren bakımı, arıza tespit + otomatik **Araç Plakası / Marka-Model / KM** alanları + *"Aracınız Hazır"* WhatsApp butonu.
2. **Oto Yıkama & Detailing** (`otoyikama`) — İç/dış yıkama, pasta cila, seramik kaplama + **Plaka & Araç Tipi**.
3. **Berber & Erkek Kuaförü** (`berber`) — Usta seçimi + hızlı saat slotları.
4. **Güzellik Merkezi & Kadın Kuaförü** (`guzellik`) — Uzman seçimi, çoklu işlem.
5. **Pilates / Klinik / Diyetisyen** (`saglik`) — Görüşme tipi + seans hatırlatma.

## Girişler
- **Yönetici (`#/admin`):** PIN herkese açık yazılmaz; `supabase-v3.0.1.sql` çalışınca sonuç tablosunda görünür, panelden değiştirilir.
- **Örnek esnaf panelleri (`#/panel/<slug>`):** `1234` (yalnız demo dükkanlar; gerçek dükkanda kullanma).

## Gerçek Müşteriye Satınca Ücretsiz Çoklu Cihaz (Supabase) Geçişi
1. [supabase.com](https://supabase.com) üzerinden ücretsiz hesap ve proje aç (0 TL).
2. Sol menüden **SQL Editor**'a gir ve `supabase-schema.sql` dosyasının tamamını yapıştırıp **Run** de. Sonra aynısını `supabase-v3.0.1.sql` için yap.
3. **Project Settings → API** altından `Project URL` ve `anon public` anahtarını kopyala.
4. `#/admin` → **Ücretsiz Bulut & Yedek** sekmesinden yapıştır (veya tüm cihazlarda sabit olsun diye `app/js/store.js` içindeki `DEFAULT_CLOUD_CONFIG` alanına yazıp GitHub'a push et).
