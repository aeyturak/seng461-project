from datetime import datetime, time, timedelta, timezone

from sqlalchemy import select

from app.auth import hash_password
from app.db import SessionLocal, today
from app.editions import make_edition
from app.models import Article, Category, NewsEvent, Source, User

PASSWORD = "DemoGazete2026!"
PHOTO = ("https://thumb.wikimedia.org/wikipedia/commons/thumb/e/e0/"
         "Istanbul%2C_Turkey_Bosporus.jpg/1280px-Istanbul%2C_Turkey_Bosporus.jpg")
STORIES = [
    ("teknoloji", "Boğaz’da akıllı ulaşım dönemi başlıyor",
     "İstanbul’da vapur seferlerini anlık yolcu verileriyle planlayan pilot uygulama iki hatta başlıyor. İlk sonuçlar bir ay sonra açıklanacak."),
    ("ekonomi", "Kıyı kentlerinde mavi ekonomi gündemi",
     "Kıyı kentlerinden gelen girişimciler, deniz taşımacılığında enerji verimliliğine odaklanan yatırım projelerini ortak bir toplantıda ele aldı."),
    ("bilim", "Marmara’da su sıcaklığı yakından izleniyor",
     "Araştırmacılar, deniz yüzeyi sıcaklığını ölçen yeni gözlem noktalarından elde edilen verileri karşılaştırmaya başladı."),
    ("dunya", "Akdeniz limanları ortak takvim hazırlıyor",
     "Limancılık temsilcilerinin toplantısında kıyı kentleri arasında veri paylaşımına dönük bir çalışma takvimi oluşturuldu."),
    ("gundem", "Sahil hattında yaya bağlantıları yenileniyor",
     "İskele çevresindeki yaya geçitleri ve durak bağlantıları etaplar hâlinde düzenlenecek."),
    ("spor", "Galatasaray hazırlık maçının programını paylaştı",
     "Takımın hafta sonu hazırlık maçından önce iki açık antrenman yapması planlanıyor."),
    ("saglik", "Kentte kış yürüyüşleri için yeni rotalar",
     "Sağlıklı yaşam programı kapsamında mahalle parklarını birbirine bağlayan yürüyüş güzergâhları belirlendi."),
    ("kultur-sanat", "Deniz arşivinden fotoğraflar sergide",
     "Sergi, farklı dönemlerde çekilmiş iskele ve vapur fotoğraflarını bir araya getiriyor."),
    ("teknoloji", "Açık veriyle yeni kent haritaları",
     "Üniversite öğrencileri, toplu taşıma verilerini birleştirerek güzergâh karşılaştırması yapan bir araç hazırladı."),
    ("ekonomi", "Küçük işletmeler enerji planlarını yeniliyor",
     "Mahalle işletmelerinin katıldığı çalıştayda kış aylarında enerji maliyetlerini azaltmaya dönük adımlar tartışıldı."),
    ("bilim", "Kıyı gözlemleri üniversitelere açılıyor",
     "Yeni veri portalında araştırma ekipleri ölçüm serilerini karşılaştırabilecek."),
    ("dunya", "Avrupa kentlerinden ortak ulaşım çalışması",
     "Kent planlamacıları farklı liman kentlerinde kullanılan aktarma modellerini inceleyecek."),
]
SECOND_SOURCE = {
    1: "Kıyı Bülteni, pilotun iki vapur hattında uygulanacağını ve bir aylık deneme sonunda bekleme sürelerinin inceleneceğini aktardı.",
    2: "Toplantıda deniz taşımacılığı için enerji verimliliği projeleri görüşüldü. Bültene göre gündemde iskelelerde elektrik altyapısı da vardı.",
    3: "Marmara’daki yeni gözlem noktaları deniz yüzeyi sıcaklığını ölçüyor. Ekip, istasyonlar arasındaki farkları karşılaştırıyor.",
    4: "Akdeniz limanlarının temsilcileri veri paylaşımı için ortak takvim üzerinde çalıştı. İlk aşamada ölçüm formatları ele alınacak.",
}


def seed():
    with SessionLocal.begin() as db:
        publishers = []
        for name in ("Demo Şehir Masası", "Demo Kıyı Bülteni"):
            source = db.scalar(select(Source).where(Source.name == name))
            if source is None:
                source = Source(name=name)
                db.add(source)
            publishers.append(source)
        db.flush()
        days = [today() - timedelta(days=offset) for offset in range(3)]
        for day in days:
            for index, (category, title, summary) in enumerate(STORIES, 1):
                key = f"demo:{day}:{index}"
                if db.scalar(select(NewsEvent.id).where(NewsEvent.key == key)):
                    continue
                if day != days[0]:
                    title = f"{title} — arşiv"
                event = NewsEvent(key=key, title=title, category=category, demo=True,
                                  image_url=PHOTO if index in (1, 2) else None,
                                  image_credit="İstanbul Boğazı · flowcomm · CC BY 2.0 · kadrajlanmış"
                                  if index in (1, 2) else None)
                event.articles = [
                    Article(source=source, title=title if position == 1 else f"{title} | Kıyı Bülteni",
                            url=f"/demo/kaynak/{day}/{index}/{position}",
                            summary=summary if position == 1 else SECOND_SOURCE[index],
                            category=category, importance=5 if index in (1, 2) else 3,
                            published_at=datetime.combine(day, time(7, position), timezone.utc))
                    for position, source in enumerate(publishers[:2 if index <= 4 else 1], 1)
                ]
                db.add(event)
        for email, interests, keywords in [
            ("teknoloji@example.test", ["teknoloji", "bilim"], ["akıllı ulaşım"]),
            ("ekonomi@example.test", ["ekonomi", "dunya"], ["mavi ekonomi"]),
        ]:
            user = db.scalar(select(User).where(User.email == email))
            if user is None:
                user = User(email=email, password_hash=hash_password(PASSWORD), keywords=keywords,
                            interests=[db.get(Category, slug) for slug in interests])
                db.add(user)
                db.flush()
            for day in days:
                make_edition(db, user, day)


if __name__ == "__main__":
    seed()
