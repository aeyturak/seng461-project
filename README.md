# MyDaily AI

SENG 461 dönem projesi. MyDaily AI, farklı yayıncıların aynı olay hakkındaki makalelerini bir araya getirir, bunları okurun ilgi alanlarına göre günlük bir gazete sayısına dönüştürür ve açık sayı üzerinden Türkçe, kaynaklı gündem özeti üretir.

## Kurulum

Python 3.11+ ve çalışan bir PostgreSQL sunucusu gerekir. Aşağıdaki örnekte yerel PostgreSQL rolünüzün veritabanı oluşturma yetkisi olduğu varsayılır.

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

Gazeteyi `http://127.0.0.1:8000/`, Swagger'ı `http://127.0.0.1:8000/docs` adresinden açın. HTML, CSS ve JavaScript FastAPI üzerinden servis edilir. Frontend derleme adımı yoktur.

| Değişken | Kullanım |
| --- | --- |
| `DATABASE_URL` | SQLAlchemy bağlantısı, örneğin `postgresql+psycopg://dev:parola@localhost:5432/mydaily`. Varsayılan `postgresql+psycopg://localhost/mydaily`. |
| `COOKIE_SECURE` | Yerelde HTTP için `false`, HTTPS dağıtımında `true`. |
| `NEWS_API_KEY` | İsteğe bağlı NewsData.io anahtarı. RSS anahtarsız çalışır. |
| `GROQ_API_KEY` | Groq ile Türkçe AI soru-cevap için gerekli. Boşsa arayüz yapılandırma durumunu gösterir. |
| `GROQ_MODEL` | JSON modu destekleyen Groq modeli. Varsayılan `qwen/qwen3.8-27b`. |
| `GROQ_OUTPUT_TPM` | Dakikadaki çıktı token sınırı. Varsayılan `1000`, `0` sınırı kapatır. |

Kategori kayıtları Alembic migration'ında eklenir. Demo seed bugünü ve önceki iki günü `Europe/Istanbul` saat diliminde hazırlar. Aynı gün tekrar çalıştırılabilir. Demo kaynakları kurmaca yayıncıların uygulama içi kaynak sayfalarıdır. Manşet görseli flowcomm'un İstanbul Boğazı fotoğrafıdır ve gazetede kadrajlanarak kullanılır. [Fotoğraf ve kredi](https://commons.wikimedia.org/wiki/File:Istanbul,_Turkey_Bosporus.jpg) · [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/).

## Ders demosu

| Demo hesabı | İlgi alanları |
| --- | --- |
| `teknoloji@example.test` | Teknoloji, bilim |
| `ekonomi@example.test` | Ekonomi, dünya |

İki hesabın yerel demo şifresi `DemoGazete2026!`.

1. Gerçek model demosu için [Groq Console](https://console.groq.com/keys) üzerinden bir anahtar oluşturun. `.env` dosyasına `GROQ_API_KEY` değerini yazın, gerekirse `GROQ_MODEL` seçin ve Uvicorn'u yeniden başlatın. Groq, açık sayıdaki yayıncı adlarını, başlıkları, kaynak bağlantılarını ve makale açıklamalarını alır. [Groq API belgeleri](https://console.groq.com/docs/api-reference).
2. Teknoloji hesabıyla giriş yapın. **İlgi Alanlarım** ekranında bir kategori veya anahtar kelime değiştirip **Kaydet ve gazeteyi aç** düğmesine basın.
3. Manşeti açın ve iki yayıncı bağlantısını ziyaret edin. Bir haberi kaydedip **Kaydedilenler** ekranında görün.
4. Gazeteye dönün ve **Bugünün gelişmelerini sor** düğmesine basın. Bir özet maddesinin haber bağlantısını açıp aynı sayıda bulunduğunu ve yayıncı bağlantılarının haber detayındaki kaynaklarla eşleştiğini kontrol edin.
5. **Arşiv** ekranında geçmiş tarihli bir sayı seçin. AI panelinde bu sayıya ilişkin bir soru sorun. Sonra bugünkü gazetenin yeni sürümünü oluşturup arşivde önceki sürümün aynı manşet ve haber sırasına sahip olduğunu kontrol edin.
6. Ayrı bir tarayıcı oturumunda ekonomi hesabıyla giriş yapın. Gazetenin manşetini, tercihleri ve kaydedilenleri karşılaştırın. Diğer hesaba ait sayı kimliğiyle `GET /api/v1/editions/{id}` çağrısının 404 verdiğini kontrol edin.

Demo hesabı olmadan da ana sayfa üzerinden **Demo** gazetesi okunabilir. Uygulamanın kişisel gazete, arşiv ve kaynak doğrulama akışları `/api/v1` altında bulunur. Swagger'ın **Try it out** özelliği, aynı tarayıcıda girişle oluşan oturum çerezini kullanır.

## Canlı haber toplama

```sh
python -m app.services.import_news
```

Komut, mevcut RSS ve NewsData.io toplayıcılarını kullanır. Benzersiz URL'leri yayıncı bazında saklar ve yakın zamanlı, aynı veya çok benzer başlıkları tek haber olayı altında gruplandırır. RSS yayın tarihini sağlamadığında makale saklanır ve tarihli sayıya eklenmez. Kategoriler, bilinen yayıncı veya besleme türüne göre atanır. Tarihli canlı haberler geldikten sonra **Bugün için yeni sürüm oluştur** ile yeni bir sayı açın. Bir günde canlı içerik varsa kişisel sayı canlı haberlerden oluşturulur. Canlı makale fotoğrafları için kullanım izni ve fotoğraf kredisi doğrulandıktan sonra olay kaydına görsel eklenebilir.

Gazete sürümleri kullanıcı ve yerel tarih bazında numaralanır. Her sürüm manşeti, sıralamayı ve makalelerin o andaki metin ve yayıncı verilerini saklar. AI, soru isteğinde gelen sayı kimliği ve sürümünü denetler. Özet maddelerinin yayıncı bağlantıları sunucudaki sayı kaydından oluşturulur.

## Ekip ve görev dağılımı

| Üye | Görev |
| --- | --- |
| Ezgi [Soyadı] | Backend ve API, oturum, tercihler ve gazete uçları |
| [Ad Soyad] | Veritabanı ve haber verisi, Alembic, seed ve canlı haber toplama |
| [Ad Soyad] | AI özeti ve entegrasyonu, kaynak bağlama ve servis durumları |
| [Ad Soyad] | Gazete arayüzü ve uçtan uca doğrulama, masaüstü ve mobil akış |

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
