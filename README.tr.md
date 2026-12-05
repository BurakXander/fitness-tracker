# 💪 FitTrack - Personal Health and Fitness Tracker

🇬🇧 [English version](./README.md)

CENG 475 dersi için geliştirilen kişisel sağlık ve fitness takip uygulaması. Kullanıcılar antrenmanlarını, beslenmelerini ve hedeflerini kaydeder; ilerlemelerini grafiklerle izler. Yöneticiler kullanıcıları yönetir ve kişisel tavsiyeler yazar.

## Özellikler

- **Kayıt / giriş:** E-posta ve şifre ile kayıt, giriş, şifre sıfırlama (Supabase Auth).
- **Aktivite takibi:** Antrenman ekleme, düzenleme, silme; yakılan kalori (boş bırakılırsa otomatik hesaplanır); CSV dışa aktarma.
- **Beslenme (diyet) kaydı:** Haftalık görünümde öğün kaydı, yiyecek veritabanı, kendi yiyeceklerini ekleme, favoriler, kalori ve makro (protein/yağ/karbonhidrat) değerleri; CSV dışa aktarma.
- **Hedefler:** Hedef oluşturma, ilerleme güncelleme, süresi dolan hedef uyarısı.
- **İlerleme raporları:** Kilo, kalori ve aktivite grafikleri (Recharts), kilo kaydı.
- **Giyilebilir cihazlar:** Fitbit, Apple Watch, Garmin ve Samsung Galaxy Watch için simülasyon. Senkronizasyon rastgele örnek aktiviteler oluşturur; gerçek cihazlara veya API'lerine bağlanmaz.
- **Ana sayfa:** Günlük özet, VKİ, günlük kalori ihtiyacı (Mifflin-St Jeor) ve koçtan gelen tavsiyeler.
- **Admin paneli:** Kullanıcı rollerini değiştirme, aktivite kayıtlarını yönetme, kullanıcılara kişisel tavsiye yazma.

## Kullanıcı rolleri

| Rol | Yetkiler |
|---|---|
| `user` | Kendi profilini, aktivitelerini, yemeklerini, hedeflerini, kilo kayıtlarını ve simüle edilen cihazlarını yönetir. |
| `admin` | Kullanıcıların rolünü değiştirir, aktivite kayıtlarını yönetir, tavsiye ekler/siler. Admin paneline yalnızca bu rol girebilir. |

Rol bilgisi `profiles.role` alanında tutulur. Sayfa erişimi `ProtectedRoute` bileşeniyle kontrol edilir.

## Kullanılan teknolojiler

- React 19, React Router, Vite
- HTML, CSS, JavaScript
- Recharts (grafikler)
- Supabase (kimlik doğrulama ve veritabanı)

## Kurulum ve çalıştırma

Gereksinim: [Node.js](https://nodejs.org) (güncel LTS) ve bir [Supabase](https://supabase.com) projesi.

1. Proje klasöründe bağımlılıkları kurun:

   ```bash
   npm install
   ```

2. Proje kök klasöründe `.env.local` dosyası oluşturup Supabase bilgilerinizi yazın (Supabase panelinde **Project Settings → API**). Tırnak kullanmayın:

   ```env
   VITE_SUPABASE_URL=https://proje-id.supabase.co
   VITE_SUPABASE_ANON_KEY=anon_veya_publishable_anahtar
   ```

   `service_role` anahtarını kullanmayın ve `.env.local` dosyasını GitHub'a yüklemeyin (`.gitignore` bunu zaten dışarıda bırakır).

3. Supabase projesinde aşağıdaki tabloların bulunması gerekir: `profiles`, `meals`, `foods`, `activities`, `goals`, `advice`, `devices`, `weight_logs`.

4. Uygulamayı başlatın ve terminalde görünen adresi (genellikle `http://localhost:5173`) açın:

   ```bash
   npm run dev
   ```

Diğer komutlar: `npm run build` (üretim derlemesi), `npm run preview` (derlemeyi önizleme), `npm run lint` (kod denetimi), `npm test` (testleri çalıştırma).

## Proje yapısı

```text
src/
  main.jsx            Uygulama girişi (ErrorBoundary, Router, AuthProvider)
  App.jsx             Sayfa rotaları
  components/         Layout, ProtectedRoute, ErrorBoundary, AddFoodSheet
  context/            AuthContext (oturum, profil, rol bilgisi)
  pages/              Login, Register, Dashboard, Activities, Meals, Goals,
                      Progress, Strategy, Devices, Profile, Admin, şifre sıfırlama sayfaları
  lib/                supabaseClient (Supabase bağlantısı)
  utils/              calculations (BMR, kalori, makro hesapları), exportCsv
  data/               foodDatabase (hazır yiyecek listesi)
```

## Nasıl çalışır?

1. `AuthProvider` oturumu dinler ve giriş yapan kullanıcının profilini (rol dahil) `profiles` tablosundan alır.
2. `ProtectedRoute` oturumu olmayanları giriş sayfasına, admin olmayanları admin sayfasından ana sayfaya yönlendirir.
3. Sayfalar verileri `supabase` istemcisiyle okur ve yazar. Kullanıcı sayfaları kendi kayıtlarını ister; admin paneli ise uygun veritabanı yetkileriyle diğer kullanıcıların kayıtlarını da ister.
4. Formlar kaydetmeden önce doğrulanır; hata ve başarı durumları uyarı kutularıyla, silme işlemleri onay penceresiyle bildirilir.

## Sağlık hesapları

Kalori, enerji harcaması ve VKİ değerleri tahmindir; tıbbi tavsiye değildir. Kişisel değerlendirme için doktora veya diyetisyene danışın. Uygulama yalnızca doğum yılını sakladığından kesin yaş hesaplanamaz: 18 yaş altında olma ihtimali varsa, 18 yaşına girilen yıl boyunca veya doğum yılı eksikse yetişkin kalori/makro hedefleri, strateji önerileri ve VKİ gizlenir. Yemek ve aktivite kaydı kullanılabilir.

## Ekip

Bu proje 3 kişilik bir ekip tarafından geliştirilmiştir. Ekip üyelerinin adlarını buraya ekleyin.
