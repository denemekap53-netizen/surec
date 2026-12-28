# TYT / AYT Sonuç ve Analiz Portalı

Vite + Tailwind CSS ile derlenen statik site, Supabase veritabanı, Vercel yayını.

## Kurulum

### 1. Supabase

**Önce yedek alın** (mevcut projede: Table Editor'den `profiles` ve sonuç tablolarını CSV olarak dışa aktarın).

1. Supabase panelinde **SQL Editor**'ü açın.
2. `supabase/migrations/20261228000000_portal_schema.sql` dosyasının tamamını yapıştırıp çalıştırın.
   Boş projede tabloları kurar; mevcut projede satırları korur. Hata olursa hiçbir değişiklik kalmaz.
3. `supabase/ilk-yonetici.sql` içeriğini yapıştırın, `BURAYA_SIFRE_YAZIN` yerine güçlü bir şifre yazıp çalıştırın.
   Kullanıcı adı `superadmin` olur; hesap varsa şifresi değişir. Şifreli halini kaydedip GitHub'a yüklemeyin.

Mevcut projede 2. adımdan sonra **eski tek dosyalık site çalışmaz**, çünkü veriler artık oturum anahtarı olmadan okunamaz.
Bu yüzden önce yeni siteyi Vercel'de yayınlayın (yeni site eski veritabanıyla da açılır), sonra 2. adımı çalıştırın.
Adımdan önce açık kalmış oturumlar çıkış yapıp yeniden girmelidir.

CLI kullanıyorsanız 2. adım yerine: `npx supabase link --project-ref PROJE_KODU` ve `npx supabase db push`.

### 2. GitHub

Depoyu **Private** açın. Klasörün içinde:

```bash
git init -b main
git add .
git commit -m "Modüler portal"
git remote add origin https://github.com/KULLANICI/tyt-ayt-portali.git
git push -u origin main
```

Her yüklemede `.github/workflows/ci.yml` kodu denetler ve derler.

### 3. Vercel

1. **Add New > Project** ile GitHub deposunu seçin. Derleme ayarları `vercel.json` dosyasından gelir.
2. **Environment Variables** bölümüne `.env.example` içindeki iki değişkeni ekleyin:
   `VITE_SUPABASE_URL` ve `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. **Deploy**'a basın. Değişkenleri sonradan değiştirirseniz yeniden deploy edin.

`service_role` / `sb_secret_` anahtarını hiçbir zaman `VITE_` ile başlayan bir değişkene yazmayın; tarayıcıya gider.

### Bilgisayarda çalıştırma (Node.js 20.19+)

```bash
npm install
cp .env.example .env.local
npm run dev
```

`index.html` dosyasına çift tıklayarak açılmaz; `npm run dev` gerekir.

## Klasörler

```
index.html                  sayfa iskeleti
src/main.js                 başlangıç
src/state.js                ortak uygulama durumu
src/config.js               ortam değişkenleri
src/views/                  HTML parçaları (giriş, menü, pencereler, tabs/ altında her sekme)
src/styles/main.css         tema renkleri ve ortak stiller
src/constants/              ders listeleri, sekme başlıkları
src/lib/                    Supabase istemcisi, puan hesabı, yardımcılar
src/features/               her ekranın kodu
  auth, navigation, users, academic-years, exams
  answer-key/               düzenleme, yazdırma
  results/                  liste, Excel yükleme, şablon, öğrenci hesabı açma
  analysis/                 veri, filtreler, tablolar, karne, rapor yazdırma
supabase/migrations/        tablolar, giriş fonksiyonları, erişim kuralları
```

Sık değişecek yerler: puan katsayıları `src/lib/scoring.js`, dersler `src/constants/subjects.js`, renkler `src/styles/main.css`.

## Giriş ve yetkiler

Girişte veritabanı 12 saatlik bir oturum anahtarı üretir; site bunu her isteğe ekler. Yetkiyi tarayıcı değil veritabanı denetler.

| Rol | Görür | Değiştirir |
| --- | --- | --- |
| super | her şeyi | her şeyi |
| il / ilce | kendi il / ilçesinin sonuçlarını | - |
| okul | kendi öğrencilerini ve sonuçlarını | öğrencisinin adını, sınıfını, şubesini, şifresini |
| ogrenci | kendi sonuçlarını | - |

Yıllar, sınavlar ve cevap anahtarları giriş yapan herkese açıktır. Şifreler bcrypt ile saklanır ve API'den okunamaz.
15 dakikada 10 hatalı denemeden sonra hesap geçici olarak kilitlenir.

## Eski siteden farklı hesaplananlar

- Soru soru değerlendirilen TYT dosyalarında Din Kültürü soruları artık Türkçe'ye yazılmıyor. Eski siteyle yüklenen
  TYT sınavlarının Excel dosyalarını yeniden yükleyin; aynı kayıtların üzerine yazılır.
- Listeden tek tek açılan karnede sıra artık hep son sıra görünmüyor.

## Bilinen sınırlar

- Excel ile açılan öğrenci hesaplarının şifresi `123456`'dır ve öğrenci şifresini kendisi değiştiremez.
- AYT puanı hesaplanmaz; Excel'de `Puan` sütunu yoksa 0 görünür.
- Karnedeki sıralama, oturumun görebildiği kayıtlar içindendir. Öğrenci kendi karnesinde hep `1 / 1` görür;
  gerçek il / ilçe / okul sırası için karneyi super hesabıyla yazdırın.
- Supabase tek sorguda varsayılan en fazla 1000 satır döndürür. Daha büyük sonuç listelerinde
  Data API ayarlarındaki "Max rows" değerini yükseltin, yoksa ortalamalar eksik veriden hesaplanır.
- `xlsx` 0.18.5 için npm'de yaması olmayan güvenlik uyarıları var. Yalnızca güvendiğiniz Excel dosyalarını yükleyin.
