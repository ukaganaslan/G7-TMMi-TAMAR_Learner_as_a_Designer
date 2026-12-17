# TMMi Level 3 Değerlendirme Vakası

TMMi v2.0 Level 3 ve TAMAR R1.3 için tarayıcıda oynanan, etkileşimli bir vaka çalışması.
Öğrenen, kurgusal bir şirketin kanıtlarını inceler, derece verir ve kararını uzman kararıyla karşılaştırır.

SENG 440 dersi için CO4_G07 Sergenella takımı tarafından hazırlandı.

**Canlı site:** https://ukaganaslan.github.io/ukaganaslan-G7-TMMi-TAMAR_Learner_as_a_Designer/

## Nasıl oynanır?

Tek başına 30–45 dakika sürer. Kurulum ya da hesap gerekmez.

1. Kısa ön testi çöz. Puan gösterilmez; bilmediğini tahmin et.
2. Vaka dosyasını oku.
3. Görevlerde kanıtları incele, kararını ver, ne kadar emin olduğunu seç ve mühürle.
4. Uzmanın kararını, gerekçesini ve TMMi/TAMAR sayfa numaralarını gör.
5. Son testi çöz. Sonuç ekranında gelişimini gör, istersen sonuç dosyasını indir.

Sonuç dosyasında isim yoktur, yalnızca rastgele bir katılımcı kodu bulunur. Site hiçbir yere veri göndermez.

## Yerelde çalıştırma

Gereken: Python 3 (yalnızca dosyaları sunmak için) ve depoyu indirmek için Git.

```bash
git clone https://github.com/ukaganaslan/ukaganaslan-G7-TMMi-TAMAR_Learner_as_a_Designer.git
cd ukaganaslan-G7-TMMi-TAMAR_Learner_as_a_Designer
python3 -m http.server 8080 --bind 127.0.0.1
```

Tarayıcıda http://localhost:8080/site/ adresini aç. Durdurmak için terminalde `Ctrl+C`.

Windows'ta `python3` bulunamazsa `python -m http.server 8080 --bind 127.0.0.1` yaz. Dosyayı çift tıklayarak açmak işe yaramaz; site içeriği bir sunucudan okur.

## Test

Gereken: Node.js 22 veya üstü ve Python 3. İlk seferde bağımlılıkları ve test tarayıcısını kur:

```bash
npm ci
npx playwright install chromium
```

Sonra bütün kontrolleri çalıştır:

```bash
npm run check
```

| Adım | Komut | Ne yapar? |
|---|---|---|
| 1 | `npm test` | Birim testleri: TAMAR derecelendirme kuralları, reyting, süre ve altyazı |
| 2 | `npm run validate` | İçerik doğrulama: şema, çapraz referanslar, sayfa numaraları, cevap tutarlılığı |
| 3 | `npm run test:e2e` | Uçtan uca test: vakayı gerçek tarayıcıda baştan sona oynar ve sonuç dosyasını denetler |

`main` dalına yapılan her push'ta aynı adımlar GitHub Actions'ta çalışır. Biri düşerse site yayınlanmaz.

## Klasör yapısı

```
site/                 Uygulama: saf HTML, CSS ve JavaScript, derleme gerekmez
  css/  fonts/  js/
content/              Vaka, kanıt, görev ve test metinleri (JSON)
  schema/             İçerik dosyalarının şeması
scripts/validate.mjs  İçerik doğrulayıcı
tests/                Birim testleri
  e2e/                Uçtan uca test ve ayarı
.github/workflows/    Test ve yayın adımları
```

## İçerik düzenleme

Bütün metinler `content/` klasöründedir; uygulama kodunu değiştirmek gerekmez.

| Dosya | İçerik |
|---|---|
| `case.json` | Şirket, bağlam ve değerlendirme bilgileri |
| `outcomes.json` | Öğrenme çıktıları |
| `evidence.json` | Kanıtlar |
| `tasks.json` | Görevler, uzman cevapları ve gerekçeleri |
| `misconceptions.json` | Yanılgı (tuzak) kartları |
| `tests.json` | Ön ve son test soruları |
| `mapping.json` | TMMi ve TAMAR eşleme tablosu (sitede gösterilmez) |

Her değişiklikten sonra `npm run validate` çalıştır.

## Notlar

- TMMi ve TAMAR, TMMi Foundation'a aittir. Bu proje kurumla bağlantılı değildir ve kurumun belgelerini içermez.
- Vaka ve şirket kurgusaldır.
- Geliştirmede yapay zekâ araçlarından yararlanılmıştır.
- Yazı tipleri (Aleo, Atkinson Hyperlegible Next) SIL Open Font License 1.1 ile lisanslıdır; lisans metinleri `site/fonts/` içindedir.
