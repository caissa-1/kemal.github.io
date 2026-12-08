# Hair Saloon — Takvimli & Yönetim Panelli Kuaför Randevu Şablonu

Farklı kuaförlere **10 dakikada özelleştirip demo linki göndermek** için hazırlanmış, sunucu/build gerektirmeyen, 1 aylık takvimli ve şifreli yönetim panelli statik web sitesi.

## Özellikler
- **Hizmet & Uzman Seçimi:** Müşteri birden fazla hizmet ve isteğe bağlı uzman seçer; sağdaki kart toplam süreyi ve tutarı anlık gösterir.
- **1 Aylık Takvim & Süreye Göre Saat Seçimi (10:00 – 19:00):**
  - Tamamı dolu günler ve onaylanmış saatler **kırmızı** görünür.
  - Seçilen hizmetlerin toplam süresine göre ardışık saat bloğu seçilir (ör. 2 saatlik işlemde 2 saatlik aralık).
  - `+90` sabit kutucuklu akıllı telefon maskesi (`532 200 55 69`) + özet kutucuğu.
- **Gizli İşletme Sahibi Paneli (`admin.html`):**
  - Ana siteden link verilmez; yalnızca `/admin.html` adresinden yetkili işletme sahibi giriş yapar.
  - Randevuları **Onayla / Düzenle / İptal Et / Manuel Ekle** ve tek tıkla **WhatsApp Teyit / Onay Bildir** özellikleri bulunur.

## Canlı Supabase Kurulumu (5 Dakika · 0 TL)
1. [supabase.com](https://supabase.com) üzerinden ücretsiz proje aç (bölge: **Frankfurt**).
2. **SQL Editor → Create a new snippet** aç, **`supabase-setup.sql`** dosyasının tamamını yapıştırıp **Run**'a bas.
3. **Authentication → Sign In / Providers → Email** içinden **"Allow new users to sign up"** seçeneğini **kapat**; **Users → Add user** ile işletme sahibinin e-posta/şifresini oluştur.
4. SQL Editor'da kendi yönetici e-postanı `admin_users` tablosuna ekle:
   ```sql
   insert into public.admin_users (user_id)
   select id from auth.users where email = 'ADMIN_EPOSTANIZ@ornek.com'
   on conflict do nothing;
   ```
5. **Project Settings → API** altındaki **Project URL** ve **Publishable / anon key** bilgilerini **`salon.config.js`** içindeki `supabase: { url, anonKey }` alanına yapıştır.

*(Önemli: Yeni bir müşteri için her zaman `supabase` alanları boş olan **`kuafor-sablon`** klasöründen kopya alın; canlı anahtarları başka müşteriye taşımayın.)*

## Testleri Çalıştırma
```bash
node --test booking.test.cjs
```

