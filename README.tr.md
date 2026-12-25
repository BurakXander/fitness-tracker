# 💪 FitTrack - Personal Health and Fitness Tracker

🇬🇧 [English version](./README.md)

CENG 475 dersi için geliştirilen kişisel sağlık ve fitness takip uygulaması. Kullanıcılar antrenmanlarını, beslenmelerini ve hedeflerini kaydeder; ilerlemelerini grafiklerle izler. Koçlar kullanıcıları izler ve tavsiye yazar; yöneticiler kullanıcıları ve aktivite kayıtlarını yönetir.

## Özellikler

- **Kayıt / giriş:** E-posta ve şifre ile kayıt, giriş, şifre sıfırlama (Supabase Auth).
- **Aktivite takibi:** Antrenman ekleme, düzenleme, silme; hız/eğim, set/tekrar ve yoğunluk bazlı kalori hesabı; **canlı antrenman modu** (set takibi ve otomatik dinlenme sayacı); hazır antrenman şablonları; CSV dışa aktarma.
- **Beslenme (diyet) kaydı:** Haftalık görünümde öğün kaydı, 180+ yiyecek veritabanı, kendi yiyeceklerini ekleme, favoriler, önceki günden öğün kopyalama, kalori ve makro (protein/yağ/karbonhidrat) değerleri; CSV dışa aktarma.
- **Hedefler:** Hedef oluşturma, ilerleme güncelleme, gerçek aktivite ve kilo kayıtlarından otomatik ilerleme önerisi, süresi dolan hedef uyarısı.
- **İlerleme ve analitik:** Kilo (trend çizgisi), enerji ve aktivite grafikleri (kendi SVG component'lerimiz); **Güç ve Kişisel Rekorlar (PR / tahmini 1RM)** ve kas grubu set dağılımı; **Haftalık Sağlık Raporu (PDF / yazdır)**.
- **Giyilebilir cihazlar:** Apple Health (`.xml`), Strava/Garmin/Apple Watch (`.gpx`, `.tcx`) ve Fitbit/genel (`.csv`) dosyalarından gerçek antrenman aktarımı (yükseklik profili ve tekrar kayıt koruması ile); ek olarak hızlı cihaz simülasyonu.
- **Ana sayfa:** Günlük/haftalık beslenme özeti, 4'lü analiz kartları, **28 günlük alışkanlık serisi (streak) ısı haritası**, VKİ ve koç tavsiyeleri.
- **Koç paneli:** Kullanıcıların antrenmanlarını izleme, pasif kullanıcıları görme, kişisel tavsiye yazma.
- **Admin paneli:** Kullanıcı rollerini değiştirme, kullanıcı ve aktivite kayıtlarını yönetme, kullanıcılara kişisel tavsiye yazma.
- **PWA desteği:** Mobil ve masaüstü tarayıcılardan uygulama olarak kurulabilir.

Giyilebilir cihaz CSV aktarımında süre dakika veya `SS:DD:ss` biçiminde (en fazla
600 dakika) bulunmalıdır. Olası tekrarların seçimi kaldırılır; kullanıcı isterse
elle seçebilir. Canlı antrenmanlar set detaylarını korur ve aynı ardışık setleri
birleştirir; eski özetlerden set değerleri geri getirilemediği için eski kayıtlar
düzeltilmeye ihtiyaç duyabilir.
Son kilo kaydı silindiğinde ayrıca düzenlenebilen profil kilosu korunur.

## Kullanıcı rolleri

| Rol | Yetkiler |
|---|---|
| `user` | Kendi profilini, aktivitelerini, yemeklerini, hedeflerini, kilo kayıtlarını ve simüle edilen cihazlarını yönetir. |
| `coach` | Kullanıcıları ve antrenmanlarını görür, tavsiye yazar, yalnızca kendi tavsiyelerini siler. Rol değiştiremez, kullanıcı veya aktivite silemez. |
| `admin` | Kullanıcıların rolünü değiştirir, aktivite kayıtlarını yönetir, tavsiye ekler/siler. Admin paneline yalnızca bu rol girebilir. |

Rol bilgisi `profiles.role` alanında tutulur. Sayfa erişimi `ProtectedRoute` bileşeniyle kontrol edilir.

## Kullanılan teknolojiler

- React 19, React Router, Vite
- HTML, CSS, JavaScript
- Kendi yazdığımız SVG grafikler (grafik kütüphanesi yok)
- Supabase (kimlik doğrulama ve veritabanı)

## Kurulum ve çalıştırma

Gereksinim: [Node.js](https://nodejs.org) (güncel LTS) ve bir [Supabase](https://supabase.com) projesi.

1. Proje klasöründe bağımlılıkları kurun:

   ```bash
   npm install
   ```

2. `.env.example` dosyasını `.env.local` olarak kopyalayıp Supabase bilgilerinizi yazın (Supabase panelinde **Project Settings → API**). Tırnak kullanmayın:

   ```env
   VITE_SUPABASE_URL=https://proje-id.supabase.co
   VITE_SUPABASE_ANON_KEY=anon_veya_publishable_anahtar
   ```

   `service_role` anahtarını kullanmayın ve `.env.local` dosyasını GitHub'a yüklemeyin (`.gitignore` bunu zaten dışarıda bırakır).

3. **Yalnızca yeni bir Supabase projesi kurarken** **SQL Editor** üzerinden `supabase/schema.sql` dosyasını çalıştırın (mevcut kurulu projede tekrar çalıştırmanıza gerek yoktur). Bu dosya tüm 8 tabloyu (`profiles`, `meals`, `foods`, `activities`, `goals`, `advice`, `devices`, `weight_logs`), RLS güvenlik kurallarını, kullanıcı oluşturma tetikleyicisini ve `admin_delete_user` fonksiyonunu tek seferde kurar.

4. Uygulamayı başlatın ve terminalde görünen adresi (genellikle `http://localhost:5173`) açın:

   ```bash
   npm run dev
   ```

Diğer komutlar: `npm run build` (üretim derlemesi), `npm run preview` (derlemeyi önizleme), `npm run lint` (kod denetimi), `npm test` (testleri çalıştırma).

### Docker veya Vercel ile hızlı yayın

- **Docker:** `.env` dosyasında `VITE_SUPABASE_URL` ve `VITE_SUPABASE_ANON_KEY` değerlerini tanımlayıp `docker compose up --build` komutuyla `http://localhost:8080` adresinde çalıştırabilirsiniz.
- **Vercel:** Depoyu Vercel'e bağlayıp aynı iki ortam değişkenini eklemeniz yeterlidir (`vercel.json` SPA yönlendirmesini otomatik sağlar).

## Proje yapısı

```text
src/
  main.jsx            Uygulama girişi (ErrorBoundary, Router, AuthProvider)
  App.jsx             Sayfa rotaları
  components/
    Layout, ProtectedRoute, ErrorBoundary, AuthBrand, PasswordInput   Ortak iskelet ve giriş ekranı parçaları
    NutritionCard, InsightsGrid, StreakCard, CheckinCard              Ana sayfa ve strateji kartları
    AddFoodSheet, LiveWorkoutSheet                                    Yemek ekleme ve canlı antrenman panelleri
    StrengthTab, WeeklyReportTab                                      İlerleme sayfasının sekmeleri
    WearableImportCard                                                Saat dosyası (GPX/TCX/XML/CSV) yükleme
    AdviceForm, ClientCard                                            Koç ve admin paneli parçaları
    charts/                                                           ChartFrame, LineChart, BarChart, useElementSize
  context/            AuthContext (oturum, profil, rol bilgisi)
  pages/              Login, Register, Dashboard, Activities, Meals, Goals,
                      Progress, Strategy, Devices, Profile, Coach, Admin, şifre sıfırlama sayfaları
  lib/                supabaseClient (Supabase bağlantısı)
  utils/              Saf JavaScript hesapları (testleri *.test.js dosyalarında)
    calculations        BMR, kalori, makro ve check-in hesapları
    activityCalc        Aktivitelerde yakılan kalori
    workoutAnalytics    Rekorlar, kas grupları, hedef ilerlemesi
    streakAnalytics     Alışkanlık serisi
    wearableParser      Saat dosyalarını okuma
    chartMath           Grafik ölçekleri ve SVG yolları
    exportCsv           CSV indirme
  data/               foodDatabase (hazır yiyecek listesi)
```

## Nasıl çalışır?

1. `AuthProvider` oturumu dinler ve giriş yapan kullanıcının profilini (rol dahil) `profiles` tablosundan alır.
2. `ProtectedRoute` oturumu olmayanları giriş sayfasına, rolü uygun olmayanları koç ve admin sayfalarından ana sayfaya yönlendirir.
3. Sayfalar verileri `supabase` istemcisiyle okur ve yazar. Kullanıcı sayfaları kendi kayıtlarını ister; koç ve admin panelleri ise uygun veritabanı yetkileriyle diğer kullanıcıların kayıtlarını da ister.
4. Formlar kaydetmeden önce doğrulanır; hata ve başarı durumları uyarı kutularıyla, silme işlemleri onay penceresiyle bildirilir.

## Sağlık hesapları

Kalori, enerji harcaması ve VKİ değerleri tahmindir; tıbbi tavsiye değildir. Kişisel değerlendirme için doktora veya diyetisyene danışın. Uygulama yalnızca doğum yılını sakladığından kesin yaş hesaplanamaz: 18 yaş altında olma ihtimali varsa, 18 yaşına girilen yıl boyunca veya doğum yılı eksikse yetişkin kalori/makro hedefleri, strateji önerileri ve VKİ gizlenir. Yemek ve aktivite kaydı kullanılabilir.

## Ekip

- Burak Efe Güngör
- Ahmet Berk Çitil
- Ramazan Cici
