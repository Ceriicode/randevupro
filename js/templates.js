// 5 Sektör Şablonu ve Silivri Demo İşletmeleri

export const SECTORS = {
  sanayi: {
    id: 'sanayi',
    name: 'Oto Servis & Sanayi',
    shortName: 'Oto Sanayi',
    icon: '🔧',
    color: '#ea580c',
    colorDark: '#c2410c',
    bgTint: '#fff7ed',
    staffLabel: 'Usta / Lift',
    customerExtraFields: [
      { key: 'plate', label: 'Araç Plakası', placeholder: 'Örn: 34 ABC 123', required: true, uppercase: true },
      { key: 'vehicle', label: 'Araç Marka / Model / Yıl', placeholder: 'Örn: VW Passat 2019 1.6 TDI', required: true },
      { key: 'km', label: 'Güncel Kilometre (Opsiyonel)', placeholder: 'Örn: 128.500 km', required: false }
    ],
    readyMessageLabel: 'Aracınız Hazır (WP)',
    readyMessageTemplate: (b, a) =>
      `Merhaba ${a.customerName}, ${a.extra?.plate ? a.extra.plate + ' plakalı ' : ''}aracınızın ${a.services.map(s => s.name).join(', ')} işlemleri tamamlandı. ${b.name} olarak teslim almaya bekleriz.`,
    defaultStaff: ['Ahmet Usta', 'Murat Usta', 'Fark Etmez'],
    defaultServices: [
      { id: 's1', name: 'Periyodik Yağ & Filtre Bakımı', duration: 60, price: 2500, category: 'Periyodik Bakım' },
      { id: 's2', name: 'Fren Balata & Disk Değişimi', duration: 90, price: 3200, category: 'Fren & Güvenlik' },
      { id: 's3', name: 'Bilgisayarlı Arıza Tespiti', duration: 30, price: 600, category: 'Teşhis' },
      { id: 's4', name: 'Klima Gaz Dolumu & Bakımı', duration: 45, price: 1500, category: 'Klima' },
      { id: 's5', name: 'Ön Takım & Rot Balans Kontrolü', duration: 60, price: 1200, category: 'Yürüyen Aksam' },
      { id: 's6', name: 'Triger Seti Değişimi', duration: 180, price: 7500, category: 'Ağır Bakım' },
      { id: 's7', name: 'Akü & Şarj Sistemi Kontrolü', duration: 30, price: 400, category: 'Elektrik' }
    ]
  },

  otoyikama: {
    id: 'otoyikama',
    name: 'Oto Yıkama & Detailing',
    shortName: 'Oto Yıkama',
    icon: '🚿',
    color: '#0284c7',
    colorDark: '#0369a1',
    bgTint: '#f0f9ff',
    staffLabel: 'İstasyon / Ekip',
    customerExtraFields: [
      { key: 'plate', label: 'Araç Plakası', placeholder: 'Örn: 34 SLV 59', required: true, uppercase: true },
      { key: 'vehicle', label: 'Araç Tipi / Model', placeholder: 'Örn: SUV - Chery Tiggo 7', required: true }
    ],
    readyMessageLabel: 'Aracınız Hazır (WP)',
    readyMessageTemplate: (b, a) =>
      `Merhaba ${a.customerName}, ${a.extra?.plate ? a.extra.plate + ' plakalı ' : ''}aracınızın yıkama/bakım işlemi bitti ve teslime hazır! ${b.name} olarak iyi günler dileriz.`,
    defaultStaff: ['İstasyon 1', 'İstasyon 2', 'Detailing Odası'],
    defaultServices: [
      { id: 'y1', name: 'İç & Dış Detaylı Yıkama', duration: 45, price: 500, category: 'Yıkama' },
      { id: 'y2', name: 'VIP Köpük & Hızlı Cila', duration: 60, price: 850, category: 'Yıkama' },
      { id: 'y3', name: 'Detaylı İç Kuaför & Koltuk Yıkama', duration: 180, price: 3200, category: 'Detailing' },
      { id: 'y4', name: 'Pasta Cila & Boya Koruma', duration: 240, price: 5500, category: 'Detailing' },
      { id: 'y5', name: 'Seramik Kaplama', duration: 360, price: 12000, category: 'Koruma' },
      { id: 'y6', name: 'Motor Temizliği & Koruma', duration: 45, price: 750, category: 'Ekstra' },
      { id: 'y7', name: 'Far Temizliği & Parlatma', duration: 45, price: 900, category: 'Ekstra' }
    ]
  },

  berber: {
    id: 'berber',
    name: 'Berber & Erkek Kuaförü',
    shortName: 'Berber',
    icon: '✂️',
    color: '#b45309',
    colorDark: '#92400e',
    bgTint: '#fffbeb',
    staffLabel: 'Usta Seçimi',
    customerExtraFields: [],
    readyMessageLabel: 'Sıranız Geldi (WP)',
    readyMessageTemplate: (b, a) =>
      `Merhaba ${a.customerName}, ${b.name} olarak randevunuz için hazırız. Bekliyoruz!`,
    defaultStaff: ['Mehmet Usta', 'Emre Usta', 'Fark Etmez'],
    defaultServices: [
      { id: 'b1', name: 'Saç Kesimi', duration: 30, price: 350, category: 'Kesim' },
      { id: 'b2', name: 'Sakal Tıraşı & Şekillendirme', duration: 20, price: 200, category: 'Sakal' },
      { id: 'b3', name: 'Saç + Sakal + Yıkama', duration: 45, price: 500, category: 'Paket' },
      { id: 'b4', name: 'Cilt Bakımı & Buhar Maskesi', duration: 30, price: 350, category: 'Bakım' },
      { id: 'b5', name: 'Damat Tıraşı VIP Paket', duration: 90, price: 2500, category: 'Özel' }
    ]
  },

  guzellik: {
    id: 'guzellik',
    name: 'Güzellik Merkezi & Kadın Kuaförü',
    shortName: 'Güzellik',
    icon: '✨',
    color: '#be185d',
    colorDark: '#9d174d',
    bgTint: '#fdf2f8',
    staffLabel: 'Uzman Seçimi',
    customerExtraFields: [],
    readyMessageLabel: 'Hoş Geldiniz / Hatırlat',
    readyMessageTemplate: (b, a) =>
      `Merhaba ${a.customerName}, ${b.name} randevunuz (${a.date} saat ${a.time}) için sizi bekliyoruz.`,
    defaultStaff: ['Selin Hanım', 'Buse Hanım', 'Fark Etmez'],
    defaultServices: [
      { id: 'g1', name: 'Protez Tırnak / Kalıcı Oje', duration: 60, price: 850, category: 'El & Ayak' },
      { id: 'g2', name: 'Hydrafacial Cilt Bakımı', duration: 60, price: 1500, category: 'Cilt Bakımı' },
      { id: 'g3', name: 'Lazer Epilasyon Seansı', duration: 45, price: 1200, category: 'Epilasyon' },
      { id: 'g4', name: 'Kirpik Lifting & Kaş Laminasyon', duration: 60, price: 900, category: 'Kaş & Kirpik' },
      { id: 'g5', name: 'Saç Kesim & Fön', duration: 60, price: 700, category: 'Saç' },
      { id: 'g6', name: 'İpek Kirpik Uygulaması', duration: 90, price: 1300, category: 'Kaş & Kirpik' }
    ]
  },

  saglik: {
    id: 'saglik',
    name: 'Pilates / Klinik / Diyetisyen',
    shortName: 'Sağlık & Pilates',
    icon: '🌿',
    color: '#059669',
    colorDark: '#047857',
    bgTint: '#ecfdf5',
    staffLabel: 'Eğitmen / Uzman',
    customerExtraFields: [
      { key: 'visitType', label: 'Görüşme Tipi', placeholder: 'Örn: İlk Görüşme / Kontrol / 8 Derslik Paket', required: false }
    ],
    readyMessageLabel: 'Seans Hatırlat (WP)',
    readyMessageTemplate: (b, a) =>
      `Merhaba ${a.customerName}, ${b.name} randevunuz (${a.date} saat ${a.time}) yaklaşıyor. Görüşmek üzere!`,
    defaultStaff: ['Dyt. Zeynep Kaya', 'Uzm. Elif Demir', 'Fark Etmez'],
    defaultServices: [
      { id: 'h1', name: 'Reformer Pilates Birebir Ders', duration: 50, price: 900, category: 'Pilates' },
      { id: 'h2', name: 'İlk Beslenme Değerlendirmesi', duration: 45, price: 1200, category: 'Diyetisyen' },
      { id: 'h3', name: 'Haftalık Kontrol & Vücut Analizi', duration: 25, price: 600, category: 'Diyetisyen' },
      { id: 'h4', name: 'Diş Taşı Temizliği & Muayene', duration: 40, price: 1500, category: 'Klinik' },
      { id: 'h5', name: 'Fizyoterapi Seansı', duration: 50, price: 1400, category: 'Klinik' }
    ]
  }
};

function todayISO(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createSeedData() {
  const businesses = [
    {
      id: 'biz-sanayi-1',
      slug: 'usta-eller-oto',
      name: 'Usta Eller Oto Servis',
      sector: 'sanayi',
      sectorName: 'Oto Servis & Sanayi',
      tagline: 'Silivri Sanayi — Periyodik Bakım, Fren, Mekanik & Arıza Tespit',
      phone: '0532-555-01-34',
      address: 'Silivri Sanayi Sitesi B Blok No:14, Silivri / İstanbul',
      location: { lat: 41.0786, lng: 28.2572 },
      mapsUrl: 'https://www.google.com/maps/dir/?api=1&destination=41.0786,28.2572',
      branding: { logo: '', banner: '', bgImage: '', theme: 'light', bgColor: '#fafafa', accentColor: '#ea580c' },
      customFields: [
        { key: 'plate', label: 'Araç Plakası', placeholder: 'Örn: 34 ABC 123', inputType: 'mixed', minLength: 5, maxLength: 12, required: true, uppercase: true },
        { key: 'vehicle', label: 'Araç Marka / Model / Yıl', placeholder: 'Örn: VW Passat 2019 1.6 TDI', inputType: 'mixed', minLength: 3, maxLength: 50, required: true, uppercase: false },
        { key: 'km', label: 'Güncel Kilometre (Opsiyonel)', placeholder: 'Örn: 128500', inputType: 'number', minLength: '', maxLength: 7, required: false, uppercase: false }
      ],
      pin: '1234',
      active: true,
      showPrices: true,
      workHours: { start: '08:30', end: '19:00', breakStart: '12:30', breakEnd: '13:30', slotMinutes: 30, bufferMinutes: 10, closedDays: [0] }, // 0 = Pazar
      staff: [...SECTORS.sanayi.defaultStaff],
      services: SECTORS.sanayi.defaultServices.map(s => ({ ...s })),
      createdAt: new Date().toISOString()
    },
    {
      id: 'biz-yikama-1',
      slug: 'silivri-pro-detailing',
      name: 'Silivri Pro Detailing',
      sector: 'otoyikama',
      sectorName: 'Oto Yıkama & Detailing',
      branding: { logo: '', banner: '', bgImage: '', theme: 'dark', bgColor: '#09090b', accentColor: '#0284c7' },
      tagline: 'İç Dış Yıkama, Pasta Cila, Seramik Kaplama & Oto Kuaför',
      phone: '0533-555-02-34',
      address: 'Alipaşa Mah. E-5 Yan Yol No:42, Silivri / İstanbul',
      location: { lat: 41.0842, lng: 28.2345 },
      mapsUrl: 'https://www.google.com/maps/dir/?api=1&destination=41.0842,28.2345',
      customFields: [
        { key: 'plate', label: 'Araç Plakası', placeholder: 'Örn: 34 SLV 59', inputType: 'mixed', minLength: 5, maxLength: 12, required: true, uppercase: true },
        { key: 'vehicle', label: 'Araç Tipi / Model', placeholder: 'Örn: SUV - Chery Tiggo 7', inputType: 'mixed', minLength: 3, maxLength: 50, required: true, uppercase: false }
      ],
      pin: '1234',
      active: true,
      showPrices: true,
      workHours: { start: '09:00', end: '20:00', breakStart: '', breakEnd: '', slotMinutes: 30, bufferMinutes: 10, closedDays: [] },
      staff: [...SECTORS.otoyikama.defaultStaff],
      services: SECTORS.otoyikama.defaultServices.map(s => ({ ...s })),
      createdAt: new Date().toISOString()
    },
    {
      id: 'biz-berber-1',
      slug: 'piri-mehmet-berber',
      name: 'Piri Mehmet Bey Berber',
      sector: 'berber',
      tagline: 'Silivri Çarşı — Randevulu Modern Erkek Kuaförü',
      phone: '0535 555 03 34',
      address: 'Piri Mehmet Paşa Mah. Başkomutan Cad. No:18, Silivri',
      mapsUrl: 'https://maps.google.com/?q=Piri+Mehmet+Pasa+Silivri',
      pin: '1234',
      active: true,
      showPrices: true,
      workHours: { start: '09:00', end: '21:00', breakStart: '', breakEnd: '', slotMinutes: 30, bufferMinutes: 5, closedDays: [0] },
      staff: [...SECTORS.berber.defaultStaff],
      services: SECTORS.berber.defaultServices.map(s => ({ ...s })),
      createdAt: new Date().toISOString()
    },
    {
      id: 'biz-guzellik-1',
      slug: 'aura-guzellik-silivri',
      name: 'Aura Güzellik Silivri',
      sector: 'guzellik',
      branding: { logo: '', banner: '', bgImage: '', theme: 'warm', bgColor: '#f6f1ea', accentColor: '#be185d' },
      tagline: 'Cilt Bakımı, Protez Tırnak, Lazer & Kirpik Tasarım',
      phone: '0536 555 04 34',
      address: 'Mimar Sinan Mah. Sahil Cad. No:26/2, Silivri',
      mapsUrl: 'https://maps.google.com/?q=Mimar+Sinan+Silivri',
      pin: '1234',
      active: true,
      showPrices: true,
      workHours: { start: '09:30', end: '19:30', breakStart: '13:00', breakEnd: '13:30', slotMinutes: 30, bufferMinutes: 10, closedDays: [0] },
      staff: [...SECTORS.guzellik.defaultStaff],
      services: SECTORS.guzellik.defaultServices.map(s => ({ ...s })),
      createdAt: new Date().toISOString()
    },
    {
      id: 'biz-saglik-1',
      slug: 'selimpasa-reformer',
      name: 'Selimpaşa Reformer & Sağlık',
      sector: 'saglik',
      tagline: 'Reformer Pilates, Beslenme Danışmanlığı & Fizyoterapi',
      phone: '0537 555 05 34',
      address: 'Selimpaşa Merkez Mah. Halaskargazi Cad. No:9, Silivri',
      mapsUrl: 'https://maps.google.com/?q=Selimpasa+Silivri',
      pin: '1234',
      active: true,
      showPrices: true,
      workHours: { start: '09:00', end: '20:00', breakStart: '12:30', breakEnd: '13:30', slotMinutes: 30, bufferMinutes: 10, closedDays: [0] },
      staff: [...SECTORS.saglik.defaultStaff],
      services: SECTORS.saglik.defaultServices.map(s => ({ ...s })),
      createdAt: new Date().toISOString()
    }
  ];

  const today = todayISO(0);
  const tomorrow = todayISO(1);

  const appointments = [
    {
      id: 'apt-101',
      bookingCode: 'RND-4812',
      businessId: 'biz-sanayi-1',
      customerName: 'Hakan Yılmaz',
      customerPhone: '0532 411 22 33',
      date: today,
      time: '10:00',
      staff: 'Ahmet Usta',
      services: [
        { id: 's1', name: 'Periyodik Yağ & Filtre Bakımı', duration: 60, price: 2500 },
        { id: 's3', name: 'Bilgisayarlı Arıza Tespiti', duration: 30, price: 600 }
      ],
      totalDuration: 90,
      totalPrice: 3100,
      extra: { plate: '34 KLM 842', vehicle: 'VW Golf 2020 1.5 TSI', km: '94.200 km' },
      note: 'Motor ikaz lambası ara sıra yanıyor, ona da bakılsın.',
      status: 'in_progress',
      createdAt: new Date().toISOString()
    },
    {
      id: 'apt-102',
      bookingCode: 'RND-5190',
      businessId: 'biz-sanayi-1',
      customerName: 'Serkan Demir',
      customerPhone: '0542 612 88 90',
      date: today,
      time: '14:00',
      staff: 'Murat Usta',
      services: [
        { id: 's2', name: 'Fren Balata & Disk Değişimi', duration: 90, price: 3200 }
      ],
      totalDuration: 90,
      totalPrice: 3200,
      extra: { plate: '59 SLV 190', vehicle: 'Fiat Egea 2021 1.3 Multijet', km: '78.000 km' },
      note: 'Ön frenlerden ses geliyor.',
      status: 'confirmed',
      createdAt: new Date().toISOString()
    },
    {
      id: 'apt-103',
      bookingCode: 'RND-6345',
      businessId: 'biz-sanayi-1',
      customerName: 'Oğuzhan Kaya',
      customerPhone: '0533 901 44 55',
      date: tomorrow,
      time: '09:30',
      staff: 'Fark Etmez',
      services: [
        { id: 's4', name: 'Klima Gaz Dolumu & Bakımı', duration: 45, price: 1500 }
      ],
      totalDuration: 45,
      totalPrice: 1500,
      extra: { plate: '34 TRT 345', vehicle: 'Renault Megane 2018', km: '145.000 km' },
      note: '',
      status: 'pending',
      createdAt: new Date().toISOString()
    },
    {
      id: 'apt-201',
      bookingCode: 'RND-2099',
      businessId: 'biz-yikama-1',
      customerName: 'Burak Aydın',
      customerPhone: '0535 777 12 34',
      date: today,
      time: '11:30',
      staff: 'İstasyon 1',
      services: [
        { id: 'y1', name: 'İç & Dış Detaylı Yıkama', duration: 45, price: 500 },
        { id: 'y6', name: 'Motor Temizliği & Koruma', duration: 45, price: 750 }
      ],
      totalDuration: 90,
      totalPrice: 1250,
      extra: { plate: '34 SLV 99', vehicle: 'SUV - Hyundai Tucson' },
      note: '',
      status: 'confirmed',
      createdAt: new Date().toISOString()
    },
    {
      id: 'apt-301',
      bookingCode: 'RND-3045',
      businessId: 'biz-berber-1',
      customerName: 'Kaan Özkan',
      customerPhone: '0538 333 45 67',
      date: today,
      time: '16:00',
      staff: 'Mehmet Usta',
      services: [
        { id: 'b3', name: 'Saç + Sakal + Yıkama', duration: 45, price: 500 }
      ],
      totalDuration: 45,
      totalPrice: 500,
      extra: {},
      note: '',
      status: 'confirmed',
      createdAt: new Date().toISOString()
    },
    {
      id: 'apt-401',
      bookingCode: 'RND-4011',
      businessId: 'biz-guzellik-1',
      customerName: 'Melis Arslan',
      customerPhone: '0539 222 11 00',
      date: today,
      time: '13:30',
      staff: 'Selin Hanım',
      services: [
        { id: 'g1', name: 'Protez Tırnak / Kalıcı Oje', duration: 60, price: 850 },
        { id: 'g4', name: 'Kirpik Lifting & Kaş Laminasyon', duration: 60, price: 900 }
      ],
      totalDuration: 120,
      totalPrice: 1750,
      extra: {},
      note: 'Pastel tonlar tercih ediyorum.',
      status: 'pending',
      createdAt: new Date().toISOString()
    }
  ];

  return { businesses, appointments };
}
