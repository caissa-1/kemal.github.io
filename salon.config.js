/**
 * ============================================================================
 * SALON AYARLARI — YENİ BİR KUAFÖR DEMOSU İÇİN SADECE BU DOSYAYI DÜZENLE!
 * ============================================================================
 * 1) Salon adı, semt, telefon, WhatsApp, Instagram ve adresi güncelle.
 * 2) Hizmetleri, süreleri (dakika) ve fiyatları düzenle.
 * 3) Ekip üyelerini ve çalışma saatlerini güncelle.
 * 4) İstersen assets/ klasöründeki görselleri salonun kendi fotoğraflarıyla değiştir.
 */
window.SALON_CONFIG = {
  brand: {
    name: 'Hair Saloon',
    district: 'Çukurova',
    city: 'Adana',
    locationLabel: 'Çukurova, Adana',
    footerCopy: '© 2026 ***',
    tagline: 'Saç Tasarım & Renk Atölyesi',
  },

  contact: {
    // 05xx veya 905xx formatında yazabilirsin, otomatik düzeltilir.
    whatsapp: '903220000000',
    phoneDisplay: '0322 000 00 00',
    phoneTel: '+903220000000',
    instagramHandle: '@****',
    instagramUrl: 'https://instagram.com',
    addressLine1: '*** Mah., *** Sok. No: **',
    addressLine2: 'Çukurova / Adana',
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Cukurova+Adana',
  },

  // Randevu takvimi saat aralığı (10:00 - 19:00) ve ileriye dönük kaç gün açık olacağı
  bookingSettings: {
    startHour: 10,
    endHour: 19,
    maxDaysAhead: 30,
    // 'stylist': Her uzman kendi saatini ayrı tutar (seçili uzmanın onaylı saatleri kırmızı Dolu olur).
    // 'salon': Onaylanan her randevu tüm salon için o saati kapatır.
    slotMode: 'stylist',
  },

  // DİKKAT: Bu klasör canlı siteye bağlıdır. Yeni bir kuaför için kuafor-sablon
  // klasöründen kopya alın; başka işletmeye aynı Supabase anahtarlarını TAŞIMAYIN.
  supabase: {
    url: '',
    anonKey: '',
  },

  // Canlı "Şu an açık / kapalı" hesabı için haftalık saatler (0=Pazar, 1=Pazartesi ... 6=Cumartesi)
  schedule: {
    0: { open: '11:00', close: '18:00' },
    1: null, // Pazartesi kapalı
    2: { open: '09:30', close: '20:00' },
    3: { open: '09:30', close: '20:00' },
    4: { open: '09:30', close: '20:00' },
    5: { open: '09:30', close: '20:00' },
    6: { open: '09:30', close: '20:00' },
  },

  // Saatler tablosunda görünecek satırlar
  hoursDisplay: [
    { days: 'Salı – Cumartesi', time: '09:30 – 20:00', dayIndexes: [2, 3, 4, 5, 6] },
    { days: 'Pazar', time: '11:00 – 18:00', dayIndexes: [0] },
    { days: 'Pazartesi', time: 'Kapalı', dayIndexes: [1], closed: true },
  ],

  // Üstteki kompakt 3'lü galeri şeridi + tıklandığında tam ekran lightbox
  gallery: [
    {
      src: 'assets/atelier-interior.jpg',
      alt: 'Gün ışığı alan minimalist traverten ve ceviz detaylı atölye iç mekanı',
      caption: 'Çukurova Atölye · Sakin ve gün ışığı alan 2 koltuklu düzen',
    },
    {
      src: 'assets/hero-editorial.jpg',
      alt: 'Doğal kahve tonlarında yumuşak balyajlı dalgalı saç',
      caption: 'Doğal Işıltı & Hareketli Kesim',
    },
    {
      src: 'assets/lookbook-cut.jpg',
      alt: 'Dokulu kestane rengi Parisian bob saç kesimi',
      caption: 'Parisian Textured Bob · Kuru Kesim',
    },
    {
      src: 'assets/lookbook-color.jpg',
      alt: 'Gün ışığında sıcak bakır ve karamel tonlarında dalgalı saç',
      caption: 'Sıcak Bakır & Karamel · AirTouch Geçiş',
    },
    {
      src: 'assets/ritual-care.jpg',
      alt: 'Traverten tezgah üzerinde botanik bakım yağları ve keten havlu',
      caption: 'Amonyaksız & Botanik Bakım Ritüelleri',
    },
  ],

  categories: [
    { id: 'tumu', label: 'Tümü' },
    { id: 'kesim', label: 'Kesim & Şekillendirme' },
    { id: 'renk', label: 'Renklendirme' },
    { id: 'bakim', label: 'Bakım Ritüelleri' },
    { id: 'ozel', label: 'Özel Gün' },
  ],

  services: [
    {
      id: 'tasarim-kesim',
      category: 'kesim',
      name: 'Hizmet 1',
      durationMin: 60,
      price: '2.200 ₺',
      shortDesc: 'xxxx',
      fullDesc: 'xxxx',
    },
    {
      id: 'bob-revizyon',
      category: 'kesim',
      name: 'Hizmet 2',
      durationMin: 60,
      price: '2.400 ₺',
      shortDesc: 'xxxx',
      fullDesc: 'xxxx',
    },
    {
      id: 'dogal-fon',
      category: 'kesim',
      name: 'Hizmet 3',
      durationMin: 45,
      price: '950 ₺',
      shortDesc: 'xxxx',
      fullDesc: 'xxxx',
    },
    {
      id: 'airtouch-balyaj',
      category: 'renk',
      name: 'Hizmet 4',
      durationMin: 180,
      price: '7.500 ₺+',
      shortDesc: 'xxxx',
      fullDesc: 'xxxx',
    },
    {
      id: 'amonyaksiz-dip',
      category: 'renk',
      name: 'Hizmet 5',
      durationMin: 75,
      price: '2.600 ₺',
      shortDesc: 'xxxx',
      fullDesc: 'xxxx',
    },
    {
      id: 'gloss-ton',
      category: 'renk',
      name: 'Hizmet 6',
      durationMin: 50,
      price: '2.400 ₺',
      shortDesc: 'xxxx',
      fullDesc: 'xxxx',
    },
    {
      id: 'sac-derisi-terapi',
      category: 'bakim',
      name: 'Hizmet 7',
      durationMin: 45,
      price: '1.750 ₺',
      shortDesc: 'xxxx',
      fullDesc: 'xxxx',
    },
    {
      id: 'bag-onarici-bakim',
      category: 'bakim',
      name: 'Hizmet 8',
      durationMin: 50,
      price: '2.400 ₺',
      shortDesc: 'xxxx',
      fullDesc: 'xxxx',
    },
    {
      id: 'gelin-ozel-gun',
      category: 'ozel',
      name: 'Hizmet 9',
      durationMin: 60,
      price: '2.800 ₺',
      shortDesc: 'xxxx',
      fullDesc: 'xxxx',
    },
  ],

  team: [
    {
      id: 'x',
      name: 'X',
      initials: 'X',
      role: 'Kurucu · Art Director',
      specialty: 'Tasarım kesim & form',
    },
    {
      id: 'y',
      name: 'Y',
      initials: 'Y',
      role: 'Renk Uzmanı',
      specialty: 'Renklendirme & bakım',
    },
    {
      id: 'z',
      name: 'Z',
      initials: 'Z',
      role: 'Kıdemli Stilist',
      specialty: 'Şekillendirme & ritüel',
    },
  ],
};
