# MyDaily AI

SENG 461 dönem projesi. MyDaily AI, farklı yayıncıların aynı olay hakkındaki makalelerini bir araya getirir, bunları okurun ilgi alanlarına göre günlük bir gazete sayısına dönüştürür ve açık sayı üzerinden Türkçe, kaynaklı gündem özeti üretir.

## Kurulum

Python 3.11+ ve çalışan bir PostgreSQL sunucusu gerekir. Aşağıdaki örneklerde yerel PostgreSQL rolünüzün veritabanı oluşturma yetkisi olduğu varsayılır.

macOS ve Linux:

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
createdb mydaily
cp .env.example .env
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload
```

Windows (PowerShell):

```powershell
py -3 -m venv .venv
Set-ExecutionPolicy -Scope Process Bypass
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
& "C:\Program Files\PostgreSQL\17\bin\createdb.exe" -U postgres -h localhost mydaily
Copy-Item .env.example .env
notepad .env
```

`.env` dosyasında `DATABASE_URL` değerine PostgreSQL rolünüzü ve şifrenizi yazıp kaydedin (örnek aşağıdaki tabloda), sonra devam edin. PostgreSQL sürümünüz farklıysa yoldaki `17`'yi değiştirin.

```powershell
alembic upgrade head
python -m app.seed
uvicorn app.main:app --reload
```

Gazeteyi `http://127.0.0.1:8000/`, Swagger'ı `http://127.0.0.1:8000/docs` adresinden açın. HTML, CSS ve JavaScript FastAPI üzerinden servis edilir. Frontend derleme adımı yoktur.

| Değişken | Kullanım |
| --- | --- |
| `DATABASE_URL` | SQLAlchemy bağlantısı, örneğin `postgresql+psycopg://dev:parola@localhost:5432/mydaily`. Varsayılan `postgresql+psycopg://localhost/mydaily`. |
| `COOKIE_SECURE` | Yerelde HTTP için `false`, HTTPS dağıtımında `true`. |
| `NEWS_API_KEY` | İsteğe bağlı NewsData.io anahtarı. RSS anahtarsız çalışır. |
| `GROQ_API_KEY` | Groq ile Türkçe AI soru-cevap için gerekli. Boşsa arayüz yapılandırma durumunu gösterir. |
| `GROQ_MODEL` | JSON modu destekleyen Groq modeli. Varsayılan `qwen/qwen3.8-27b`. |
| `GROQ_OUTPUT_TPM` | Dakikadaki çıktı token sınırı. `.env.example` değeri `2000`; Groq'un bu model için dakikadaki 8000 token sınırına denk gelir. Tanımlanmazsa `1000`, `0` sınırı kapatır. |
| `NEWS_IMPORT_MINUTES` | Canlı haberlerin kaç dakikada bir çekileceği. `0` (varsayılan) kapatır. |
| `NEWS_IMAGES` | Canlı haber görselleri. `false` yazılırsa kaydedilmez. |
| `APP_URL` | Şifre sıfırlama bağlantısının başındaki site adresi. Varsayılan `http://127.0.0.1:8000`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Şifre sıfırlama e-postası. `SMTP_HOST` boşsa bağlantı e-posta yerine sunucu konsoluna yazılır; bu yalnızca yerel kullanım içindir. |

Projeyi güncelledikten sonra `alembic upgrade head` komutunu yeniden çalıştırın. Kategori kayıtları Alembic migration'ında eklenir. Demo seed bugünü ve önceki iki günü `Europe/Istanbul` saat diliminde hazırlar. Aynı gün tekrar çalıştırılabilir. **Yeni bir günde, gazeteyi açmadan önce `python -m app.seed` komutunu yeniden çalıştırın.** Gazete önce açıldıysa o günün sayısı boş oluşur; komuttan sonra gazetedeki **Bugün için yeni sürüm oluştur** düğmesine basın. Demo kaynakları kurmaca yayıncıların uygulama içi kaynak sayfalarıdır. Manşet görseli flowcomm'un İstanbul Boğazı fotoğrafıdır ve gazetede kadrajlanarak kullanılır. [Fotoğraf ve kredi](https://commons.wikimedia.org/wiki/File:Istanbul,_Turkey_Bosporus.jpg) · [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/).

## Ders demosu

| Demo hesabı | İlgi alanları |
| --- | --- |
| `teknoloji@example.test` | Teknoloji, bilim |
| `ekonomi@example.test` | Ekonomi, dünya |

İki hesabın yerel demo şifresi `DemoGazete2026!`.

1. Gerçek model demosu için [Groq Console](https://console.groq.com/keys) üzerinden bir anahtar oluşturun. `.env` dosyasına `GROQ_API_KEY` değerini yazın, gerekirse `GROQ_MODEL` seçin ve Uvicorn'u yeniden başlatın. Groq, açık sayıdaki yayıncı adlarını, başlıkları, kaynak bağlantılarını ve makale açıklamalarını alır. [Groq API belgeleri](https://console.groq.com/docs/api-reference).
2. Teknoloji hesabıyla giriş yapın. **İlgi Alanlarım** ekranında bir kategori veya anahtar kelime değiştirip **Kaydet ve gazeteyi aç** düğmesine basın.
3. Manşeti açın ve iki yayıncı bağlantısını ziyaret edin. Bir haberi kaydedip **Kaydedilenler** ekranında görün.
4. Gazeteye dönün. **Günün Özeti** ön sayfanın üstünde kendiliğinden hazırlanır. **Bu sayıya soru sor** ile kendi sorunuzu da sorabilirsiniz. Anahtar yoksa bu alanda “Yapay zekâ bu sunucuda henüz etkin değil.” yazar ve soru sorulamaz; yapay zekâ dışındaki adımlar anahtarsız da çalışır. Bir özet maddesinin haber bağlantısını açıp aynı sayıda bulunduğunu ve yayıncı bağlantılarının haber detayındaki kaynaklarla eşleştiğini kontrol edin.
5. **Arşiv** ekranında geçmiş tarihli bir sayı seçin. AI panelinde bu sayıya ilişkin bir soru sorun. Sonra bugünkü gazetede bir haberi gizleyip yeni sürüm oluşturun ve arşivde önceki sürümün aynı manşet ve haber sırasına sahip olduğunu kontrol edin.
6. Ayrı bir tarayıcı oturumunda ekonomi hesabıyla giriş yapın. Gazetenin manşetini, tercihleri ve kaydedilenleri karşılaştırın. Diğer hesaba ait sayı kimliğiyle `GET /api/v1/editions/{id}` çağrısının 404 verdiğini kontrol edin.

Sunucu, modele dakikada yaklaşık üç yanıt yazdırır (`GROQ_OUTPUT_TPM=2000`), bu yüzden özet hazırlandıktan hemen sonra soru sorulabilir. Bir dakikada bundan fazla istek gelirse arayüz beklemenizi söyler ve **Tekrar dene** düğmesini gösterir. Hazırlanmış özet saklanır, yeniden açmak beklemez. Groq bu model için günlük istek sınırı da uygular (100 istek); deneme yaparken bu hakkı harcamamak için `GROQ_API_KEY` boş bırakılabilir.

Demo hesabı olmadan da ana sayfa üzerinden **Demo** gazetesi okunabilir. Uygulamanın kişisel gazete, arşiv ve kaynak doğrulama akışları `/api/v1` altında bulunur. Swagger'ın **Try it out** özelliği, aynı tarayıcıda girişle oluşan oturum çerezini kullanır.

## Arayüz

| Masaüstü, açık tema | Telefon, koyu tema |
| --- | --- |
| <img src="docs/screenshots/front-1280-light.jpg" width="560" alt="Ön sayfa: en üstte kaynaklı Günün Özeti, altında manşet ve kısa haberler"> | <img src="docs/screenshots/front-375-dark.jpg" width="240" alt="Telefonda ön sayfa: yana kayan menüler ve özetin ilk iki maddesi"> |
| <img src="docs/screenshots/chat-1280-light.jpg" width="560" alt="Gündem sohbeti sağda bir panelde: soru, iki maddelik yanıt ve maddelerin kaynakları"> | <img src="docs/screenshots/chat-375-dark.jpg" width="240" alt="Telefonda gündem sohbeti tam ekran"> |

### Ekranlar

| Ekran | Ne işe yarar |
| --- | --- |
| **Ön sayfa** (Gazetem) | Yapay zekânın hazırladığı kaynaklı **Günün Özeti**, manşet, kısa haberler ve kategori bölümleri. Bölümler okurun ilgi alanlarıyla başlar. En altta **Bugün için yeni sürüm oluştur** bulunur. |
| **Kategori** | Açık sayının tek bir kategorideki haberleri. |
| **Haber** | Özet, fotoğraf ve olayı yazan bütün yayıncıların bağlantıları. Haber kaydedilir, beğenilir, gizlenir veya paylaşılır. |
| **Gündem sohbeti** | Açık sayı hakkında soru sorulur. Yanıtın her maddesi dayandığı habere ve yayıncılara bağlanır. Eski sayılarda da çalışır. |
| **İlgi alanlarım** | Takip edilen kategoriler ve anahtar kelimeler. Kaydedince gazete yeniden dizilir. |
| **Arşiv** | Günlere göre eski sayılar ve aynı günün önceki sürümleri. |
| **Kaydedilenler** | Kaydedilen haberler. |
| **Giriş, kayıt, şifre sıfırlama** | Giriş sayfasındaki iki düğme formu demo hesaplarıyla doldurur. |

| Haber | İlgi alanlarım | Arşiv |
| --- | --- | --- |
| <img src="docs/screenshots/story-1280-light.jpg" width="270" alt="Haber sayfası: başlık, özet, fotoğraf ve yayıncılar"> | <img src="docs/screenshots/interests-1280-light.jpg" width="270" alt="İlgi alanları formu: seçili kategoriler ve anahtar kelimeler"> | <img src="docs/screenshots/archive-1280-light.jpg" width="270" alt="Arşiv: günler ve bugünün önceki sürümleri"> |

### Klavye

- İlk `Tab` **İçeriğe geç** bağlantısını gösterir; `Enter` menüleri atlar. Sayfa değişince odak yeni sayfanın başlığına geçer.
- `Esc` sohbeti kapatır ve odağı sohbeti açan düğmeye döndürür.
- Anahtar kelime alanında `Enter` veya virgül kelimeyi ekler, boş alanda `Backspace` son kelimeyi siler.
- Tema seçicisine `Tab` ile girilir, seçim ok tuşlarıyla değişir. Kategoriler `Boşluk` ile seçilir.

### Tema

Üst şeritteki **Sistem / Açık / Koyu** seçicisi bütün sayfaya uygulanır. **Sistem** cihazın temasını izler. Seçim o tarayıcıda saklanır, hesaba bağlı değildir.

### Mobil kullanım

Ayrı bir mobil sürüm yoktur, aynı sayfa genişliğe uyar: 640 pikselin altında tek, 640'tan sonra iki, 1024'ten sonra üç sütun. Telefonda hesap ve kategori menüleri yana kayar, özetin ilk iki maddesi görünür (**Devamını göster** kalanını açar) ve sohbet tam ekran açılır. Dokunma alanları en az 44 pikseldir.

### Tarayıcılar

| | Chrome, Edge | Firefox | Safari |
| --- | --- | --- | --- |
| Gereken en düşük sürüm | 123 | 128 | 17.5 |

Sürümler, kodun kullandığı en yeni özelliklerden (`light-dark()`, `Object.groupBy`, `AbortSignal.any`, CSS `content` içinde alternatif metin) ve MDN uyumluluk verisinden çıkarıldı. Arayüz yalnızca Chromium tabanlı tarayıcıda denendi; Firefox, Safari ve gerçek bir telefonda denenmedi. JavaScript açık olmalıdır.

### Frontend mimarisi

- **Saf HTML, CSS ve JavaScript.** Kütüphane, framework, npm paketi ve derleme adımı yoktur. Dosyalar yazıldıkları hâliyle servis edilir; değişikliği görmek için sayfayı yenilemek yeter (eski dosya kalırsa `Ctrl+F5`).
- **Tek sayfa.** `app/templates/index.html` iskelettir. `router.js` adresin `#` sonrasını okur (`#gazete`, `#haber/12/3`) ve ilgili görünümü çizer.
- **ES modülleri.** Giriş noktası `main.js`'tir. Yeni bir modül `index.html` içindeki `modulepreload` listesine de eklenir.
- **Backend bağlantısı.** Bütün veri `fetch` ile `/api/v1` JSON uçlarından gelir. İstekler, hata mesajları ve zaman aşımı `api.js`'te toplanır. Oturum `HttpOnly` çerezdedir, JavaScript onu okumaz.
- **Güvenlik.** API'den gelen metin sayfaya HTML olarak değil, düz metin olarak eklenir.

```text
app/templates/index.html    sayfa iskeleti, meta bilgiler, modül listesi
app/static/css/paper.css    bütün stiller; renk, boşluk ve yazı değişkenleri dosyanın başında
app/static/img/             ikonlar ve demo manşet fotoğrafı
app/static/js/
  main.js                   giriş noktası
  router.js, navigation.js  adres → görünüm, geri dönüş, odak ve kaydırma
  api.js, session.js        /api/v1 istekleri, oturum
  editions.js               açık sekmede tutulan sayılar
  masthead.js, theme.js     üst bölüm ve menüler, tema seçici
  chat.js, answer.js        gündem sohbeti, Günün Özeti, kaynaklı yanıtlar
  fields.js, keywords.js    form alanları ve anahtar kelimeler
  dom.js, toast.js, …       ortak parçalar: öğe kurma, bildirim, paylaşma, çevrimdışı şeridi
  views/                    her ekran için bir dosya, ayrıca haber kartı, yükleme ve hata sayfaları
```

Her dosyanın ilk satırları ne yaptığını açıklar.

### Ders kurallarına uygunluk

Backend FastAPI ile, frontend saf HTML, CSS ve JavaScript ile yazıldı. İzin verilen Bootstrap dahil hiçbir frontend kütüphanesi kullanılmadı; ikonlar, tema ve sayfa düzeni projenin kendi kodudur.

## Canlı haber toplama

```sh
python -m app.services.import_news
```

Komut RSS ve NewsData.io kaynaklarını bir kez çeker. Sunucu açıkken otomatik çekmek için `.env` dosyasında `NEWS_IMPORT_MINUTES=30` yazın; ilk çekim sunucu açılırken yapılır. Varsayılan kapalıdır, çünkü bir günde canlı haber varsa yeni sayılar demo haberleri yerine canlı haberlerden oluşur ve [ders demosunun](#ders-demosu) adımları değişir.

- **Gruplama:** Aynı olayın farklı yayıncılardaki haberleri tek olayda toplanır. Başlık ve açıklamadaki kelime kökleri, nadir kelimelere daha çok ağırlık verilerek (TF-IDF) karşılaştırılır. Haberler 36 saat içinde, farklı yayıncılardan ve en az iki ortak başlık kelimeli olmalıdır. Önceden kaydedilmiş olaylar yeniden gruplanmaz.
- **Kategori:** Önce haberin bağlantısına, sonra kaynağın kategorisine bakılır. İkisi de yoksa anahtar kelimelerle tahmin edilir, eşleşme yoksa Gündem seçilir.
- **Sıralama:** İlgi alanı ve anahtar kelimeden sonra, daha çok yayıncının yazdığı olaylar öne çıkar.
- **Görseller:** Yayıncının RSS kaydındaki görsel kopyalanmaz, kendi adresinden gösterilir ve altına yayıncının adı yazılır. Bu, kullanım izni yerine geçmez. Siteyi herkese açmadan önce izinleri kontrol edin veya `NEWS_IMAGES=false` yazın; ayar yalnızca sonradan çekilen haberleri etkiler.
- **Tarih:** Tarihi olmayan makale saklanır ama sayıya eklenmez.
- **Bugünün sayısı:** Son 24 saatte yayımlanan canlı haberlerden hazırlanır, böylece gece yarısından hemen sonra da dolu olur. Demo haberleri ve önceki günlerin sayıları kendi günüyle sınırlıdır.

Canlı haberler geldikten sonra **Bugün için yeni sürüm oluştur** ile yeni bir sayı açın.

Gazete sürümleri kullanıcı ve yerel tarih bazında numaralanır. Her sürüm manşeti, sıralamayı ve makalelerin o andaki metin ve yayıncı verilerini saklar. AI, soru isteğinde gelen sayı kimliği ve sürümünü denetler. Özet maddelerinin yayıncı bağlantıları sunucudaki sayı kaydından oluşturulur.

## Hesap güvenliği ve sınırlar

- **Giriş:** Aynı bağlantıdan bir hesaba 15 dakikada en fazla 5 başarısız deneme yapılabilir. Başarılı giriş sayacı sıfırlar.
- **Yapay zekâ:** Okur başına saatte 20 istek. Her sayının özeti bir kez üretilip saklandığı için tekrar açmak hakkı azaltmaz.
- **Şifre sıfırlama:** Bağlantı 1 saat geçerlidir ve bir kez kullanılır. Şifre değişince bütün oturumlar kapanır.
- Sınır dolunca API `429` ve `Retry-After` döndürür. Sınırlar `app/limits.py` dosyasındadır.
- Geçersiz girişte API, alan adını ve Türkçe mesajı döndürür; gönderilen değeri geri yazmaz.

Uygulama bir ters vekil sunucunun (ör. Nginx) arkasındaysa Uvicorn'u `--proxy-headers` ile çalıştırın, yoksa bütün okurlar aynı IP adresinden geliyor sayılır.

## Testler

```sh
python -m pip install -r requirements-dev.txt
createdb mydaily_test
pytest
```

Testler, adı `test` ile biten ayrı bir veritabanı ister ve tablolarını boşaltır. Farklı bir bağlantı için `TEST_DATABASE_URL` kullanın. Yapay zekâ cevapları testlerde taklit edilir.

## Giderilen sorunlar (20 Aralık 2026)

| Sorun | Çözüm |
| --- | --- |
| Aynı olayın haberleri birleşmiyordu | Kelime ağırlıklı gruplama. Yaklaşık 900 olaylık canlı denemede birden fazla yayıncılı olay sayısı 3'ten 86'ya çıktı. |
| Bilim ve Kültür-Sanat boştu, haberlerin çoğu Gündem'e düşüyordu | Kaynağın kategorisi kullanılıyor, bu iki alan için beş RSS beslemesi eklendi. |
| Genel sorularda yapay zekâya eksik haber gidiyordu | Genel sorularda sayının ilk haberleri gönderiliyor. |
| Geçersiz kayıtta şifre hata cevabında dönüyordu | Türkçe, alan bazlı hata cevabı. |
| Giriş ve yapay zekâ için deneme sınırı yoktu | Veritabanında tutulan sınırlar. |
| Haberler yalnızca elle çekiliyordu | `NEWS_IMPORT_MINUTES` ile otomatik çekme. |
| Otomatik test yoktu | `pytest` testleri. |
| İçerik aynıyken yeni sürüm oluşuyordu | Değişiklik yoksa mevcut sürüm korunuyor. |
| Canlı haberlerde görsel yoktu | Yayıncı adıyla RSS görseli. |
| Şifre sıfırlama yoktu | E-posta bağlantısıyla sıfırlama. |
| Kaydedilen haber hâlâ "Haberi kaydet" gösteriyordu; beğenme ve gizleme yoktu | Kartlarda ve haber sayfasında durum gösteren, geri alınabilen düğmeler. |
| Yapay zekâ özeti sohbet panelinde kalıyordu | Özet ön sayfanın en üstünde. |
| Mobilde üst bölüm çok yer kaplıyordu | Tek satırlık, yana kayan menüler. |

## Ekip ve görev dağılımı

| Üye | Görev |
| --- | --- |
| [@ezgiscodess](https://github.com/ezgiscodess) | Backend ve API, oturum, tercihler ve gazete uçları |
| [@aeyturak](https://github.com/aeyturak) | Veritabanı ve haber verisi, Alembic, seed ve canlı haber toplama |
| [@FurkanAnc](https://github.com/FurkanAnc) | AI özeti ve entegrasyonu, kaynak bağlama ve servis durumları |
| [@baryys](https://github.com/baryys) | Gazete arayüzü ve uçtan uca doğrulama, masaüstü ve mobil akış |

## Ders asistanlarına İngilizce bildirim taslağı

**Subject — SENG 461 project topic and team | MyDaily AI**

Dear SENG 461 Teaching Assistants,

Our team would like to register **MyDaily AI** as our term project. It is a personalized daily newspaper that groups coverage of the same event from multiple publishers. Readers can select their interests, browse and save stories, and request a short Turkish briefing with source links based on the edition they are reading.

Our team members and responsibilities are:

- Ezgi [Last name], [Student ID] — Backend and REST API
- [Full name], [Student ID] — Database and news ingestion
- [Full name], [Student ID] — AI summarization and integration
- [Full name], [Student ID] — Newspaper interface and end-to-end verification

Best regards,

The MyDaily AI team

## Git iş akışı

Korumalı `main` dalından `feature/...` veya `fix/...` dalı açın. Değişiklikleri küçük commit'lerle ilerletin ve en az bir ekip onayıyla PR üzerinden birleştirin. Anahtarları yerel `.env` dosyasında tutun.
